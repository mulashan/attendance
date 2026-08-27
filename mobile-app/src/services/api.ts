import {
  AttendanceRecognitionResponse,
  ClassStudentsResponse,
  InstitutionClassesResponse,
  InstitutionListResponse,
  InstitutionStudentsResponse,
  LoginSession,
  RecordedAttendanceResponse,
  RegistrationResponse,
  StudentOption,
} from '../types';

const REMOTE_LOGIN_URL = 'https://econnect.advaensure.co.tz/app_users_validate';
const REMOTE_SELECTION_API_BASE_URL = 'https://econnect.advaensure.co.tz';
const LOCAL_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000/api'
).replace(/\/+$/, '');
const STANDARD_REQUEST_TIMEOUT_MS = 12000;
const REGISTRATION_UPLOAD_TIMEOUT_MS = 90000;
const RECOGNITION_UPLOAD_TIMEOUT_MS = 45000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchRemoteSelection(path: string): Promise<any> {
  const response = await fetchWithTimeout(
    `${REMOTE_SELECTION_API_BASE_URL}${path}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
    STANDARD_REQUEST_TIMEOUT_MS,
  );

  const rawText = await response.text();
  const normalizedText = rawText.trim();

  if (!response.ok) {
    throw new Error(`Remote source imerudisha kosa la ${response.status}.`);
  }

  if (!normalizedText) {
    return [];
  }

  try {
    return JSON.parse(normalizedText);
  } catch {
    const cleanedText = normalizedText.replace(/,\s*$/, '');
    const wrappedText = cleanedText.startsWith('[') ? cleanedText : `[${cleanedText}]`;
    return JSON.parse(wrappedText);
  }
}

function ensureRemoteList(payload: any): any[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload === 'object') {
    for (const key of ['data', 'results', 'students', 'classes', 'institutions']) {
      if (Array.isArray(payload[key])) {
        return payload[key];
      }
    }
    return [payload];
  }

  return [];
}

function parseRemoteInstitutions(payload: any): InstitutionListResponse {
  const institutions = ensureRemoteList(payload)
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const rawId = item.db_id ?? item.id;
      const rawName = item.instituition ?? item.institution ?? item.name;

      if (rawId == null || rawName == null) {
        return null;
      }

      const id = Number(String(rawId).trim());
      const name = String(rawName).trim();

      if (!Number.isFinite(id) || !name) {
        return null;
      }

      return { id, name };
    })
    .filter((item): item is { id: number; name: string } => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  return { institutions };
}

function normalizeLoginResponse(payload: any): LoginSession {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Login API imerudisha jibu lisilotarajiwa.');
  }

  if (Number(payload.status) !== 200) {
    throw new Error(String(payload.message ?? 'Wrong Username or Password'));
  }

  const dbId = Number(payload.db_id);
  const userId = Number(payload.user_id);

  if (!Number.isFinite(dbId) || !Number.isFinite(userId)) {
    throw new Error('Login API imerudisha taarifa za user zisizokamilika.');
  }

  return {
    status: 200,
    user_id: userId,
    first_name: String(payload.first_name ?? '').trim(),
    last_name: String(payload.last_name ?? '').trim(),
    user_type: String(payload.user_type ?? '').trim(),
    initial_username: String(payload.initial_username ?? '').trim(),
    user_photo: payload.user_photo ? String(payload.user_photo) : null,
    db_id: dbId,
    school_name: String(payload.school_name ?? '').trim(),
    logged_in: Boolean(payload.logged_in),
  };
}

function parseRemoteClasses(payload: any, institutionId: number): InstitutionClassesResponse {
  const classes = ensureRemoteList(payload)
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const rawId = item.id ?? item.class_id ?? item.initial_class;
      const rawName = item.class_name ?? item.class ?? item.name;

      if (rawId == null || rawName == null) {
        return null;
      }

      const id = Number(String(rawId).trim());
      const name = String(rawName).trim();

      if (!Number.isFinite(id) || !name) {
        return null;
      }

      return { id, name };
    })
    .filter((item): item is { id: number; name: string } => item !== null);

  return {
    institution: { id: institutionId, name: `Institution ${institutionId}` },
    classes,
  };
}

function parseRemoteStudents(payload: any, institutionId: number, classId: number): ClassStudentsResponse {
  const students: StudentOption[] = [];

  for (const item of ensureRemoteList(payload)) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const rawId = item.student_id ?? item.id;
    const rawName = item.student_name ?? item.full_name ?? item.name;

    if (rawId == null || rawName == null) {
      continue;
    }

    const remoteStudentId = Number(String(rawId).trim());
    const name = String(rawName).trim();

    if (!Number.isFinite(remoteStudentId) || !name) {
      continue;
    }

    students.push({
      id: remoteStudentId,
      name,
      training_status: 'not_registered',
      local_student_id: null,
      remote_student_id: remoteStudentId,
      is_registered: false,
    });
  }

  students.sort((a, b) => a.name.localeCompare(b.name));

  return {
    institution: { id: institutionId, name: `Institution ${institutionId}` },
    class_item: { id: classId, name: `Class ${classId}` },
    students,
  };
}

function normalizeRegistrationResponse(
  payload: any,
  institutionId: number,
  student: StudentOption,
  faceImagesCount: number,
): RegistrationResponse {
  if (payload && typeof payload === 'object' && payload.student && typeof payload.student === 'object') {
    return payload as RegistrationResponse;
  }

  return {
    message:
      (payload && typeof payload === 'object' && (payload.message ?? payload.detail)) ||
      'Usajili umehifadhiwa.',
    student: {
      id:
        (payload && typeof payload === 'object' && Number(payload.id ?? payload.student_id)) ||
        student.remote_student_id ||
        student.id,
      institution_id: institutionId,
      institution_name: `Institution ${institutionId}`,
      name: student.name,
      training_status:
        (payload && typeof payload === 'object' && String(payload.training_status ?? 'pending')) ||
        'pending',
      face_images_count: faceImagesCount,
    },
  };
}

function getNetworkErrorMessage(error: unknown, fallbackMessage: string): string {
  if (!(error instanceof Error)) {
    return fallbackMessage;
  }

  if (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted')) {
    return 'Request imechukua muda mrefu kuliko kawaida. Hakikisha internet ipo vizuri kisha jaribu tena.';
  }

  return error.message;
}

function localApiUrl(path: string): string {
  return `${LOCAL_API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function buildIpCameraSnapshotPreviewUrl(snapshotUrl: string, version = Date.now()): string {
  const query = new URLSearchParams({
    snapshot_url: snapshotUrl.trim(),
    ts: String(version),
  });

  return localApiUrl(`/ip-camera/snapshot?${query.toString()}`);
}

async function parseJsonOrText(response: Response): Promise<any> {
  const rawText = await response.text();

  if (!rawText.trim()) {
    return null;
  }

  try {
    return JSON.parse(rawText);
  } catch {
    return { message: rawText.trim() };
  }
}

function throwServerError(response: Response, data: any, fallback: string): never {
  const serverMessage = data?.message ?? data?.detail;
  throw new Error(
    serverMessage
      ? `Local server imerudisha kosa la ${response.status}: ${serverMessage}`
      : `${fallback} Local server imerudisha kosa la ${response.status}.`,
  );
}

export async function registerStudent(
  institutionId: number,
  classId: number | null,
  student: StudentOption,
  faceImages: string[],
): Promise<RegistrationResponse> {
  const formData = new FormData();

  formData.append('institution_id', String(institutionId));
  formData.append('db_id', String(institutionId));
  if (typeof classId === 'number') {
    formData.append('class_id', String(classId));
    formData.append('initial_class', String(classId));
  }
  if (typeof student.local_student_id === 'number') {
    formData.append('student_id', String(student.local_student_id));
  }
  if (typeof student.remote_student_id === 'number') {
    formData.append('remote_student_id', String(student.remote_student_id));
  }
  formData.append('name', student.name);
  formData.append('student_name', student.name);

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
    response = await fetchWithTimeout(localApiUrl('/students/register'), {
      method: 'POST',
      body: formData,
    }, REGISTRATION_UPLOAD_TIMEOUT_MS);
  } catch (error) {
    const message = getNetworkErrorMessage(
      error,
      'Imeshindikana kuwasiliana na local registration server.',
    );

    throw new Error(
      `Imeshindikana kufikia local server ya registration (${LOCAL_API_BASE_URL}). ${message}`,
    );
  }

  const data = await parseJsonOrText(response);

  if (!response.ok) {
    throwServerError(response, data, 'Registration imeshindikana.');
  }

  return normalizeRegistrationResponse(data, institutionId, student, faceImages.length);
}

export async function loginAppUser(username: string, password: string): Promise<LoginSession> {
  const formData = new FormData();
  formData.append('username', username.trim());
  formData.append('pswd', password);

  let response: Response;

  try {
    response = await fetchWithTimeout(
      REMOTE_LOGIN_URL,
      {
        method: 'POST',
        body: formData,
        headers: {
          Accept: 'application/json',
        },
      },
      STANDARD_REQUEST_TIMEOUT_MS,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Imeshindikana kuwasiliana na login endpoint.';
    throw new Error(`Imeshindikana kufikia login endpoint. (${message})`);
  }

  const rawText = await response.text();
  let data: any = null;

  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { status: 201, message: rawText.trim() };
    }
  }

  if (!response.ok) {
    throw new Error(data?.message ?? 'Login imeshindikana.');
  }

  return normalizeLoginResponse(data);
}

export async function fetchInstitutions(): Promise<InstitutionListResponse> {
  try {
    const payload = await fetchRemoteSelection('/schools_item/2');
    return parseRemoteInstitutions(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Imeshindikana kuwasiliana na remote source.';
    throw new Error(
      `Imeshindikana kupata institutions kutoka remote source. (${message})`,
    );
  }
}

export async function fetchInstitutionStudents(
  institutionId: number,
): Promise<InstitutionStudentsResponse> {
  return {
    institution: { id: institutionId, name: `Institution ${institutionId}` },
    students: [],
  };
}

export async function fetchInstitutionClasses(
  institutionId: number,
): Promise<InstitutionClassesResponse> {
  try {
    const payload = await fetchRemoteSelection(`/school_chosen/${institutionId}`);
    return parseRemoteClasses(payload, institutionId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Imeshindikana kuwasiliana na remote source.';
    throw new Error(
      `Imeshindikana kupata classes kutoka remote source. (${message})`,
    );
  }
}

export async function fetchClassStudents(
  institutionId: number,
  classId: number,
): Promise<ClassStudentsResponse> {
  try {
    const payload = await fetchRemoteSelection(`/class_students/${classId}/${institutionId}`);
    return parseRemoteStudents(payload, institutionId, classId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Imeshindikana kuwasiliana na remote source.';
    throw new Error(
      `Imeshindikana kupata wanafunzi wa class hii kutoka remote source. (${message})`,
    );
  }
}

export async function recognizeAttendance(
  faceImageUri: string,
  institutionId: number,
): Promise<AttendanceRecognitionResponse> {
  const formData = new FormData();

  formData.append('institution_id', String(institutionId));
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
    response = await fetchWithTimeout(
      localApiUrl('/attendance/recognize'),
      {
        method: 'POST',
        body: formData,
      },
      RECOGNITION_UPLOAD_TIMEOUT_MS,
    );
  } catch (error) {
    const message = getNetworkErrorMessage(
      error,
      'Imeshindikana kuwasiliana na local recognition server.',
    );
    throw new Error(
      `Imeshindikana kufikia local server ya recognition (${LOCAL_API_BASE_URL}). ${message}`,
    );
  }

  const data = await parseJsonOrText(response);

  if (!response.ok) {
    throwServerError(response, data, 'Recognition imeshindikana.');
  }

  return data as AttendanceRecognitionResponse;
}

export async function recognizeAttendanceFromIpCamera(
  snapshotUrl: string,
  institutionId: number,
): Promise<AttendanceRecognitionResponse> {
  const formData = new FormData();

  formData.append('institution_id', String(institutionId));
  formData.append('snapshot_url', snapshotUrl.trim());

  let response: Response;

  try {
    response = await fetchWithTimeout(
      localApiUrl('/attendance/recognize-ip-camera'),
      {
        method: 'POST',
        body: formData,
      },
      RECOGNITION_UPLOAD_TIMEOUT_MS,
    );
  } catch (error) {
    const message = getNetworkErrorMessage(
      error,
      'Imeshindikana kuwasiliana na local recognition server.',
    );
    throw new Error(
      `Imeshindikana kufikia local server ya IP camera recognition (${LOCAL_API_BASE_URL}). ${message}`,
    );
  }

  const data = await parseJsonOrText(response);

  if (!response.ok) {
    throwServerError(response, data, 'IP camera recognition imeshindikana.');
  }

  return data as AttendanceRecognitionResponse;
}

export async function fetchRecordedAttendance(
  institutionId: number,
  attendanceDate: string,
): Promise<RecordedAttendanceResponse> {
  const query = new URLSearchParams({
    institution_id: String(institutionId),
    attendance_date: attendanceDate,
  });

  let response: Response;

  try {
    response = await fetchWithTimeout(
      localApiUrl(`/attendance/records?${query.toString()}`),
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      },
      STANDARD_REQUEST_TIMEOUT_MS,
    );
  } catch (error) {
    const message = getNetworkErrorMessage(
      error,
      'Imeshindikana kuwasiliana na local attendance server.',
    );
    throw new Error(
      `Imeshindikana kufikia recorded attendance (${LOCAL_API_BASE_URL}). ${message}`,
    );
  }

  const data = await parseJsonOrText(response);

  if (!response.ok) {
    throwServerError(response, data, 'Recorded attendance imeshindikana.');
  }

  return data as RecordedAttendanceResponse;
}
