-- Additive certificate automation tables.
-- Safe to apply without altering existing students, enrollments, or legacy certificates.
CREATE TABLE IF NOT EXISTS `course_certificate_templates` (
  `id` int NOT NULL AUTO_INCREMENT,
  `courseId` int NOT NULL,
  `version` int NOT NULL,
  `title` varchar(240) NOT NULL,
  `templateUrl` text NOT NULL,
  `configJson` text NOT NULL,
  `createdBy` int NOT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `course_certificate_template_version_uq` (`courseId`, `version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `certificate_issuances` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `courseId` int NOT NULL,
  `templateId` int NOT NULL,
  `approvedBy` int DEFAULT NULL,
  `legacyCertificateId` int DEFAULT NULL,
  `serialNumber` varchar(64) NOT NULL,
  `verificationToken` varchar(64) NOT NULL,
  `pdfUrl` text DEFAULT NULL,
  `status` enum('pending','issued','revoked','failed') NOT NULL DEFAULT 'pending',
  `issuedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `certificate_issuance_user_course_uq` (`userId`, `courseId`),
  UNIQUE KEY `certificate_issuance_serial_uq` (`serialNumber`),
  UNIQUE KEY `certificate_issuance_token_uq` (`verificationToken`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Existing lessons remain required with weight 1 unless an administrator changes them.
ALTER TABLE `course_lessons`
  ADD COLUMN `isRequired` tinyint(1) NOT NULL DEFAULT 1,
  ADD COLUMN `progressWeight` int NOT NULL DEFAULT 1;

-- Existing course exams remain required by default.
ALTER TABLE `course_exams`
  ADD COLUMN `isRequired` tinyint(1) NOT NULL DEFAULT 1;
