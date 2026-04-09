import pymysql

from app.config import settings
from app.database import Base, engine
from app.models import AttendanceRecord, Student, StudentFaceEmbedding, StudentFaceImage


def ensure_database() -> None:
    connection = pymysql.connect(
        host=settings.mysql_host,
        port=settings.mysql_port,
        user=settings.mysql_user,
        password=settings.mysql_password,
        charset="utf8mb4",
        autocommit=True,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                f"CREATE DATABASE IF NOT EXISTS `{settings.mysql_database}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
    finally:
        connection.close()


def ensure_storage() -> None:
    settings.upload_root.mkdir(parents=True, exist_ok=True)
    settings.recognition_upload_root.mkdir(parents=True, exist_ok=True)
    keep_file = settings.upload_root / ".gitkeep"
    keep_file.touch(exist_ok=True)


def main() -> None:
    ensure_database()
    ensure_storage()
    Base.metadata.create_all(bind=engine)
    print(f"Database `{settings.mysql_database}` and tables are ready.")


if __name__ == "__main__":
    main()
