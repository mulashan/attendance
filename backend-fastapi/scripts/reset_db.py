import pymysql

from app.config import settings
from app.database import Base, engine
from app.models import AttendanceRecord, Student, StudentFaceEmbedding, StudentFaceImage


def main() -> None:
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
            cursor.execute(f"DROP DATABASE IF EXISTS `{settings.mysql_database}`")
            cursor.execute(
                f"CREATE DATABASE `{settings.mysql_database}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
    finally:
        connection.close()

    Base.metadata.create_all(bind=engine)
    settings.upload_root.mkdir(parents=True, exist_ok=True)
    settings.recognition_upload_root.mkdir(parents=True, exist_ok=True)
    print(f"Database `{settings.mysql_database}` ime-reset na tables zimejengwa upya.")


if __name__ == "__main__":
    main()
