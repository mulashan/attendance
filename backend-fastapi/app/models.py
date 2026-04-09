from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.mysql import BIGINT, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Student(Base):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    training_status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)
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

    face_images: Mapped[list["StudentFaceImage"]] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
        order_by="StudentFaceImage.capture_order",
    )
    embedding: Mapped["StudentFaceEmbedding | None"] = relationship(
        back_populates="student",
        cascade="all, delete-orphan",
        uselist=False,
    )
    attendance_records: Mapped[list["AttendanceRecord"]] = relationship(
        back_populates="student",
    )


class StudentFaceImage(Base):
    __tablename__ = "student_face_images"
    __table_args__ = (
        UniqueConstraint("student_id", "capture_order", name="uq_student_capture_order"),
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
    )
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

    student: Mapped[Student] = relationship(back_populates="face_images")


class StudentFaceEmbedding(Base):
    __tablename__ = "student_face_embeddings"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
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

    student: Mapped[Student] = relationship(back_populates="embedding")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, index=True)
    student_id: Mapped[int | None] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("students.id", ondelete="SET NULL"),
        nullable=True,
    )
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

    student: Mapped[Student | None] = relationship(back_populates="attendance_records")
