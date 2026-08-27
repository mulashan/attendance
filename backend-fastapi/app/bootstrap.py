from sqlalchemy import text
from sqlalchemy.engine import Engine

from app.config import settings


def ensure_storage() -> None:
    settings.upload_root.mkdir(parents=True, exist_ok=True)
    settings.recognition_upload_root.mkdir(parents=True, exist_ok=True)
    keep_file = settings.upload_root / ".gitkeep"
    keep_file.touch(exist_ok=True)


def ensure_local_face_schema(engine: Engine) -> None:
    with engine.begin() as connection:
        _drop_foreign_keys(connection, "student_face_images")
        _drop_foreign_keys(connection, "student_face_embeddings")
        _drop_foreign_keys(connection, "attendance_records")

        _ensure_column(
            connection,
            table_name="student_face_images",
            column_name="institution_id",
            definition="BIGINT UNSIGNED NULL AFTER id",
        )
        _ensure_column(
            connection,
            table_name="student_face_images",
            column_name="remote_student_id",
            definition="BIGINT UNSIGNED NULL AFTER institution_id",
        )
        _ensure_column(
            connection,
            table_name="student_face_images",
            column_name="student_name",
            definition="VARCHAR(255) NULL AFTER remote_student_id",
        )

        _ensure_column(
            connection,
            table_name="student_face_embeddings",
            column_name="institution_id",
            definition="BIGINT UNSIGNED NULL AFTER id",
        )
        _ensure_column(
            connection,
            table_name="student_face_embeddings",
            column_name="remote_student_id",
            definition="BIGINT UNSIGNED NULL AFTER institution_id",
        )
        _ensure_column(
            connection,
            table_name="student_face_embeddings",
            column_name="student_name",
            definition="VARCHAR(255) NULL AFTER remote_student_id",
        )

        _ensure_column(
            connection,
            table_name="attendance_records",
            column_name="remote_student_id",
            definition="BIGINT UNSIGNED NULL AFTER institution_id",
        )
        _ensure_column(
            connection,
            table_name="attendance_records",
            column_name="student_name",
            definition="VARCHAR(255) NULL AFTER remote_student_id",
        )

        if _table_exists(connection, "students") and _column_exists(
            connection, "student_face_images", "student_id"
        ):
            connection.execute(
                text(
                    """
                    UPDATE student_face_images sfi
                    JOIN students s ON s.id = sfi.student_id
                    SET
                        sfi.institution_id = COALESCE(sfi.institution_id, s.institution_id),
                        sfi.remote_student_id = COALESCE(sfi.remote_student_id, s.legacy_student_table_id, s.id),
                        sfi.student_name = COALESCE(sfi.student_name, s.name)
                    WHERE sfi.remote_student_id IS NULL
                       OR sfi.institution_id IS NULL
                       OR sfi.student_name IS NULL
                    """
                )
            )

        if _table_exists(connection, "students") and _column_exists(
            connection, "student_face_embeddings", "student_id"
        ):
            connection.execute(
                text(
                    """
                    UPDATE student_face_embeddings sfe
                    JOIN students s ON s.id = sfe.student_id
                    SET
                        sfe.institution_id = COALESCE(sfe.institution_id, s.institution_id),
                        sfe.remote_student_id = COALESCE(sfe.remote_student_id, s.legacy_student_table_id, s.id),
                        sfe.student_name = COALESCE(sfe.student_name, s.name)
                    WHERE sfe.remote_student_id IS NULL
                       OR sfe.institution_id IS NULL
                       OR sfe.student_name IS NULL
                    """
                )
            )

        if _table_exists(connection, "students") and _column_exists(
            connection, "attendance_records", "student_id"
        ):
            connection.execute(
                text(
                    """
                    UPDATE attendance_records ar
                    JOIN students s ON s.id = ar.student_id
                    SET
                        ar.remote_student_id = COALESCE(ar.remote_student_id, s.legacy_student_table_id, s.id),
                        ar.student_name = COALESCE(ar.student_name, s.name),
                        ar.institution_id = COALESCE(ar.institution_id, s.institution_id)
                    WHERE ar.student_id IS NOT NULL
                      AND (
                          ar.remote_student_id IS NULL
                          OR ar.student_name IS NULL
                          OR ar.institution_id IS NULL
                      )
                    """
                )
            )

        connection.execute(
            text(
                """
                DELETE FROM student_face_images
                WHERE institution_id IS NULL
                   OR remote_student_id IS NULL
                   OR student_name IS NULL
                """
            )
        )
        connection.execute(
            text(
                """
                DELETE FROM student_face_embeddings
                WHERE institution_id IS NULL
                   OR remote_student_id IS NULL
                   OR student_name IS NULL
                """
            )
        )

        _drop_index(connection, "student_face_images", "uq_student_capture_order")
        _drop_index(connection, "student_face_embeddings", "uq_student_face_embeddings_student_id")

        _drop_column_if_exists(connection, "student_face_images", "student_id")
        _drop_column_if_exists(connection, "student_face_embeddings", "student_id")
        _drop_column_if_exists(connection, "attendance_records", "student_id")

        connection.execute(
            text(
                """
                ALTER TABLE student_face_images
                MODIFY COLUMN institution_id BIGINT UNSIGNED NOT NULL,
                MODIFY COLUMN remote_student_id BIGINT UNSIGNED NOT NULL,
                MODIFY COLUMN student_name VARCHAR(255) NOT NULL
                """
            )
        )
        connection.execute(
            text(
                """
                ALTER TABLE student_face_embeddings
                MODIFY COLUMN institution_id BIGINT UNSIGNED NOT NULL,
                MODIFY COLUMN remote_student_id BIGINT UNSIGNED NOT NULL,
                MODIFY COLUMN student_name VARCHAR(255) NOT NULL
                """
            )
        )

        _ensure_unique_index(
            connection,
            table_name="student_face_images",
            index_name="uq_remote_student_capture_order",
            definition="""
                CREATE UNIQUE INDEX uq_remote_student_capture_order
                ON student_face_images (institution_id, remote_student_id, capture_order)
            """,
        )
        _ensure_unique_index(
            connection,
            table_name="student_face_embeddings",
            index_name="uq_remote_student_face_embedding",
            definition="""
                CREATE UNIQUE INDEX uq_remote_student_face_embedding
                ON student_face_embeddings (institution_id, remote_student_id)
            """,
        )


def _table_exists(connection, table_name: str) -> bool:
    return bool(
        connection.execute(
            text(
                """
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = DATABASE()
                  AND table_name = :table_name
                """
            ),
            {"table_name": table_name},
        ).scalar_one()
    )


def _ensure_column(connection, table_name: str, column_name: str, definition: str) -> None:
    exists = _column_exists(connection, table_name, column_name)

    if not exists:
        connection.execute(
            text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {definition}")
        )


def _column_exists(connection, table_name: str, column_name: str) -> bool:
    return bool(
        connection.execute(
            text(
                """
                SELECT COUNT(*)
                FROM information_schema.columns
                WHERE table_schema = DATABASE()
                  AND table_name = :table_name
                  AND column_name = :column_name
                """
            ),
            {"table_name": table_name, "column_name": column_name},
        ).scalar_one()
    )


def _drop_column_if_exists(connection, table_name: str, column_name: str) -> None:
    exists = _column_exists(connection, table_name, column_name)

    if exists:
        connection.execute(text(f"ALTER TABLE {table_name} DROP COLUMN {column_name}"))


def _drop_foreign_keys(connection, table_name: str) -> None:
    rows = connection.execute(
        text(
            """
            SELECT constraint_name
            FROM information_schema.table_constraints
            WHERE table_schema = DATABASE()
              AND table_name = :table_name
              AND constraint_type = 'FOREIGN KEY'
            """
        ),
        {"table_name": table_name},
    ).all()

    for row in rows:
        connection.execute(text(f"ALTER TABLE {table_name} DROP FOREIGN KEY {row[0]}"))


def _drop_index(connection, table_name: str, index_name: str) -> None:
    exists = connection.execute(
        text(
            """
            SELECT COUNT(*)
            FROM information_schema.statistics
            WHERE table_schema = DATABASE()
              AND table_name = :table_name
              AND index_name = :index_name
            """
        ),
        {"table_name": table_name, "index_name": index_name},
    ).scalar_one()

    if exists:
        connection.execute(text(f"DROP INDEX {index_name} ON {table_name}"))


def _ensure_unique_index(
    connection,
    table_name: str,
    index_name: str,
    definition: str,
) -> None:
    exists = connection.execute(
        text(
            """
            SELECT COUNT(*)
            FROM information_schema.statistics
            WHERE table_schema = DATABASE()
              AND table_name = :table_name
              AND index_name = :index_name
            """
        ),
        {"table_name": table_name, "index_name": index_name},
    ).scalar_one()

    if not exists:
        connection.execute(text(definition))
