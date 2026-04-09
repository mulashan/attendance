import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile


def save_upload_file(upload: UploadFile, destination_dir: Path, prefix: str) -> str:
    destination_dir.mkdir(parents=True, exist_ok=True)
    extension = Path(upload.filename or "").suffix.lower() or ".jpg"
    file_name = f"{prefix}-{uuid4().hex}{extension}"
    file_path = destination_dir / file_name

    with file_path.open("wb") as buffer:
        upload.file.seek(0)
        shutil.copyfileobj(upload.file, buffer)

    return str(file_path)
