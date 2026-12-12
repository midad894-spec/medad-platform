import {
  boolean,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginCode: varchar("loginCode", { length: 64 }),
  passwordHash: text("passwordHash"),
  phone: varchar("phone", { length: 32 }),
  phoneVerified: boolean("phoneVerified").default(false).notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "editor", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const speakers = mysqlTable("speakers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  bio: text("bio"),
  photo: text("photo"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 150 }).notNull().unique(),
});

export const series = mysqlTable("series", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  image: text("image"),
  speakerId: int("speakerId"),
  status: mysqlEnum("status", ["draft", "published", "hidden"]).default("draft").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courses = mysqlTable("courses", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  image: text("image"),
  speakerId: int("speakerId"),
  lectureCount: int("lectureCount").default(0).notNull(),
  startsAt: timestamp("startsAt"),
  endsAt: timestamp("endsAt"),
  status: mysqlEnum("status", ["upcoming", "active", "completed", "draft", "hidden"]).default("draft").notNull(),
  statusLabel: varchar("statusLabel", { length: 100 }),
  registrationLimit: int("registrationLimit"),
  registrationClosesAt: timestamp("registrationClosesAt"),
  registrationClosed: boolean("registrationClosed").default(false).notNull(),
  membersOnly: boolean("membersOnly").default(false).notNull(),
  passingScore: int("passingScore"),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const lectures = mysqlTable("lectures", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  coverImage: text("coverImage"),
  speakerId: int("speakerId"),
  categoryId: int("categoryId"),
  seriesId: int("seriesId"),
  courseId: int("courseId"),
  episodeNumber: int("episodeNumber"),
  audioUrl: text("audioUrl"),
  videoUrl: text("videoUrl"),
  youtubeUrl: text("youtubeUrl"),
  duration: varchar("duration", { length: 24 }),
  publishedAt: timestamp("publishedAt"),
  status: mysqlEnum("status", ["draft", "published", "hidden"]).default("draft").notNull(),
  isFeatured: boolean("isFeatured").default(false).notNull(),
  keywords: text("keywords"),
  views: int("views").default(0).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const articles = mysqlTable("articles", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  title: varchar("title", { length: 240 }).notNull(),
  content: text("content").notNull(),
  excerpt: text("excerpt"),
  author: varchar("author", { length: 180 }),
  image: text("image"),
  categoryId: int("categoryId"),
  keywords: text("keywords"),
  publishedAt: timestamp("publishedAt"),
  status: mysqlEnum("status", ["draft", "published", "hidden"]).default("draft").notNull(),
  isFeatured: boolean("isFeatured").default(false).notNull(),
  views: int("views").default(0).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const reviews = mysqlTable("reviews", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }),
  text: text("text").notNull(),
  program: varchar("program", { length: 240 }),
  imageUrl: text("imageUrl"),
  sortOrder: int("sortOrder").default(0).notNull(),
  visible: boolean("visible").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const siteSettings = mysqlTable("site_settings", {
  id: int("id").autoincrement().primaryKey(),
  settingKey: varchar("settingKey", { length: 100 }).notNull().unique(),
  settingValue: text("settingValue").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const homepageSections = mysqlTable("homepage_sections", {
  id: int("id").autoincrement().primaryKey(),
  sectionKey: varchar("sectionKey", { length: 80 }).notNull().unique(),
  title: varchar("title", { length: 220 }).notNull(),
  subtitle: text("subtitle"),
  ctaLabel: varchar("ctaLabel", { length: 120 }),
  ctaUrl: varchar("ctaUrl", { length: 250 }),
  image: text("image"),
  visible: boolean("visible").default(true).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
});

export const menuItems = mysqlTable("menu_items", {
  id: int("id").autoincrement().primaryKey(),
  label: varchar("label", { length: 100 }).notNull(),
  href: varchar("href", { length: 250 }).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  visible: boolean("visible").default(true).notNull(),
});

export const staticPages = mysqlTable("static_pages", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  title: varchar("title", { length: 240 }).notNull(),
  content: text("content").notNull(),
  metaTitle: varchar("metaTitle", { length: 240 }),
  metaDescription: text("metaDescription"),
  status: mysqlEnum("status", ["draft", "published"]).default("published").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courseLessons = mysqlTable("course_lessons", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  lectureId: int("lectureId"),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  audioUrl: text("audioUrl"),
  videoUrl: text("videoUrl"),
  youtubeUrl: text("youtubeUrl"),
  attachmentUrl: text("attachmentUrl"),
  duration: varchar("duration", { length: 24 }),
  sortOrder: int("sortOrder").default(0).notNull(),
  lessonDate: timestamp("lessonDate"),
  isClosed: boolean("isClosed").default(false).notNull(),
  isPreview: boolean("isPreview").default(false).notNull(),
  isRequired: boolean("isRequired").default(true).notNull(),
  progressWeight: int("progressWeight").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courseSchedules = mysqlTable("course_schedules", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  startsAt: timestamp("startsAt"),
  endsAt: timestamp("endsAt"),
  location: varchar("location", { length: 240 }),
  sortOrder: int("sortOrder").default(0).notNull(),
});

export const enrollments = mysqlTable("enrollments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  courseId: int("courseId").notNull(),
  status: mysqlEnum("status", ["active", "completed", "paused", "blocked"]).default("active").notNull(),
  blockReason: text("blockReason"),
  blockedAt: timestamp("blockedAt"),
  overrideAt: timestamp("overrideAt"),
  enrolledAt: timestamp("enrolledAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courseStages = mysqlTable("course_stages", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  /** Optional standalone course that contains this stage's lessons and exams. */
  stageCourseId: int("stageCourseId"),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  examId: int("examId"),
  sortOrder: int("sortOrder").default(1).notNull(),
  passingScore: int("passingScore").default(60).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courseStageProgress = mysqlTable("course_stage_progress", {
  id: int("id").autoincrement().primaryKey(),
  stageId: int("stageId").notNull(),
  userId: int("userId").notNull(),
  status: mysqlEnum("status", ["locked", "active", "passed", "failed", "excluded"]).default("locked").notNull(),
  score: int("score"),
  percentage: int("percentage"),
  note: text("note"),
  reviewedAt: timestamp("reviewedAt"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const lessonProgress = mysqlTable("lesson_progress", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  lessonId: int("lessonId").notNull(),
  completed: boolean("completed").default(false).notNull(),
  secondsWatched: int("secondsWatched").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const phoneOtps = mysqlTable("phone_otps", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 32 }).notNull(),
  providerReference: varchar("providerReference", { length: 180 }),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const studentProfiles = mysqlTable("student_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  certificateName: varchar("certificateName", { length: 180 }),
  age: int("age"),
  gender: mysqlEnum("gender", ["male", "female"]),
  nationality: varchar("nationality", { length: 120 }),
  country: varchar("country", { length: 120 }),
  notes: text("notes"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const courseAssignments = mysqlTable("course_assignments", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  lessonId: int("lessonId"),
  title: varchar("title", { length: 240 }).notNull(),
  description: text("description"),
  dueAt: timestamp("dueAt"),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const assignmentSubmissions = mysqlTable("assignment_submissions", {
  id: int("id").autoincrement().primaryKey(),
  assignmentId: int("assignmentId").notNull(),
  userId: int("userId").notNull(),
  answer: text("answer").notNull(),
  status: mysqlEnum("status", ["submitted", "reviewed", "needs_revision"]).default("submitted").notNull(),
  submittedAt: timestamp("submittedAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
});

export const certificates = mysqlTable("certificates", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 240 }).notNull(),
  displayName: varchar("displayName", { length: 180 }),
  fileUrl: text("fileUrl"),
  issuedAt: timestamp("issuedAt").defaultNow().notNull(),
});

export const courseCertificateTemplates = mysqlTable("course_certificate_templates", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  version: int("version").notNull(),
  title: varchar("title", { length: 240 }).notNull(),
  templateUrl: text("templateUrl").notNull(),
  configJson: text("configJson").notNull(),
  createdBy: int("createdBy").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  courseVersionUnique: uniqueIndex("course_certificate_template_version_uq").on(table.courseId, table.version),
}));

export const certificateIssuances = mysqlTable("certificate_issuances", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  courseId: int("courseId").notNull(),
  templateId: int("templateId").notNull(),
  approvedBy: int("approvedBy"),
  legacyCertificateId: int("legacyCertificateId"),
  serialNumber: varchar("serialNumber", { length: 64 }).notNull(),
  verificationToken: varchar("verificationToken", { length: 64 }).notNull(),
  pdfUrl: text("pdfUrl"),
  status: mysqlEnum("status", ["pending", "issued", "revoked", "failed"]).default("pending").notNull(),
  issuedAt: timestamp("issuedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  userCourseUnique: uniqueIndex("certificate_issuance_user_course_uq").on(table.userId, table.courseId),
  serialUnique: uniqueIndex("certificate_issuance_serial_uq").on(table.serialNumber),
  tokenUnique: uniqueIndex("certificate_issuance_token_uq").on(table.verificationToken),
}));

export const courseFields = mysqlTable("course_fields", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId").notNull(),
  label: varchar("label", { length: 180 }).notNull(),
  value: text("value").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  visible: boolean("visible").default(true).notNull(),
});

export const courseExams = mysqlTable("course_exams", {
  id: int("id").autoincrement().primaryKey(),
  courseId: int("courseId"),
  title: varchar("title", { length: 240 }).notNull(),
  instructions: text("instructions"),
  opensAt: timestamp("opensAt"),
  closesAt: timestamp("closesAt"),
  passingScore: int("passingScore").default(60).notNull(),
  gradingMode: mysqlEnum("gradingMode", ["auto", "manual"]).default("auto").notNull(),
  maxAttempts: int("maxAttempts").default(1).notNull(),
  isRequired: boolean("isRequired").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const examQuestions = mysqlTable("exam_questions", {
  id: int("id").autoincrement().primaryKey(),
  examId: int("examId").notNull(),
  prompt: text("prompt").notNull(),
  optionA: varchar("optionA", { length: 500 }).notNull(),
  optionB: varchar("optionB", { length: 500 }).notNull(),
  optionC: varchar("optionC", { length: 500 }),
  optionD: varchar("optionD", { length: 500 }),
  correctOption: mysqlEnum("correctOption", ["a", "b", "c", "d"]).notNull(),
  questionType: mysqlEnum("questionType", ["choice", "essay"]).default("choice").notNull(),
  correctOptions: text("correctOptions"),
  points: int("points").default(1).notNull(),
});

export const examAttempts = mysqlTable("exam_attempts", {
  id: int("id").autoincrement().primaryKey(),
  examId: int("examId").notNull(),
  userId: int("userId").notNull(),
  score: int("score").notNull(),
  total: int("total").notNull(),
  percentage: int("percentage").notNull(),
  passed: boolean("passed").notNull(),
  answers: text("answers"),
  published: boolean("published").default(false).notNull(),
  feedback: text("feedback"),
  gradedAt: timestamp("gradedAt"),
  submittedAt: timestamp("submittedAt").defaultNow().notNull(),
});

export const socialLinks = mysqlTable("social_links", {
  id: int("id").autoincrement().primaryKey(),
  label: varchar("label", { length: 100 }).notNull(),
  url: text("url").notNull(),
  icon: varchar("icon", { length: 40 }),
  sortOrder: int("sortOrder").default(0).notNull(),
  visible: boolean("visible").default(true).notNull(),
});

export const sectionButtons = mysqlTable("section_buttons", {
  id: int("id").autoincrement().primaryKey(),
  sectionId: int("sectionId").notNull(),
  label: varchar("label", { length: 100 }).notNull(),
  href: varchar("href", { length: 250 }).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  visible: boolean("visible").default(true).notNull(),
});

export const contactMessages = mysqlTable("contact_messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  name: varchar("name", { length: 180 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  subject: varchar("subject", { length: 240 }),
  message: text("message").notNull(),
  reply: text("reply"),
  repliedAt: timestamp("repliedAt"),
  replyHiddenForStudent: boolean("replyHiddenForStudent").default(false).notNull(),
  status: mysqlEnum("status", ["new", "read", "archived"]).default("new").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  readAt: timestamp("readAt"),
  studentRead: boolean("studentRead").default(true).notNull(),
  deletedForAdmin: boolean("deletedForAdmin").default(false).notNull(),
  deletedForStudent: boolean("deletedForStudent").default(false).notNull(),
});

export const studentMessages = mysqlTable("student_messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  courseId: int("courseId"),
  lessonId: int("lessonId"),
  title: varchar("title", { length: 240 }).notNull(),
  message: text("message").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  deletedForAdmin: boolean("deletedForAdmin").default(false).notNull(),
  deletedForStudent: boolean("deletedForStudent").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
