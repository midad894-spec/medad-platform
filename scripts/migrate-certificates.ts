import "dotenv/config";
import mysql from "mysql2/promise";

async function main() {

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
if (process.env.CONFIRM_CERTIFICATE_MIGRATION !== "apply") {
  throw new Error(
    "Migration blocked. Set CONFIRM_CERTIFICATE_MIGRATION=apply after confirming the target database and taking a backup.",
  );
}

const parsedDatabaseUrl = new URL(databaseUrl);
if (!["mysql:", "mysql2:"].includes(parsedDatabaseUrl.protocol)) {
  throw new Error("DATABASE_URL must use the mysql:// protocol.");
}

const connection = await mysql.createConnection(databaseUrl);

async function tableExists(table: string) {
  const [rows] = await connection.execute(
    "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?",
    [table],
  );
  return Number((rows as Array<{ total: number }>)[0]?.total ?? 0) > 0;
}

async function columnExists(table: string, column: string) {
  const [rows] = await connection.execute(
    "SELECT COUNT(*) AS total FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?",
    [table, column],
  );
  return Number((rows as Array<{ total: number }>)[0]?.total ?? 0) > 0;
}

async function addColumnIfMissing(table: string, column: string, definition: string) {
  if (!(await tableExists(table))) {
    throw new Error(`Required table ${table} does not exist; no column changes were made to it.`);
  }
  if (await columnExists(table, column)) {
    console.log(`Already present: ${table}.${column}`);
    return;
  }
  await connection.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`Added: ${table}.${column}`);
}

try {
  const [databaseRows] = await connection.query("SELECT DATABASE() AS name");
  const databaseName = (databaseRows as Array<{ name: string | null }>)[0]?.name;
  if (!databaseName) throw new Error("DATABASE_URL did not select a database.");

  // Preflight every existing application table before the first DDL statement.
  // This prevents creating certificate tables in the wrong or incomplete schema.
  const requiredTables = ["course_lessons", "course_exams"];
  const missingTables = [];
  for (const table of requiredTables) {
    if (!(await tableExists(table))) missingTables.push(table);
  }
  if (missingTables.length) {
    throw new Error(`Migration aborted before changes: required tables are missing: ${missingTables.join(", ")}.`);
  }

  console.log("Connected to the explicitly confirmed MySQL database:", databaseName);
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
      legacyCertificateId int DEFAULT NULL,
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

  await addColumnIfMissing("course_lessons", "isRequired", "tinyint(1) NOT NULL DEFAULT 1");
  await addColumnIfMissing("course_lessons", "progressWeight", "int NOT NULL DEFAULT 1");
  await addColumnIfMissing("course_exams", "isRequired", "tinyint(1) NOT NULL DEFAULT 1");

  const checks = await Promise.all([
    tableExists("course_certificate_templates"),
    tableExists("certificate_issuances"),
    columnExists("course_lessons", "isRequired"),
    columnExists("course_lessons", "progressWeight"),
    columnExists("course_exams", "isRequired"),
  ]);
  if (checks.some(value => !value)) throw new Error("Post-migration verification failed.");
  console.log("Certificate schema migration completed and verified. Existing student and enrollment rows were not modified.");
} finally {
  await connection.end();
}

}

void main().catch(error => {
  console.error("Certificate migration failed:", error);
  process.exitCode = 1;
});
