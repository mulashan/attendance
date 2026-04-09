export type RegistrationResponse = {
  message: string;
  student: {
    id: number;
    name: string;
    training_status: string;
    face_images_count: number;
  };
};

export type AttendanceRecognitionResponse = {
  message: string;
  status: string;
  matched_student_id: number | null;
  matched_student_name: string | null;
  confidence_score: number | null;
};
