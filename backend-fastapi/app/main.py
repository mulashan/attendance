from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, engine, get_db
from app.face_pipeline import face_pipeline
from app.models import AttendanceRecord, Student, StudentFaceEmbedding, StudentFaceImage
from app.schemas import AttendanceRecognitionResponse, StudentRegistrationResponse
from app.storage import save_upload_file

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png"}
EXPECTED_FACE_IMAGES = 5

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings.upload_root.mkdir(parents=True, exist_ok=True)
settings.recognition_upload_root.mkdir(parents=True, exist_ok=True)
app.mount("/storage", StaticFiles(directory=settings.upload_root), name="storage")


@app.on_event("startup")
def on_startup() -> None:
    Base.metadata.create_all(bind=engine)


def validate_image_upload(upload: UploadFile) -> None:
    if upload.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Picha zinatakiwa kuwa jpg, jpeg, au png.",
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


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/students/register", response_model=StudentRegistrationResponse, status_code=201)
async def register_student(
    request: Request,
    name: str = Form(...),
    db: Session = Depends(get_db),
):
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Jina la mwanafunzi linahitajika.",
        )

    form_data = await request.form()
    face_images = extract_face_images(form_data)

    if len(face_images) != EXPECTED_FACE_IMAGES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Kila mwanafunzi lazima awe na picha {EXPECTED_FACE_IMAGES} za uso.",
        )

    for image in face_images:
        validate_image_upload(image)

    try:
        student = Student(name=clean_name, training_status="pending")
        db.add(student)
        db.flush()

        student_dir = settings.upload_root / "student-faces" / str(student.id)
        saved_paths: list[str] = []

        for index, image in enumerate(face_images, start=1):
            saved_path = save_upload_file(image, student_dir, f"student-face-{index}")
            saved_paths.append(saved_path)
            db.add(
                StudentFaceImage(
                    student_id=student.id,
                    capture_order=index,
                    image_path=saved_path,
                )
            )

        try:
            embeddings = [
                face_pipeline.embedding_from_image(face_pipeline.load_image_path(file_path))
                for file_path in saved_paths
            ]
            mean_embedding = face_pipeline.mean_embedding(embeddings)
            db.add(
                StudentFaceEmbedding(
                    student_id=student.id,
                    model_name="FaceNet-ONNX",
                    embedding_vector=face_pipeline.serialize_embedding(mean_embedding),
                    source_images_count=len(saved_paths),
                )
            )
            student.training_status = "ready"
        except HTTPException:
            student.training_status = "pending_embedding"

        db.commit()
        db.refresh(student)
        student = db.get(Student, student.id)
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Imeshindikana kuhifadhi mwanafunzi kwenye database.",
        ) from error

    if student is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Imeshindikana kurejesha taarifa za mwanafunzi baada ya kuhifadhi.",
        )

    return {
        "message": build_registration_message(student.training_status),
        "student": {
            "id": student.id,
            "name": student.name,
            "training_status": student.training_status,
            "face_images_count": len(student.face_images),
            "face_images": [
                {
                    "capture_order": image.capture_order,
                    "image_url": storage_url(request, image.image_path),
                }
                for image in student.face_images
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
    db: Session = Depends(get_db),
) -> dict[str, str | int | float | None]:
    validate_image_upload(face_image)

    scan_dir = settings.recognition_upload_root
    saved_scan_path = save_upload_file(face_image, scan_dir, "attendance-scan")

    try:
        query_embedding = face_pipeline.embedding_from_image(
            face_pipeline.load_image_path(saved_scan_path)
        )
    except HTTPException as error:
        db.add(
            AttendanceRecord(
                student_id=None,
                status="model_not_ready" if error.status_code == 503 else "face_not_detected",
                confidence_score=None,
                image_path=saved_scan_path,
            )
        )
        db.commit()
        raise error

    candidates = (
        db.query(Student.id, Student.name, StudentFaceEmbedding.embedding_vector)
        .join(StudentFaceEmbedding, StudentFaceEmbedding.student_id == Student.id)
        .all()
    )

    if not candidates:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Hakuna embeddings za wanafunzi zilizopo kwenye database bado.",
        )

    match = face_pipeline.compare_against_database(query_embedding, list(candidates))

    if match is None:
        db.add(
            AttendanceRecord(
                student_id=None,
                status="unknown_face",
                confidence_score=None,
                image_path=saved_scan_path,
            )
        )
        db.commit()
        return {
            "message": "Uso umetambuliwa lakini hakuna mwanafunzi aliyelingana vya kutosha.",
            "status": "unknown_face",
            "matched_student_id": None,
            "matched_student_name": None,
            "confidence_score": None,
        }

    db.add(
        AttendanceRecord(
            student_id=match.student_id,
            status="matched",
            confidence_score=match.confidence_score,
            image_path=saved_scan_path,
        )
    )
    db.commit()

    return {
        "message": f"Attendance imemarkiwa kwa {match.student_name}.",
        "status": "matched",
        "matched_student_id": match.student_id,
        "matched_student_name": match.student_name,
        "confidence_score": match.confidence_score,
    }
