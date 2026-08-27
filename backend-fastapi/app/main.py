from datetime import date
from pathlib import Path
from uuid import uuid4
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit, urlunsplit
from urllib.request import Request as UrlRequest
from urllib.request import (
    HTTPBasicAuthHandler,
    HTTPDigestAuthHandler,
    HTTPPasswordMgrWithDefaultRealm,
    build_opener,
    urlopen,
)

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.bootstrap import ensure_local_face_schema, ensure_storage
from app.config import settings
from app.database import Base, engine, get_db
from app.face_pipeline import face_pipeline
from app.institutions_source import (
    fetch_remote_institutions,
    get_remote_institution_by_db_id,
)
from app.models import AttendanceRecord, StudentFaceEmbedding, StudentFaceImage
from app.school_data_source import fetch_class_students, fetch_school_classes
from app.schemas import (
    AttendanceRecognitionResponse,
    ClassStudentsResponse,
    InstitutionListResponse,
    InstitutionClassesResponse,
    InstitutionStudentsResponse,
    RecordedAttendanceResponse,
    StudentRegistrationResponse,
)
from app.storage import save_upload_file

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png"}
EXPECTED_FACE_IMAGES = 5
IP_CAMERA_TIMEOUT_SECONDS = 12

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ensure_storage()
app.mount("/storage", StaticFiles(directory=settings.upload_root), name="storage")


@app.on_event("startup")
def on_startup() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_local_face_schema(engine)


def validate_image_upload(upload: UploadFile) -> None:
    if upload.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Picha zinatakiwa kuwa jpg, jpeg, au png.",
        )


def fetch_ip_camera_snapshot(snapshot_url: str) -> tuple[bytes, str]:
    clean_url = snapshot_url.strip()
    if not clean_url.startswith(("http://", "https://")):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="IP camera URL lazima ianze na http:// au https://.",
        )

    username, password, request_url = extract_url_credentials(clean_url)
    request = UrlRequest(
        request_url,
        headers={
            "Accept": "image/jpeg,image/png,image/*",
            "User-Agent": "student-attendance-local-ai/1.0",
        },
    )

    try:
        opener = build_authenticated_opener(request_url, username, password)
        with opener.open(request, timeout=IP_CAMERA_TIMEOUT_SECONDS) as response:
            content_type = response.headers.get_content_type()
            data = response.read()
    except HTTPError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"IP camera imerudisha kosa la HTTP {error.code}.",
        ) from error
    except URLError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Imeshindikana kufikia IP camera snapshot URL.",
        ) from error

    if content_type not in ALLOWED_IMAGE_TYPES and not content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="IP camera haijarudisha picha halali.",
        )

    if not data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="IP camera imerudisha picha tupu.",
        )

    return data, content_type


def save_ip_camera_snapshot(snapshot_url: str) -> str:
    data, content_type = fetch_ip_camera_snapshot(snapshot_url)

    settings.recognition_upload_root.mkdir(parents=True, exist_ok=True)
    extension = ".png" if "png" in content_type else ".jpg"
    file_path = settings.recognition_upload_root / f"ip-camera-scan-{uuid4().hex}{extension}"

    file_path.write_bytes(data)
    return str(file_path)


def extract_url_credentials(snapshot_url: str) -> tuple[str | None, str | None, str]:
    parsed = urlsplit(snapshot_url)
    if parsed.username is None:
        return None, None, snapshot_url

    username = unquote(parsed.username)
    password = unquote(parsed.password or "")
    host = parsed.hostname or ""
    if parsed.port is not None:
        host = f"{host}:{parsed.port}"

    request_url = urlunsplit(
        (parsed.scheme, host, parsed.path, parsed.query, parsed.fragment)
    )
    return username, password, request_url


def build_authenticated_opener(
    request_url: str,
    username: str | None,
    password: str | None,
):
    if username is None:
        return build_opener()

    password_manager = HTTPPasswordMgrWithDefaultRealm()
    password_manager.add_password(None, request_url, username, password or "")
    return build_opener(
        HTTPDigestAuthHandler(password_manager),
        HTTPBasicAuthHandler(password_manager),
    )


def storage_url(request: Request, absolute_path: str) -> str:
    root_path = settings.upload_root
    relative_path = Path(absolute_path).resolve().relative_to(root_path)
    return str(request.base_url).rstrip("/") + f"/storage/{relative_path.as_posix()}"


def build_registration_message(training_status: str) -> str:
    if training_status == "ready":
        return "Mwanafunzi, picha zake, na embedding zimehifadhiwa."
    return "Mwanafunzi na picha zake zimehifadhiwa. Embedding itahitaji model ya FaceNet ili itengenezwe."


def extract_face_images(form_data) -> list[UploadFile]:
    uploads = form_data.getlist("face_images[]")
    if uploads:
        return uploads

    uploads = form_data.getlist("face_images")
    if uploads:
        return uploads

    return []


def serialize_institution_option_values(institution_id: int, name: str) -> dict[str, int | str]:
    return {"id": institution_id, "name": name}


def serialize_class_option(class_item: dict[str, int | str]) -> dict[str, int | str]:
    return {"id": int(class_item["id"]), "name": str(class_item["name"])}


def normalize_student_lookup(value: str | None) -> str | None:
    if not value:
        return None
    normalized = " ".join(str(value).split()).strip().lower()
    return normalized or None


def rebuild_missing_embeddings(db: Session, institution_id: int | None) -> int:
    images_query = db.query(StudentFaceImage).order_by(
        StudentFaceImage.institution_id.asc(),
        StudentFaceImage.remote_student_id.asc(),
        StudentFaceImage.capture_order.asc(),
    )
    embeddings_query = db.query(
        StudentFaceEmbedding.institution_id,
        StudentFaceEmbedding.remote_student_id,
    )

    if institution_id is not None:
        images_query = images_query.filter(StudentFaceImage.institution_id == institution_id)
        embeddings_query = embeddings_query.filter(
            StudentFaceEmbedding.institution_id == institution_id
        )

    existing_embedding_keys = {
        (embedding.institution_id, embedding.remote_student_id)
        for embedding in embeddings_query.all()
    }
    images_by_student: dict[tuple[int, int], list[StudentFaceImage]] = {}

    for image in images_query.all():
        key = (image.institution_id, image.remote_student_id)
        if key in existing_embedding_keys:
            continue
        images_by_student.setdefault(key, []).append(image)

    rebuilt_count = 0

    for (image_institution_id, remote_student_id), images in images_by_student.items():
        if len(images) < EXPECTED_FACE_IMAGES:
            continue

        try:
            embeddings = [
                face_pipeline.embedding_from_image(face_pipeline.load_image_path(image.image_path))
                for image in images
            ]
            mean_embedding = face_pipeline.mean_embedding(embeddings)
        except HTTPException:
            continue

        db.add(
            StudentFaceEmbedding(
                institution_id=image_institution_id,
                remote_student_id=remote_student_id,
                student_name=images[0].student_name,
                model_name="FaceNet-ONNX",
                embedding_vector=face_pipeline.serialize_embedding(mean_embedding),
                source_images_count=len(images),
            )
        )
        rebuilt_count += 1

    if rebuilt_count:
        db.commit()

    return rebuilt_count


def get_remote_institution_or_404(institution_id: int) -> dict[str, object]:
    remote_institution = get_remote_institution_by_db_id(
        settings.institutions_source_url,
        institution_id,
    )
    if remote_institution is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Institution haikupatikana kwenye remote source.",
        )
    return remote_institution


def attendance_already_recorded_today(
    db: Session,
    institution_id: int | None,
    remote_student_id: int,
) -> bool:
    query = db.query(AttendanceRecord.id).filter(
        AttendanceRecord.remote_student_id == remote_student_id,
        AttendanceRecord.status == "matched",
        func.date(AttendanceRecord.created_at) == date.today(),
    )

    if institution_id is None:
        query = query.filter(AttendanceRecord.institution_id.is_(None))
    else:
        query = query.filter(AttendanceRecord.institution_id == institution_id)

    return query.first() is not None


def delete_scan_file(file_path: str) -> None:
    try:
        Path(file_path).unlink(missing_ok=True)
    except OSError:
        pass


def recognize_saved_attendance_image(
    saved_scan_path: str,
    institution_id: int | None,
    db: Session,
) -> dict[str, object]:
    try:
        scan_image = face_pipeline.load_image_path(saved_scan_path)
        face_embeddings = face_pipeline.embeddings_from_all_faces(
            scan_image,
            strict=True,
        )
    except HTTPException as error:
        delete_scan_file(saved_scan_path)
        raise error

    rebuild_missing_embeddings(db, institution_id)

    candidates_query = db.query(
        StudentFaceEmbedding.remote_student_id,
        StudentFaceEmbedding.student_name,
        StudentFaceEmbedding.embedding_vector,
    )
    if institution_id is not None:
        candidates_query = candidates_query.filter(
            StudentFaceEmbedding.institution_id == institution_id
        )
    candidates = candidates_query.all()

    if not candidates:
        delete_scan_file(saved_scan_path)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Hakuna embeddings za wanafunzi zilizopo kwenye database bado.",
        )

    matches_by_student: dict[int, object] = {}
    matched_faces_count = 0
    for _, query_embedding in face_embeddings:
        match = face_pipeline.compare_against_database(query_embedding, list(candidates))
        if match is None:
            continue

        matched_faces_count += 1
        existing_match = matches_by_student.get(match.student_id)
        if existing_match is None or match.confidence_score > existing_match.confidence_score:
            matches_by_student[match.student_id] = match

    matches = sorted(
        matches_by_student.values(),
        key=lambda item: item.confidence_score,
        reverse=True,
    )

    if not matches:
        db.add(
            AttendanceRecord(
                remote_student_id=None,
                student_name="Nyuso hazikutambulika",
                institution_id=institution_id,
                status="unknown_face",
                confidence_score=None,
                image_path=saved_scan_path,
            )
        )
        db.commit()
        return {
            "message": "Uso umetambuliwa lakini hakuna mwanafunzi aliyelingana vya kutosha. Hakuna attendance iliyosaveiwa.",
            "status": "unknown_face",
            "institution_id": institution_id,
            "matched_student_id": None,
            "matched_student_name": None,
            "confidence_score": None,
            "detected_faces_count": len(face_embeddings),
            "matched_students_count": 0,
            "unmatched_faces_count": len(face_embeddings),
            "saved_attendance_count": 0,
            "duplicate_attendance_count": 0,
            "matches": [],
        }

    saved_matches = []
    duplicate_matches = []
    for match in matches:
        if attendance_already_recorded_today(db, institution_id, match.student_id):
            duplicate_matches.append(match)
            continue

        db.add(
            AttendanceRecord(
                remote_student_id=match.student_id,
                student_name=match.student_name,
                institution_id=institution_id,
                status="matched",
                confidence_score=match.confidence_score,
                image_path=saved_scan_path,
            )
        )
        saved_matches.append(match)

    first_match = matches[0]
    matched_names = ", ".join(match.student_name for match in matches)
    unmatched_faces_count = max(0, len(face_embeddings) - matched_faces_count)
    if unmatched_faces_count > 0:
        db.add(
            AttendanceRecord(
                remote_student_id=None,
                student_name=f"Nyuso {unmatched_faces_count} hazikutambulika",
                institution_id=institution_id,
                status="unknown_face",
                confidence_score=None,
                image_path=saved_scan_path,
            )
        )
    db.commit()

    saved_count = len(saved_matches)
    duplicate_count = len(duplicate_matches)
    if saved_count == 0:
        if unmatched_faces_count == 0:
            delete_scan_file(saved_scan_path)
        status_text = "already_recorded"
        message = (
            f"{matched_names} tayari wameshanakiliwa leo. "
            f"Nyuso {len(face_embeddings)} zimeonekana, {duplicate_count} duplicate, "
            f"{unmatched_faces_count} hawajatambuliwa."
        )
    else:
        status_text = "matched"
        message = (
            f"Attendance imemarkiwa kwa {', '.join(match.student_name for match in saved_matches)}. "
            f"Nyuso {len(face_embeddings)} zimeonekana, "
            f"{saved_count} wamenakiliwa, {duplicate_count} tayari walikuwepo, "
            f"{unmatched_faces_count} hawajatambuliwa."
        )

    return {
        "message": message,
        "status": status_text,
        "institution_id": institution_id,
        "matched_student_id": first_match.student_id,
        "matched_student_name": first_match.student_name,
        "confidence_score": first_match.confidence_score,
        "detected_faces_count": len(face_embeddings),
        "matched_students_count": len(matches),
        "unmatched_faces_count": unmatched_faces_count,
        "saved_attendance_count": saved_count,
        "duplicate_attendance_count": duplicate_count,
        "matches": [
            {
                "matched_student_id": match.student_id,
                "matched_student_name": match.student_name,
                "confidence_score": match.confidence_score,
            }
            for match in matches
        ],
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/ip-camera/snapshot")
def proxy_ip_camera_snapshot(snapshot_url: str = Query(...)) -> Response:
    data, content_type = fetch_ip_camera_snapshot(snapshot_url)
    return Response(content=data, media_type=content_type)


@app.get("/api/attendance/records", response_model=RecordedAttendanceResponse)
def list_recorded_attendance(
    request: Request,
    institution_id: int | None = Query(default=None),
    attendance_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    target_date = attendance_date or date.today()
    records_query = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.status == "matched",
            AttendanceRecord.remote_student_id.is_not(None),
            func.date(AttendanceRecord.created_at) == target_date,
        )
        .order_by(AttendanceRecord.created_at.desc())
    )

    if institution_id is not None:
        records_query = records_query.filter(AttendanceRecord.institution_id == institution_id)

    records = records_query.all()
    unknown_faces_query = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.status == "unknown_face",
            func.date(AttendanceRecord.created_at) == target_date,
        )
        .order_by(AttendanceRecord.created_at.desc())
    )

    if institution_id is not None:
        unknown_faces_query = unknown_faces_query.filter(
            AttendanceRecord.institution_id == institution_id
        )

    unknown_faces = unknown_faces_query.all()

    return {
        "attendance_date": target_date.isoformat(),
        "institution_id": institution_id,
        "total_records": len(records),
        "records": [
            {
                "id": record.id,
                "institution_id": record.institution_id,
                "remote_student_id": record.remote_student_id,
                "student_name": record.student_name or f"Student {record.remote_student_id}",
                "confidence_score": record.confidence_score,
                "recorded_at": record.created_at.isoformat(),
                "image_url": storage_url(request, record.image_path),
            }
            for record in records
            if record.remote_student_id is not None
        ],
        "unknown_faces_total": len(unknown_faces),
        "unknown_faces": [
            {
                "id": record.id,
                "institution_id": record.institution_id,
                "remote_student_id": record.remote_student_id,
                "student_name": record.student_name or "Uso haukutambulika",
                "confidence_score": record.confidence_score,
                "recorded_at": record.created_at.isoformat(),
                "image_url": storage_url(request, record.image_path),
            }
            for record in unknown_faces
        ],
    }


@app.get("/api/institutions", response_model=InstitutionListResponse)
def list_institutions() -> dict[str, list[dict[str, int | str]]]:
    try:
        institutions = fetch_remote_institutions(settings.institutions_source_url)
    except RuntimeError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error

    return {
        "institutions": [
            serialize_institution_option_values(
                int(institution["db_id"]),
                str(institution["name"]),
            )
            for institution in institutions
        ]
    }


@app.get("/api/institutions/{institution_id}/classes", response_model=InstitutionClassesResponse)
def list_classes_by_institution(
    institution_id: int,
) -> dict[str, object]:
    remote_institution = get_remote_institution_or_404(institution_id)

    try:
        classes = fetch_school_classes(settings.school_data_base_url, institution_id)
    except RuntimeError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error

    return {
        "institution": serialize_institution_option_values(
            institution_id,
            str(remote_institution["name"]),
        ),
        "classes": [serialize_class_option(class_item) for class_item in classes],
    }


@app.get("/api/institutions/{institution_id}/students", response_model=InstitutionStudentsResponse)
def list_students_by_institution(
    institution_id: int,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    remote_institution = get_remote_institution_or_404(institution_id)
    embeddings = (
        db.query(StudentFaceEmbedding)
        .filter(StudentFaceEmbedding.institution_id == institution_id)
        .order_by(StudentFaceEmbedding.student_name.asc())
        .all()
    )
    return {
        "institution": serialize_institution_option_values(
            institution_id,
            str(remote_institution["name"]),
        ),
        "students": [
            {
                "id": embedding.remote_student_id,
                "name": embedding.student_name,
                "training_status": "ready",
                "local_student_id": None,
                "remote_student_id": embedding.remote_student_id,
                "is_registered": True,
            }
            for embedding in embeddings
        ],
    }


@app.get(
    "/api/institutions/{institution_id}/classes/{class_id}/students",
    response_model=ClassStudentsResponse,
)
def list_students_by_class(
    institution_id: int,
    class_id: int,
) -> dict[str, object]:
    remote_institution = get_remote_institution_or_404(institution_id)

    try:
        remote_students = fetch_class_students(
            settings.school_data_base_url,
            institution_id,
            class_id,
        )
    except RuntimeError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error

    remote_only_students: list[dict[str, object]] = []
    seen_remote_ids: set[int] = set()
    synthetic_id = -1

    for remote_student in remote_students:
        external_row_id = remote_student.get("external_row_id")
        remote_name = str(remote_student.get("name") or "").strip()
        if not remote_name:
            continue

        option_id = external_row_id if isinstance(external_row_id, int) else synthetic_id
        if not isinstance(external_row_id, int):
            synthetic_id -= 1

        if isinstance(external_row_id, int):
            if external_row_id in seen_remote_ids:
                continue
            seen_remote_ids.add(external_row_id)

        remote_only_students.append(
            {
                "id": option_id,
                "name": remote_name,
                "training_status": "not_registered",
                "local_student_id": None,
                "remote_student_id": external_row_id,
                "is_registered": False,
            }
        )

    remote_only_students.sort(key=lambda student: str(student["name"]).lower())

    return {
        "institution": serialize_institution_option_values(
            institution_id,
            str(remote_institution["name"]),
        ),
        "class_item": {"id": class_id, "name": f"Class {class_id}"},
        "students": remote_only_students,
    }


@app.post("/api/students/register", response_model=StudentRegistrationResponse, status_code=201)
async def register_student(
    request: Request,
    institution_id: int = Form(...),
    student_id: int | None = Form(default=None),
    remote_student_id: int | None = Form(default=None),
    class_id: int | None = Form(default=None),
    name: str | None = Form(default=None),
    db: Session = Depends(get_db),
):
    form_data = await request.form()
    face_images = extract_face_images(form_data)
    remote_institution = get_remote_institution_or_404(institution_id)
    resolved_remote_student_id = remote_student_id or student_id
    clean_name = (name or "").strip()

    if resolved_remote_student_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Remote student ID inahitajika ili kuhifadhi embedding local.",
        )

    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Jina la mwanafunzi linahitajika.",
        )

    if len(face_images) != EXPECTED_FACE_IMAGES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Kila mwanafunzi lazima awe na picha {EXPECTED_FACE_IMAGES} za uso.",
        )

    for image in face_images:
        validate_image_upload(image)

    try:
        db.query(StudentFaceImage).filter(
            StudentFaceImage.institution_id == institution_id,
            StudentFaceImage.remote_student_id == resolved_remote_student_id,
        ).delete(synchronize_session=False)
        db.query(StudentFaceEmbedding).filter(
            StudentFaceEmbedding.institution_id == institution_id,
            StudentFaceEmbedding.remote_student_id == resolved_remote_student_id,
        ).delete(synchronize_session=False)
        db.flush()

        student_dir = (
            settings.upload_root
            / "student-faces"
            / str(institution_id)
            / str(resolved_remote_student_id)
        )
        saved_paths: list[str] = []

        for index, image in enumerate(face_images, start=1):
            saved_path = save_upload_file(image, student_dir, f"student-face-{index}")
            saved_paths.append(saved_path)
            db.add(
                StudentFaceImage(
                    institution_id=institution_id,
                    remote_student_id=resolved_remote_student_id,
                    student_name=clean_name,
                    capture_order=index,
                    image_path=saved_path,
                )
            )

        training_status = "pending_embedding"
        try:
            embeddings = [
                face_pipeline.embedding_from_image(face_pipeline.load_image_path(file_path))
                for file_path in saved_paths
            ]
            mean_embedding = face_pipeline.mean_embedding(embeddings)
            db.add(
                StudentFaceEmbedding(
                    institution_id=institution_id,
                    remote_student_id=resolved_remote_student_id,
                    student_name=clean_name,
                    model_name="FaceNet-ONNX",
                    embedding_vector=face_pipeline.serialize_embedding(mean_embedding),
                    source_images_count=len(saved_paths),
                )
            )
            training_status = "ready"
        except HTTPException:
            training_status = "pending_embedding"

        db.commit()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Imeshindikana kuhifadhi embeddings kwenye database ya local.",
        ) from error

    saved_images = (
        db.query(StudentFaceImage)
        .filter(
            StudentFaceImage.institution_id == institution_id,
            StudentFaceImage.remote_student_id == resolved_remote_student_id,
        )
        .order_by(StudentFaceImage.capture_order.asc())
        .all()
    )
    return {
        "message": build_registration_message(training_status),
        "student": {
            "id": resolved_remote_student_id,
            "institution_id": institution_id,
            "institution_name": str(remote_institution["name"]),
            "name": clean_name,
            "training_status": training_status,
            "face_images_count": len(saved_images),
            "face_images": [
                {
                    "capture_order": image.capture_order,
                    "image_url": storage_url(request, image.image_path),
                }
                for image in saved_images
            ],
        },
    }


@app.post(
    "/api/attendance/recognize",
    response_model=AttendanceRecognitionResponse,
    status_code=200,
)
def recognize_attendance(
    face_image: UploadFile = File(...),
    institution_id: int | None = Form(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    validate_image_upload(face_image)

    scan_dir = settings.recognition_upload_root
    saved_scan_path = save_upload_file(face_image, scan_dir, "attendance-scan")
    return recognize_saved_attendance_image(saved_scan_path, institution_id, db)


@app.post(
    "/api/attendance/recognize-ip-camera",
    response_model=AttendanceRecognitionResponse,
    status_code=200,
)
def recognize_attendance_from_ip_camera(
    snapshot_url: str = Form(...),
    institution_id: int | None = Form(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    saved_scan_path = save_ip_camera_snapshot(snapshot_url)
    return recognize_saved_attendance_image(saved_scan_path, institution_id, db)
