from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Student Attendance API"
    app_env: str = "development"
    app_url: str = "http://127.0.0.1:8000"
    allowed_origins: str = (
        "http://localhost:8081,http://127.0.0.1:8081,http://localhost:19000,"
        "http://127.0.0.1:19000"
    )

    mysql_host: str = "127.0.0.1"
    mysql_port: int = 3306
    mysql_database: str = "student_attendance"
    mysql_user: str = "root"
    mysql_password: str = ""

    upload_dir: str = "storage"
    facenet_model_path: str = "models/facenet.onnx"
    face_similarity_threshold: float = 0.7
    recognition_image_dir: str = "storage/attendance-scans"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def sqlalchemy_database_uri(self) -> str:
        password = self.mysql_password
        return (
            f"mysql+pymysql://{self.mysql_user}:{password}@"
            f"{self.mysql_host}:{self.mysql_port}/{self.mysql_database}"
        )

    @property
    def upload_root(self) -> Path:
        return Path(self.upload_dir).resolve()

    @property
    def facenet_model(self) -> Path:
        return Path(self.facenet_model_path).resolve()

    @property
    def recognition_upload_root(self) -> Path:
        return Path(self.recognition_image_dir).resolve()

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


settings = Settings()
