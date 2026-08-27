from datetime import datetime

from sqlalchemy import DateTime, Float, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.mysql import BIGINT, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class StudentFaceImage(Base):
    __tablename__ = "student_face_images"
    __table_args__ = (
        UniqueConstraint(
            "institution_id",
            "remote_student_id",
            "capture_order",
            name="uq_remote_student_capture_order",
        ),
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    institution_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False, index=True)
    remote_student_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False, index=True)
    student_name: Mapped[str] = mapped_column(String(255), nullable=False)
    capture_order: Mapped[int] = mapped_column(TINYINT(unsigned=True), nullable=False)
    image_path: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class StudentFaceEmbedding(Base):
    __tablename__ = "student_face_embeddings"
    __table_args__ = (
        UniqueConstraint(
            "institution_id",
            "remote_student_id",
            name="uq_remote_student_face_embedding",
        ),
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    institution_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False, index=True)
    remote_student_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False, index=True)
    student_name: Mapped[str] = mapped_column(String(255), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    embedding_vector: Mapped[str] = mapped_column(Text, nullable=False)
    source_images_count: Mapped[int] = mapped_column(
        INTEGER(unsigned=True),
        nullable=False,
        default=0,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    institution_id: Mapped[int | None] = mapped_column(
        BIGINT(unsigned=True),
        nullable=True,
        index=True,
    )
    remote_student_id: Mapped[int | None] = mapped_column(
        BIGINT(unsigned=True),
        nullable=True,
        index=True,
    )
    student_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False)
    confidence_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    image_path: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
