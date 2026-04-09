from pydantic import BaseModel


class FaceImageResponse(BaseModel):
    capture_order: int
    image_url: str


class StudentPayload(BaseModel):
    id: int
    name: str
    training_status: str
    face_images_count: int
    face_images: list[FaceImageResponse]


class StudentRegistrationResponse(BaseModel):
    message: str
    student: StudentPayload


class AttendanceRecognitionResponse(BaseModel):
    message: str
    status: str
    matched_student_id: int | None = None
    matched_student_name: str | None = None
    confidence_score: float | None = None
