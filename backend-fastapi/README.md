# FastAPI Backend

Backend hii ndiyo mbadala wa Laravel kwa project ya student attendance. Inatumia:

- `FastAPI`
- `SQLAlchemy`
- `MySQL`
- `OpenCV` kwa face detection
- `FaceNet ONNX` kwa embeddings
- local file storage kwa picha za uso

## API endpoints

- `POST /api/students/register`
  - multipart form-data
  - `name`: string
  - `face_images[]`: exactly 5 image files
  - inahifadhi picha za mwanafunzi, kisha inatengeneza embedding ya mwanafunzi kama FaceNet model ipo
- `POST /api/attendance/recognize`
  - multipart form-data
  - `face_image`: single image file
  - detect uso, tengeneza embedding, compare na database, kisha mark attendance

## Local server flow

Kwa setup ya PC kama local server:

```text
Mobile app / classroom camera
  -> http://<PC-LAN-IP>:8000/api/students/register
     - PC inasave picha local
     - PC inatengeneza embedding local
     - PC inasave embedding kwenye MySQL local

Mobile app / classroom camera
  -> http://<PC-LAN-IP>:8000/api/attendance/recognize
     - PC inafanya recognition local
     - PC inasave attendance local
```

Embeddings hazitumwi remote. Zinahifadhiwa kwenye table:

```text
student_face_embeddings
```

Local database inabaki na tables hizi tatu tu:

```text
student_face_images
student_face_embeddings
attendance_records
```

`students` na `institutions` hazihifadhiwi local. Local tables zinatumia `institution_id`
na `remote_student_id` kutoka remote database kama reference tu.

Picha za mafunzo zinahifadhiwa local kwenye:

```text
backend-fastapi/storage/student-faces/<institution_id>/<remote_student_id>/
```

Picha za attendance scans zinahifadhiwa local kwenye:

```text
backend-fastapi/storage/attendance-scans/
```

## Setup

1. Tengeneza MySQL database:

```sql
CREATE DATABASE student_attendance CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

2. Tengeneza virtual environment na install dependencies:

```bash
cd backend-fastapi
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

3. Copy env file:

```bash
cp .env.example .env
```

4. Rekebisha `.env` kwa credentials za MySQL yako:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DATABASE=student_attendance
MYSQL_USER=root
MYSQL_PASSWORD=secret
```

5. Tengeneza database na tables kwa mojawapo ya njia hizi:

Njia ya Python script:

```bash
PYTHONPATH=. python scripts/init_db.py
```

Njia ya SQL moja kwa moja:

```bash
mysql -u root -p < sql/init_mysql.sql
```

6. Run server kwa matumizi ya simu/camera kwenye LAN:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Server itakuwa accessible kwenye PC yenyewe kupitia:

```text
http://127.0.0.1:8000
```

Na kwenye simu/camera zilizo kwenye Wi-Fi/LAN moja kupitia IP ya PC, mfano:

```text
http://192.168.88.29:8000
```

Kwenye `mobile-app/.env`, weka:

```env
EXPO_PUBLIC_API_URL=http://192.168.88.29:8000/api
```

Badilisha `192.168.88.29` iwe LAN IP halisi ya PC yako.

Unaweza kupata IP ya PC kwa:

```bash
ipconfig getifaddr en0
```

Kama uko kwenye Ethernet badala ya Wi-Fi, jaribu:

```bash
ipconfig getifaddr en1
```

## Storage

- Picha za wanafunzi zinahifadhiwa kwenye `backend-fastapi/storage/student-faces/<student_id>/`
- URLs za picha zinarudishwa kupitia route ya `/storage/...`

## Notes

- Script `scripts/init_db.py` inatengeneza database, tables, na storage folder.
- `sql/init_mysql.sql` ni alternative kama unapenda ku-run schema moja kwa moja kwa MySQL CLI.
- Ili recognition ifanye kazi kamili, weka FaceNet ONNX model kwenye:

```text
backend-fastapi/models/facenet.onnx
```

- Baada ya kuweka model, verify kwa:

```bash
cd backend-fastapi
source .venv/bin/activate
PYTHONPATH=. python scripts/check_facenet_model.py
```

- Ukiona `Status: READY`, backend iko tayari kutengeneza embeddings na kufanya recognition.
- Kama tayari una wanafunzi uliowasajili kabla ya kuweka model, jenga embeddings zao kwa:

```bash
cd backend-fastapi
source .venv/bin/activate
PYTHONPATH=. python scripts/rebuild_embeddings.py
```

- Request ya kwanza ya kutest recognition unaweza kufanya kwa `curl`:

```bash
curl -X POST http://127.0.0.1:8000/api/attendance/recognize \
  -F "face_image=@/absolute/path/to/test-face.jpg"
```

- Registration endpoint ita-save student dataset hata kama model haijawekwa, lakini `training_status` itabaki `pending_embedding`.
- Recognition endpoint itaweza ku-mark attendance tu baada ya embeddings za wanafunzi kutengenezwa na model kuwepo.
