import pymysql

from app.bootstrap import ensure_local_face_schema, ensure_storage
from app.config import settings
from app.database import Base, engine
from app.models import AttendanceRecord, StudentFaceEmbedding, StudentFaceImage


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

def main() -> None:
    ensure_database()
    ensure_storage()
    Base.metadata.create_all(bind=engine)
    ensure_local_face_schema(engine)
    print(f"Database `{settings.mysql_database}` and tables are ready.")


if __name__ == "__main__":
    main()
