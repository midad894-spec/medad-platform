import "dotenv/config";
import mysql from "mysql2/promise";

/**
 * Creates only the two dedicated automatic-certificate tables.
 * It never alters the legacy certificates, lessons, exams, students, or enrollments tables.
 */
async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required.");
  if (process.env.CONFIRM_CERTIFICATE_MIGRATION !== "apply") {
    throw new Error("Migration blocked. Set CONFIRM_CERTIFICATE_MIGRATION=apply after confirming the target database and taking a backup.");
  }
  const parsedDatabaseUrl = new URL(databaseUrl);
  if (!["mysql:", "mysql2:"].includes(parsedDatabaseUrl.protocol)) throw new Error("DATABASE_URL must use the mysql:// protocol.");
  const connection = await mysql.createConnection(databaseUrl);
  try {
    const [databaseRows] = await connection.query("SELECT DATABASE() AS name");
    const databaseName = (databaseRows as Array<{ name: string | null }>)[0]?.name;
    if (!databaseName) throw new Error("DATABASE_URL did not select a database.");
    console.log("Creating isolated automatic-certificate tables in:", databaseName);
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS course_certificate_templates (
        id int NOT NULL AUTO_INCREMENT,
        courseId int NOT NULL,
        version int NOT NULL,
        title varchar(240) NOT NULL,
        templateUrl text NOT NULL,
        configJson text NOT NULL,
        createdBy int NOT NULL,
        isActive tinyint(1) NOT NULL DEFAULT 1,
        createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY course_certificate_template_version_uq (courseId, version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS certificate_issuances (
        id int NOT NULL AUTO_INCREMENT,
        userId int NOT NULL,
        courseId int NOT NULL,
        templateId int NOT NULL,
        approvedBy int DEFAULT NULL,
        serialNumber varchar(64) NOT NULL,
        verificationToken varchar(64) NOT NULL,
        pdfUrl text DEFAULT NULL,
        status enum('pending','issued','revoked','failed') NOT NULL DEFAULT 'pending',
        issuedAt timestamp NULL DEFAULT NULL,
        createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY certificate_issuance_user_course_uq (userId, courseId),
        UNIQUE KEY certificate_issuance_serial_uq (serialNumber),
        UNIQUE KEY certificate_issuance_token_uq (verificationToken)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [checks] = await connection.execute(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('course_certificate_templates','certificate_issuances')",
    );
    const found = new Set((checks as Array<{ table_name: string }>).map(row => row.table_name));
    if (!found.has("course_certificate_templates") || !found.has("certificate_issuances")) {
      throw new Error("Automatic-certificate table verification failed.");
    }
    console.log("Automatic-certificate tables created and verified. No legacy tables or records were changed.");
  } finally {
    await connection.end();
  }
}
void main().catch(error => {
  console.error("Automatic-certificate setup failed:", error);
  process.exitCode = 1;
});
