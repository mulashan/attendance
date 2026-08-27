from pydantic import BaseModel, Field


class InstitutionOptionResponse(BaseModel):
    id: int
    name: str


class ClassOptionResponse(BaseModel):
    id: int
    name: str


class StudentOptionResponse(BaseModel):
    id: int
    name: str
    training_status: str
    local_student_id: int | None = None
    remote_student_id: int | None = None
    is_registered: bool = False


class FaceImageResponse(BaseModel):
    capture_order: int
    image_url: str


class StudentPayload(BaseModel):
    id: int
    institution_id: int
    institution_name: str
    name: str
    training_status: str
    face_images_count: int
    face_images: list[FaceImageResponse]


class StudentRegistrationResponse(BaseModel):
    message: str
    student: StudentPayload


class InstitutionListResponse(BaseModel):
    institutions: list[InstitutionOptionResponse]


class InstitutionStudentsResponse(BaseModel):
    institution: InstitutionOptionResponse
    students: list[StudentOptionResponse]


class InstitutionClassesResponse(BaseModel):
    institution: InstitutionOptionResponse
    classes: list[ClassOptionResponse]


class ClassStudentsResponse(BaseModel):
    institution: InstitutionOptionResponse
    class_item: ClassOptionResponse
    students: list[StudentOptionResponse]


class AttendanceMatchResponse(BaseModel):
    matched_student_id: int
    matched_student_name: str
    confidence_score: float


class RecordedAttendanceItemResponse(BaseModel):
    id: int
    institution_id: int | None = None
    remote_student_id: int | None = None
    student_name: str
    confidence_score: float | None = None
    recorded_at: str
    image_url: str


class RecordedAttendanceResponse(BaseModel):
    attendance_date: str
    institution_id: int | None = None
    total_records: int
    records: list[RecordedAttendanceItemResponse]
    unknown_faces_total: int = 0
    unknown_faces: list[RecordedAttendanceItemResponse] = Field(default_factory=list)


class AttendanceRecognitionResponse(BaseModel):
    message: str
    status: str
    institution_id: int | None = None
    matched_student_id: int | None = None
    matched_student_name: str | None = None
    confidence_score: float | None = None
    detected_faces_count: int = 0
    matched_students_count: int = 0
    unmatched_faces_count: int = 0
    saved_attendance_count: int = 0
    duplicate_attendance_count: int = 0
    matches: list[AttendanceMatchResponse] = Field(default_factory=list)
