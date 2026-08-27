CREATE DATABASE IF NOT EXISTS `student_attendance`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `student_attendance`;

CREATE TABLE IF NOT EXISTS `student_face_images` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `institution_id` BIGINT UNSIGNED NOT NULL,
  `remote_student_id` BIGINT UNSIGNED NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `capture_order` TINYINT UNSIGNED NOT NULL,
  `image_path` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_remote_student_capture_order` (`institution_id`, `remote_student_id`, `capture_order`),
  KEY `idx_student_face_images_institution_id` (`institution_id`),
  KEY `idx_student_face_images_remote_student_id` (`remote_student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_face_embeddings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `institution_id` BIGINT UNSIGNED NOT NULL,
  `remote_student_id` BIGINT UNSIGNED NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `model_name` VARCHAR(100) NOT NULL,
  `embedding_vector` LONGTEXT NOT NULL,
  `source_images_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_remote_student_face_embedding` (`institution_id`, `remote_student_id`),
  KEY `idx_student_face_embeddings_institution_id` (`institution_id`),
  KEY `idx_student_face_embeddings_remote_student_id` (`remote_student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `institution_id` BIGINT UNSIGNED NULL,
  `remote_student_id` BIGINT UNSIGNED NULL,
  `student_name` VARCHAR(255) NULL,
  `status` VARCHAR(50) NOT NULL,
  `confidence_score` DOUBLE NULL,
  `image_path` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_attendance_records_institution_id` (`institution_id`),
  KEY `idx_attendance_records_remote_student_id` (`remote_student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
