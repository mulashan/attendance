export type InstitutionOption = {
  id: number;
  name: string;
};

export type ClassOption = {
  id: number;
  name: string;
};

export type StudentOption = {
  id: number;
  name: string;
  training_status: string;
  local_student_id?: number | null;
  remote_student_id?: number | null;
  is_registered?: boolean;
};

export type InstitutionListResponse = {
  institutions: InstitutionOption[];
};

export type InstitutionStudentsResponse = {
  institution: InstitutionOption;
  students: StudentOption[];
};

export type InstitutionClassesResponse = {
  institution: InstitutionOption;
  classes: ClassOption[];
};

export type ClassStudentsResponse = {
  institution: InstitutionOption;
  class_item: ClassOption;
  students: StudentOption[];
};

export type RegistrationResponse = {
  message: string;
  student: {
    id: number;
    institution_id: number;
    institution_name: string;
    name: string;
    training_status: string;
    face_images_count: number;
  };
};

export type AttendanceRecognitionResponse = {
  message: string;
  status: string;
  institution_id: number | null;
  matched_student_id: number | null;
  matched_student_name: string | null;
  confidence_score: number | null;
  detected_faces_count?: number;
  matched_students_count?: number;
  unmatched_faces_count?: number;
  saved_attendance_count?: number;
  duplicate_attendance_count?: number;
  matches?: Array<{
    matched_student_id: number;
    matched_student_name: string;
    confidence_score: number;
  }>;
};

export type RecordedAttendanceItem = {
  id: number;
  institution_id: number | null;
  remote_student_id: number | null;
  student_name: string;
  confidence_score: number | null;
  recorded_at: string;
  image_url: string;
};

export type RecordedAttendanceResponse = {
  attendance_date: string;
  institution_id: number | null;
  total_records: number;
  records: RecordedAttendanceItem[];
  unknown_faces_total: number;
  unknown_faces: RecordedAttendanceItem[];
};

export type LoginSession = {
  status: number;
  user_id: number;
  first_name: string;
  last_name: string;
  user_type: string;
  initial_username: string;
  user_photo: string | null;
  db_id: number;
  school_name: string;
  logged_in: boolean;
};
