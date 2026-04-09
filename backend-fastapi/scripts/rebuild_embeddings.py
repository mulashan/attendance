from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.face_pipeline import face_pipeline
from app.models import Student, StudentFaceEmbedding


def main() -> None:
    db: Session = SessionLocal()
    try:
        students = db.query(Student).all()

        for student in students:
            image_paths = [image.image_path for image in student.face_images]
            if not image_paths:
                continue

            embeddings = [
                face_pipeline.embedding_from_image(face_pipeline.load_image_path(image_path))
                for image_path in image_paths
            ]
            mean_embedding = face_pipeline.mean_embedding(embeddings)
            serialized = face_pipeline.serialize_embedding(mean_embedding)

            existing = (
                db.query(StudentFaceEmbedding)
                .filter(StudentFaceEmbedding.student_id == student.id)
                .one_or_none()
            )

            if existing is None:
                db.add(
                    StudentFaceEmbedding(
                        student_id=student.id,
                        model_name="FaceNet-ONNX",
                        embedding_vector=serialized,
                        source_images_count=len(image_paths),
                    )
                )
            else:
                existing.model_name = "FaceNet-ONNX"
                existing.embedding_vector = serialized
                existing.source_images_count = len(image_paths)

            student.training_status = "ready"

        db.commit()
        print("Embeddings zimejengwa upya kwa wanafunzi waliopo.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
