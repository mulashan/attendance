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


class FacePipeline:
    def __init__(self) -> None:
        self._detector = cv2.CascadeClassifier(
            str(Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml")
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
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        faces = self._detector.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(80, 80),
        )

        if len(faces) == 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Hakuna uso uliogunduliwa kwenye picha.",
            )

        x, y, w, h = max(faces, key=lambda item: item[2] * item[3])
        margin = int(min(w, h) * 0.2)
        start_x = max(x - margin, 0)
        start_y = max(y - margin, 0)
        end_x = min(x + w + margin, image.shape[1])
        end_y = min(y + h + margin, image.shape[0])
        face_image = image[start_y:end_y, start_x:end_x]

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
