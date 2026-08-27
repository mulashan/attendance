from itertools import groupby

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.face_pipeline import face_pipeline
from app.models import StudentFaceEmbedding, StudentFaceImage


def main() -> None:
    db: Session = SessionLocal()
    try:
        face_images = (
            db.query(StudentFaceImage)
            .order_by(
                StudentFaceImage.institution_id.asc(),
                StudentFaceImage.remote_student_id.asc(),
                StudentFaceImage.capture_order.asc(),
            )
            .all()
        )

        group_key = lambda image: (image.institution_id, image.remote_student_id)

        for (institution_id, remote_student_id), images_iter in groupby(face_images, key=group_key):
            images = list(images_iter)
            image_paths = [image.image_path for image in images]
            if not image_paths:
                continue

            embeddings = [
                face_pipeline.embedding_from_image(face_pipeline.load_image_path(image_path))
                for image_path in image_paths
            ]
            mean_embedding = face_pipeline.mean_embedding(embeddings)
            serialized = face_pipeline.serialize_embedding(mean_embedding)
            student_name = images[0].student_name

            existing = (
                db.query(StudentFaceEmbedding)
                .filter(
                    StudentFaceEmbedding.institution_id == institution_id,
                    StudentFaceEmbedding.remote_student_id == remote_student_id,
                )
                .one_or_none()
            )

            if existing is None:
                db.add(
                    StudentFaceEmbedding(
                        institution_id=institution_id,
                        remote_student_id=remote_student_id,
                        student_name=student_name,
                        model_name="FaceNet-ONNX",
                        embedding_vector=serialized,
                        source_images_count=len(image_paths),
                    )
                )
            else:
                existing.student_name = student_name
                existing.model_name = "FaceNet-ONNX"
                existing.embedding_vector = serialized
                existing.source_images_count = len(image_paths)

        db.commit()
        print("Embeddings zimejengwa upya kwa face images zilizopo.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
