
# Student Attendance Starter

Project hii sasa ina sehemu mbili kuu:

- `mobile-app/`: Expo React Native app ya kusajili mwanafunzi kwa jina na picha 5 za uso.
- `backend-fastapi/`: FastAPI backend inayotumia MySQL kuhifadhi mwanafunzi, embeddings, na attendance records.

Folders za zamani za `backend/` na `backend-runtime/` zimebaki kama legacy reference ya Laravel, lakini backend ya sasa ya kutumia ni `backend-fastapi/`.

## Flow

1. Msimamizi anaingiza jina la mwanafunzi kwenye app.
2. App inapiga picha 5 za uso wa mwanafunzi kwa front camera.
3. App inatuma jina na picha 5 kwenda FastAPI backend.
4. Backend inahifadhi mwanafunzi, picha zake, na status ya training kwenye MySQL.
5. Backend hutengeneza embedding za FaceNet kwa mwanafunzi.
6. Picha ya attendance ikitumwa, backend inafanya detect uso, embedding, compare na database, kisha inamark attendance.

## Mobile app

```bash
cd mobile-app
npm install
npx expo run:android
```

Baada ya kutengeneza development build:

```bash
cd mobile-app
npm run start:dev-client
```

Weka `EXPO_PUBLIC_API_URL` kwenye `.env` ya mobile app kwa IP ya machine yako, mfano:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.100:8000/api
```

## FastAPI backend

```bash
cd backend-fastapi
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Tengeneza database ya MySQL:

```sql
CREATE DATABASE student_attendance CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Halafu run backend:

```bash
cd backend-fastapi
source .venv/bin/activate
PYTHONPATH=. python scripts/init_db.py
uvicorn app.main:app --reload
```

## API

- `POST /api/students/register`
  - multipart form-data
  - `name`: string
  - `face_images[]`: exactly 5 image files
- `POST /api/attendance/recognize`
  - detect face, build embedding, compare na database, kisha mark attendance

## Notes

- FastAPI backend ina script ya `scripts/init_db.py` ya kutengeneza database na tables.
- Picha za wanafunzi zinahifadhiwa kwenye `backend-fastapi/storage/`.
- FaceNet ONNX model inatakiwa kuwekwa kwenye `backend-fastapi/models/facenet.onnx`.

# attendance
its for automatic attendance registration by applying ai

