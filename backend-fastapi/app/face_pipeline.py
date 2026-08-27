from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from fastapi import HTTPException, UploadFile, status

from app.config import settings


@dataclass
class FaceDetectionResult:
    face_image: np.ndarray
    bbox: tuple[int, int, int, int]


@dataclass
class MatchResult:
    student_id: int
    student_name: str
    distance: float
    confidence_score: float


def _intersection_over_union(
    first: tuple[int, int, int, int],
    second: tuple[int, int, int, int],
) -> float:
    first_x, first_y, first_w, first_h = first
    second_x, second_y, second_w, second_h = second
    x_left = max(first_x, second_x)
    y_top = max(first_y, second_y)
    x_right = min(first_x + first_w, second_x + second_w)
    y_bottom = min(first_y + first_h, second_y + second_h)

    if x_right <= x_left or y_bottom <= y_top:
        return 0.0

    intersection = (x_right - x_left) * (y_bottom - y_top)
    first_area = first_w * first_h
    second_area = second_w * second_h
    return intersection / float(first_area + second_area - intersection)


def _overlaps_existing_face(
    candidate: tuple[int, int, int, int],
    existing_faces: list[tuple[int, int, int, int]],
) -> bool:
    return any(_intersection_over_union(candidate, existing) > 0.35 for existing in existing_faces)


class FacePipeline:
    def __init__(self) -> None:
        self._detector = cv2.CascadeClassifier(
            str(Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml")
        )
        self._eye_detector = cv2.CascadeClassifier(
            str(Path(cv2.data.haarcascades) / "haarcascade_eye.xml")
        )
        self._session: ort.InferenceSession | None = None

    def ensure_model(self) -> ort.InferenceSession:
        if self._session is not None:
            return self._session

        model_path = settings.facenet_model
        if not model_path.exists():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "FaceNet model haijapatikana. Weka ONNX model kwenye "
                    f"{model_path} kisha restart backend."
                ),
            )

        self._session = ort.InferenceSession(str(model_path))
        return self._session

    def decode_upload(self, upload: UploadFile) -> np.ndarray:
        upload.file.seek(0)
        data = np.frombuffer(upload.file.read(), dtype=np.uint8)
        image = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if image is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Imeshindikana kusoma picha iliyotumwa.",
            )
        return image

    def load_image_path(self, file_path: str) -> np.ndarray:
        image = cv2.imread(file_path)
        if image is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Imeshindikana kusoma picha ya mafunzo: {file_path}",
            )
        return image

    def detect_largest_face(self, image: np.ndarray) -> FaceDetectionResult:
        detections = self.detect_faces(image)
        if detections:
            return detections[0]

        detection_attempts = (
            (cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE), 1.08, 4, (50, 50)),
            (cv2.rotate(image, cv2.ROTATE_90_COUNTERCLOCKWISE), 1.08, 4, (50, 50)),
            (cv2.rotate(image, cv2.ROTATE_180), 1.08, 4, (50, 50)),
        )

        selected_image = image
        selected_face = None

        for candidate_image, scale_factor, min_neighbors, min_size in detection_attempts:
            gray = cv2.cvtColor(candidate_image, cv2.COLOR_BGR2GRAY)
            gray = cv2.equalizeHist(gray)
            faces = self._detector.detectMultiScale(
                gray,
                scaleFactor=scale_factor,
                minNeighbors=min_neighbors,
                minSize=min_size,
            )

            if len(faces) > 0:
                selected_image = candidate_image
                selected_face = max(faces, key=lambda item: item[2] * item[3])
                break

        if selected_face is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Hakuna uso uliogunduliwa kwenye picha.",
            )

        x, y, w, h = selected_face
        margin = int(min(w, h) * 0.2)
        start_x = max(x - margin, 0)
        start_y = max(y - margin, 0)
        end_x = min(x + w + margin, selected_image.shape[1])
        end_y = min(y + h + margin, selected_image.shape[0])
        face_image = selected_image[start_y:end_y, start_x:end_x]

        if face_image.size == 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Uso umegunduliwa lakini crop ya picha imefeli.",
            )

        return FaceDetectionResult(
            face_image=face_image,
            bbox=(start_x, start_y, end_x, end_y),
        )

    def preprocess_face(self, face_image: np.ndarray) -> np.ndarray:
        session = self.ensure_model()
        input_meta = session.get_inputs()[0]
        input_shape = input_meta.shape

        if len(input_shape) != 4:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Model input shape haieleweki: {input_shape}",
            )

        _, dim1, dim2, dim3 = input_shape
        rgb = cv2.cvtColor(face_image, cv2.COLOR_BGR2RGB)

        # Handle both NCHW [1,3,H,W] and NHWC [1,H,W,3].
        if dim1 == 3:
            target_height = int(dim2)
            target_width = int(dim3)
            resized = cv2.resize(rgb, (target_width, target_height)).astype("float32")
            normalized = (resized - 127.5) / 128.0
            chw = np.transpose(normalized, (2, 0, 1))
            return np.expand_dims(chw, axis=0).astype("float32")

        if dim3 == 3:
            target_height = int(dim1)
            target_width = int(dim2)
            resized = cv2.resize(rgb, (target_width, target_height)).astype("float32")
            normalized = (resized - 127.5) / 128.0
            return np.expand_dims(normalized, axis=0).astype("float32")

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Model input channels hazijatambulika: {input_shape}",
        )

    def embedding_from_face(self, face_image: np.ndarray) -> np.ndarray:
        session = self.ensure_model()
        input_tensor = self.preprocess_face(face_image)
        input_name = session.get_inputs()[0].name
        outputs = session.run(None, {input_name: input_tensor})

        vector_output = None
        for output in outputs:
            squeezed = np.squeeze(output)
            if squeezed.ndim == 1:
                vector_output = squeezed
                break

        if vector_output is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Model haijarudisha embedding vector. Hakikisha umetumia embedding model sahihi.",
            )

        raw_embedding = vector_output.astype("float32")
        norm = np.linalg.norm(raw_embedding)
        if norm == 0:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Model imerudisha embedding isiyo halali.",
            )
        return raw_embedding / norm

    def embedding_from_image(self, image: np.ndarray) -> np.ndarray:
        detection = self.detect_largest_face(image)
        return self.embedding_from_face(detection.face_image)

    def embeddings_from_all_faces(
        self,
        image: np.ndarray,
        strict: bool = False,
    ) -> list[tuple[FaceDetectionResult, np.ndarray]]:
        detections = self.detect_faces(image, strict=strict)
        if not detections:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Hakuna uso uliogunduliwa kwenye picha.",
            )

        embeddings: list[tuple[FaceDetectionResult, np.ndarray]] = []
        for detection in detections:
            embeddings.append((detection, self.embedding_from_face(detection.face_image)))

        return embeddings

    def _looks_like_face(
        self,
        image: np.ndarray,
        bbox: tuple[int, int, int, int],
        strict: bool,
    ) -> bool:
        if not strict:
            return True

        x, y, w, h = bbox
        image_area = float(image.shape[0] * image.shape[1])
        if image_area <= 0:
            return False

        if (w * h) / image_area < settings.attendance_min_face_area_ratio:
            return False

        aspect_ratio = w / float(h)
        if aspect_ratio < 0.65 or aspect_ratio > 1.45:
            return False

        face_region = image[y : y + h, x : x + w]
        if face_region.size == 0:
            return False

        gray_face = cv2.cvtColor(face_region, cv2.COLOR_BGR2GRAY)
        if cv2.Laplacian(gray_face, cv2.CV_64F).var() < 18:
            return False

        upper_face = gray_face[: max(1, int(gray_face.shape[0] * 0.72)), :]
        eyes = self._eye_detector.detectMultiScale(
            upper_face,
            scaleFactor=1.1,
            minNeighbors=3,
            minSize=(10, 10),
        )
        return len(eyes) > 0

    def detect_faces(self, image: np.ndarray, strict: bool = False) -> list[FaceDetectionResult]:
        detection_attempts = (
            ((1.1, 6, (90, 90)), (1.08, 6, (70, 70)), (1.08, 5, (60, 60)))
            if strict
            else (
                (1.1, 5, (80, 80)),
                (1.08, 5, (60, 60)),
                (1.08, 4, (50, 50)),
                (1.08, 3, (40, 40)),
            )
        )
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        gray = cv2.equalizeHist(gray)
        collected_faces: list[tuple[int, int, int, int]] = []

        for scale_factor, min_neighbors, min_size in detection_attempts:
            faces = self._detector.detectMultiScale(
                gray,
                scaleFactor=scale_factor,
                minNeighbors=min_neighbors,
                minSize=min_size,
            )

            attempt_faces: list[tuple[int, int, int, int]] = []
            for x, y, w, h in faces:
                candidate = (int(x), int(y), int(w), int(h))
                if not self._looks_like_face(image, candidate, strict):
                    continue
                if not _overlaps_existing_face(candidate, attempt_faces):
                    attempt_faces.append(candidate)

            if attempt_faces:
                collected_faces = attempt_faces
                break

        detections: list[FaceDetectionResult] = []
        for x, y, w, h in collected_faces:
            margin = int(min(w, h) * 0.2)
            start_x = max(x - margin, 0)
            start_y = max(y - margin, 0)
            end_x = min(x + w + margin, image.shape[1])
            end_y = min(y + h + margin, image.shape[0])
            face_image = image[start_y:end_y, start_x:end_x]

            if face_image.size == 0:
                continue

            detections.append(
                FaceDetectionResult(
                    face_image=face_image,
                    bbox=(start_x, start_y, end_x, end_y),
                )
            )

        detections.sort(
            key=lambda detection: (
                detection.bbox[2] - detection.bbox[0]
            )
            * (detection.bbox[3] - detection.bbox[1]),
            reverse=True,
        )
        return detections

    def embedding_from_upload(self, upload: UploadFile) -> np.ndarray:
        image = self.decode_upload(upload)
        return self.embedding_from_image(image)

    def mean_embedding(self, embeddings: list[np.ndarray]) -> np.ndarray:
        if not embeddings:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Hakuna embeddings za kutengeneza template ya mwanafunzi.",
            )

        stacked = np.vstack(embeddings)
        mean_vector = np.mean(stacked, axis=0)
        norm = np.linalg.norm(mean_vector)
        if norm == 0:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Imeshindikana kutengeneza embedding ya mwanafunzi.",
            )
        return mean_vector / norm

    def serialize_embedding(self, embedding: np.ndarray) -> str:
        return json.dumps(embedding.tolist())

    def deserialize_embedding(self, serialized: str) -> np.ndarray:
        return np.array(json.loads(serialized), dtype=np.float32)

    def cosine_distance(self, first: np.ndarray, second: np.ndarray) -> float:
        first_norm = first / np.linalg.norm(first)
        second_norm = second / np.linalg.norm(second)
        similarity = float(np.dot(first_norm, second_norm))
        return 1.0 - similarity

    def compare_against_database(
        self,
        query_embedding: np.ndarray,
        candidates: list[tuple[int, str, str]],
    ) -> MatchResult | None:
        best_match: MatchResult | None = None

        for student_id, student_name, embedding_payload in candidates:
            stored_embedding = self.deserialize_embedding(embedding_payload)
            distance = self.cosine_distance(query_embedding, stored_embedding)
            confidence_score = max(0.0, 1.0 - distance)

            if best_match is None or distance < best_match.distance:
                best_match = MatchResult(
                    student_id=student_id,
                    student_name=student_name,
                    distance=distance,
                    confidence_score=confidence_score,
                )

        if best_match and best_match.distance <= settings.face_similarity_threshold:
            return best_match

        return None


face_pipeline = FacePipeline()
