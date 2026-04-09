import { AttendanceRecognitionResponse, RegistrationResponse } from '../types';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.100:8000/api';

export async function registerStudent(
  name: string,
  faceImages: string[],
): Promise<RegistrationResponse> {
  const formData = new FormData();

  formData.append('name', name);

  faceImages.forEach((uri, index) => {
    formData.append(
      'face_images[]',
      {
        uri,
        name: `student-face-${index + 1}.jpg`,
        type: 'image/jpeg',
      } as any,
    );
  });

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}/students/register`, {
      method: 'POST',
      body: formData,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Imeshindikana kuwasiliana na backend.';

    throw new Error(
      `Imeshindikana kufikia backend. Hakikisha FastAPI ina-run na EXPO_PUBLIC_API_URL ni sahihi. (${message})`,
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message ?? data?.detail ?? 'Imeshindikana kusajili mwanafunzi.');
  }

  return data as RegistrationResponse;
}

export async function recognizeAttendance(
  faceImageUri: string,
): Promise<AttendanceRecognitionResponse> {
  const formData = new FormData();

  formData.append(
    'face_image',
    {
      uri: faceImageUri,
      name: 'attendance-scan.jpg',
      type: 'image/jpeg',
    } as any,
  );

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}/attendance/recognize`, {
      method: 'POST',
      body: formData,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Imeshindikana kuwasiliana na backend.';

    throw new Error(
      `Imeshindikana kufikia backend. Hakikisha FastAPI ina-run na EXPO_PUBLIC_API_URL ni sahihi. (${message})`,
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message ?? data?.detail ?? 'Imeshindikana kufanya recognition.');
  }

  return data as AttendanceRecognitionResponse;
}
