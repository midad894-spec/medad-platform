import { and, asc, desc, eq, inArray, like, lt, ne, or, sql } from "drizzle-orm";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import {
  articles,
  assignmentSubmissions,
  categories,
  certificates,
  courseCertificateTemplates,
  certificateIssuances,
  contactMessages,
  courseAssignments,
  courseFields,
  courseLessons,
  courseSchedules,
  courseExams,
  courseStages,
  courseStageProgress,
  examQuestions,
  examAttempts,
  courses,
  enrollments,
  homepageSections,
  InsertUser,
  lectures,
  lessonProgress,
  menuItems,
  phoneOtps,
  sectionButtons,
  series,
  siteSettings,
  socialLinks,
  speakers,
  staticPages,
  studentProfiles,
  studentMessages,
  reviews,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { storageGetSignedUrl, storagePut } from "./storage";
import { renderCertificatePdf } from "./certificates/renderPdf";

let _db: ReturnType<typeof drizzle> | null = null;
let menuSeedPromise: Promise<void> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = drizzle(process.env.DATABASE_URL); }
    catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  if (user.email) {
    const byEmail = (await db.select({ id: users.id, openId: users.openId }).from(users).where(eq(users.email, user.email)).limit(1))[0];
    if (byEmail && byEmail.openId !== user.openId) {
      await db.update(users).set({ openId: user.openId, name: user.name ?? null, loginMethod: user.loginMethod ?? null, lastSignedIn: user.lastSignedIn ?? new Date(), ...(user.email.toLowerCase() === ENV.ownerEmail.toLowerCase() ? { role: "admin" as const } : {}) }).where(eq(users.id, byEmail.id));
      return;
    }
  }
  const values: InsertUser = { openId: user.openId, name: user.name ?? null, email: user.email ?? null, loginMethod: user.loginMethod ?? null, lastSignedIn: user.lastSignedIn ?? new Date() };
  const isOwner = user.openId === ENV.ownerOpenId || user.email?.toLowerCase() === ENV.ownerEmail.toLowerCase();
  if (user.role) values.role = user.role;
  else if (isOwner) values.role = "admin";
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: { name: values.name, email: values.email, loginMethod: values.loginMethod, lastSignedIn: new Date(), ...(isOwner ? { role: "admin" as const } : {}) } });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export function normalizePhone(phone: string) {
  const normalized = phone.replace(/[\s()-]/g, "");
  return normalized.startsWith("+") ? normalized : `+${normalized}`;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  return expectedBuffer.length === actual.length && timingSafeEqual(actual, expectedBuffer);
}

export async function registerEmailUser(data: { email: string; password: string; name: string; certificateName?: string; age?: number; gender?: "male" | "female"; nationality?: string; country?: string }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const email = data.email.trim().toLowerCase();
  const existing = (await db.select().from(users).where(or(eq(users.email, email), eq(users.openId, `email:${email}`))).limit(1))[0];
  if (existing?.passwordHash) throw new Error("هذا البريد مسجل بالفعل. استخدم تسجيل الدخول.");
  const passwordHash = hashPassword(data.password);
  const userId = existing?.id;
  if (userId) await db.update(users).set({ name: data.name.trim(), email, passwordHash, loginMethod: "email", lastSignedIn: new Date() }).where(eq(users.id, userId));
  else { const result = await db.insert(users).values({ openId: `email:${email}`, name: data.name.trim(), email, passwordHash, loginMethod: "email" }); }
  const saved = userId ? userId : Number((await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0]?.id ?? 0);
  await db.insert(studentProfiles).values({ userId: saved, certificateName: data.certificateName?.trim() || data.name.trim(), age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null }).onDuplicateKeyUpdate({ set: { certificateName: data.certificateName?.trim() || data.name.trim(), age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null, updatedAt: new Date() } });
  return (await db.select().from(users).where(eq(users.id, saved)).limit(1))[0];
}

export async function loginEmailUser(identifierInput: string, password: string) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const identifier = identifierInput.trim().toLowerCase();
  const user = (await db.select().from(users).where(or(eq(users.email, identifier), eq(users.loginCode, identifier), eq(users.openId, `email:${identifier}`))).limit(1))[0];
  if (!user) throw new Error("هذا البريد أو كود الدخول غير موجود. أنشئ حسابًا أولًا أو راجع الإدارة.");
  if (!user.passwordHash) throw new Error("هذا البريد مرتبط بحساب Google أو الجوال، وليس له كلمة مرور بريدية.");
  if (!verifyPassword(password, user.passwordHash)) throw new Error("كلمة المرور غير صحيحة.");
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
  return { ...user, lastSignedIn: new Date() };
}

export async function savePhoneChallenge(phone: string, providerReference: string | null) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const now = new Date();
  await db.delete(phoneOtps).where(and(eq(phoneOtps.phone, phone), lt(phoneOtps.expiresAt, now)));
  return db.insert(phoneOtps).values({ phone, providerReference, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
}

export async function getPhoneChallenge(phone: string) {
  const db = await getDb(); if (!db) return null;
  const result = await db.select().from(phoneOtps).where(and(eq(phoneOtps.phone, phone), sql`${phoneOtps.expiresAt} > now()`)).orderBy(desc(phoneOtps.createdAt)).limit(1);
  return result[0] ?? null;
}

export async function upsertPhoneUser(phone: string, data?: { name?: string; certificateName?: string; age?: number; gender?: "male" | "female"; nationality?: string; country?: string }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const existing = (await db.select().from(users).where(eq(users.phone, phone)).limit(1))[0];
  if (existing) { await db.update(users).set({ phoneVerified: true, name: data?.name?.trim() || existing.name || "طالب مداد", lastSignedIn: new Date() }).where(eq(users.id, existing.id)); if (data) await db.insert(studentProfiles).values({ userId: existing.id, certificateName: data.certificateName?.trim() || data.name?.trim() || existing.name || "طالب مداد", age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null }).onDuplicateKeyUpdate({ set: { certificateName: data.certificateName?.trim() || data.name?.trim() || existing.name || "طالب مداد", age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null, updatedAt: new Date() } }); return { ...existing, name: data?.name || existing.name || "طالب مداد", phoneVerified: true }; }
  const openId = `phone:${phone}`;
  await db.insert(users).values({ openId, name: data?.name?.trim() || "طالب مداد", phone, phoneVerified: true, loginMethod: "phone", lastSignedIn: new Date() });
  const created = (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0]; if (created && data) await db.insert(studentProfiles).values({ userId: created.id, certificateName: data.certificateName?.trim() || data.name?.trim() || "طالب مداد", age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null }); return created;
}

const seed: Record<string, any[]> = {
  settings: [
    ["siteName", "مداد"], ["siteTagline", "يسري بنور اليقين"],
    ["siteDescription", "منصة علمية هادئة تُعين على طلب العلم النافع وبناء اليقين."],
    ["primaryColor", "#1d6b5c"], ["accentColor", "#caa663"], ["defaultTheme", "light"],
    ["email", ""], ["copyright", "© مداد — جميع الحقوق محفوظة"], ["footerFollowTitle", "تابع مداد"], ["footerFollowText", "كن قريبًا من جديد المحاضرات والدورات والمقالات."],
    ["facebook", "#"], ["telegram", "#"], ["youtube", "#"], ["x", "#"],
  ],
  sections: [
    ["hero", "نورٌ يسري إلى القلب والعقل", "محتوى أصيل، مُرتّب، وقريب منك في كل وقت.", "ابدأ الاستماع", "/lectures", "https://images.unsplash.com/photo-1519817650390-64a93db51149?auto=format&fit=crop&w=1800&q=85", 1, 1],
    ["latest", "أحدث ما أُضيف", "انتقِ ما يفتح لك بابًا جديدًا إلى العلم والعمل.", "كل المحتوى", "/search", null, 1, 2],
    ["about", "عن مداد", "مساحة رصينة للمحاضرات والدورات والمقالات؛ تعتني بجمال العرض ووضوح الطريق.", "تعرّف علينا", "/about", null, 1, 7],
    ["join", "رافقنا في طريق العلم", "تابع جديد المحتوى، واحتفظ بما يلامس قلبك من فائدة.", "عرض القنوات", "/contact", null, 1, 8],
  ],
  menu: [["الرئيسية", "/", 1, 1], ["المحاضرات", "/lectures", 2, 1], ["الدورات", "/courses", 3, 1], ["السلاسل", "/series", 4, 1], ["المقالات", "/articles", 5, 1], ["من نحن", "/about", 6, 1]],
  speakers: [["الشيخ أحمد العتيبي", "مهتم ببناء النفس وتعميق المعاني الإيمانية في الحياة اليومية.", null], ["د. عمر المقبل", "باحث ومدرّس في العلوم الشرعية والتربوية.", null], ["أ. مريم الحربي", "كاتبة وباحثة في التربية والوعي الإيماني.", null]],
  categories: [["تزكية النفس", "tazkiyah"], ["بناء الجيل", "tarbiyah"], ["مهارات الحياة", "skills"], ["تدبر", "tadabbur"]],
  lectures: [
    ["how-to-learn", "كيف أتعلم ماذا أتعلم", "دليل عملي يساعدك في ترتيب طريقك العلمي، واختيار ما يناسب مرحلتك ووقتك.", "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?auto=format&fit=crop&w=1200&q=80", 1, 3, null, null, 1, "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", "", "", "42:18", "published", 1, "التعلم، منهجية، علم", 1840, 1],
    ["high-aspiration", "علو الهمة", "كيف تستعيد هِمتك، وتحوّل النية الصادقة إلى خطوات ثابتة وواقعية.", "https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format&fit=crop&w=1200&q=80", 2, 1, null, null, 2, "", "", "", "31:05", "published", 1, "همة، طموح، تزكية", 1240, 2],
    ["understanding", "كيف نخرج من مشكلة التفاهم", "مدخل رحيم لفهم الفروق وبناء حديث أكثر إنصافًا داخل الأسرة والمجتمع.", "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80", 1, 3, null, null, 3, "", "", "", "36:40", "published", 0, "تفاهم، أسرة، حوار", 980, 3],
    ["companions-generation", "كيف تأسس جيل الصحابة", "قراءة في المعالم التربوية التي صنعت جيلًا حيًا بالقرآن والعمل.", "https://images.unsplash.com/photo-1490730141103-6cac27aaab94?auto=format&fit=crop&w=1200&q=80", 2, 2, null, null, 1, "", "", "", "54:10", "published", 1, "صحابة، تربية، قرآن", 2450, 4],
    ["rest-of-soul", "استراحة النفس", "وقفة قصيرة تعيد إلى القلب سكينته، وإلى اليوم معناه الهادئ.", "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80", 1, 1, null, null, 4, "", "", "", "18:25", "published", 0, "نفس، طمأنينة، راحة", 760, 5],
  ],
  courses: [["course-heart", "فقه القلب", "دورة متدرجة لفهم أعمال القلوب وبناء العادات التي تثبتها.", "https://images.unsplash.com/photo-1542816417-0983c9c9ad53?auto=format&fit=crop&w=1200&q=80", 1, 8, "active", 1], ["course-quran", "مع القرآن", "صحبة عملية مع آيات الكتاب؛ تدبرًا وعملًا وبناءً للمعنى.", "https://images.unsplash.com/photo-1490730141103-6cac27aaab94?auto=format&fit=crop&w=1200&q=80", 2, 12, "upcoming", 2]],
  series: [["series-daily", "حديث إلى النفس", "سلسلة من الوقفات القصيرة التي تضيء الداخل بلطف.", "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80", 1, "published", 1], ["series-building", "بناء الإنسان", "معالم تربوية عملية للباحث عن التحول المتزن.", "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?auto=format&fit=crop&w=1200&q=80", 2, "published", 2]],
  articles: [["article-meaning", "حين يكون للوقت معنى", "وقفة في صناعة يومٍ لا يستهلكنا، بل يقرّبنا مما نريد.", "مريم الحربي", "https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1200&q=80", 3, "الوقت، وعي، إنتاجية", "published", 1, 810, 1], ["article-stillness", "في سكينة البدايات", "كيف تبدأ بخطوات قليلة، وتمنح نفسك فرصة الاستمرار.", "أحمد العتيبي", "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1200&q=80", 1, "سكينة، بداية، عادات", "published", 0, 520, 2]],
  pages: [["about", "من نحن", "مداد منصة محتوى إسلامي تُقدِّم العلم في صورة هادئة، دقيقة، وقريبة. نؤمن أن أثر الكلمة الصادقة يبدأ من وضوحها وينمو بالمداومة عليها."], ["privacy", "سياسة الخصوصية", "نحترم خصوصيتك، ولا نستخدم بياناتك إلا بالقدر اللازم لتشغيل المنصة وتحسين تجربتك. لا نبيع بيانات الزائرين أو نشاركها لأغراض تسويقية."], ["terms", "شروط الاستخدام", "المحتوى المنشور في مداد محفوظ الحقوق لأصحابه. استخدامك للمنصة يعني التزامك باحترام المحتوى وعدم إعادة نشره دون إذن." ]],
};

export async function ensureSeedData() {
  const db = await getDb(); if (!db) return;
  const existing = await db.select({ id: siteSettings.id }).from(siteSettings).limit(1); if (existing.length) return;
  await db.insert(siteSettings).values(seed.settings.map(([settingKey, settingValue]) => ({ settingKey, settingValue })));
  await db.insert(homepageSections).values(seed.sections.map(([sectionKey, title, subtitle, ctaLabel, ctaUrl, image, visible, sortOrder]) => ({ sectionKey, title, subtitle, ctaLabel, ctaUrl, image, visible: Boolean(visible), sortOrder })));
  await db.insert(menuItems).values(seed.menu.map(([label, href, sortOrder, visible]) => ({ label, href, sortOrder, visible: Boolean(visible) })));
  await db.insert(speakers).values(seed.speakers.map(([name, bio, photo]) => ({ name, bio, photo })));
  await db.insert(categories).values(seed.categories.map(([name, slug]) => ({ name, slug })));
  await db.insert(lectures).values(seed.lectures.map(([slug, title, description, coverImage, speakerId, categoryId, seriesId, courseId, episodeNumber, audioUrl, videoUrl, youtubeUrl, duration, status, isFeatured, keywords, views, sortOrder]) => ({ slug, title, description, coverImage, speakerId, categoryId, seriesId, courseId, episodeNumber, audioUrl, videoUrl, youtubeUrl, duration, status: status as "published", isFeatured: Boolean(isFeatured), keywords, views, sortOrder, publishedAt: new Date() })));
  await db.insert(courses).values(seed.courses.map(([slug, title, description, image, speakerId, lectureCount, status, sortOrder]) => ({ slug, title, description, image, speakerId, lectureCount, status: status as "active" | "upcoming", sortOrder })));
  await db.insert(series).values(seed.series.map(([slug, title, description, image, speakerId, status, sortOrder]) => ({ slug, title, description, image, speakerId, status: status as "published", sortOrder })));
  await db.insert(articles).values(seed.articles.map(([slug, title, excerpt, author, image, categoryId, keywords, status, isFeatured, views, sortOrder]) => ({ slug, title, excerpt, content: `${excerpt}\n\nهذه مساحة المقال الكاملة، ويمكن تعديلها من لوحة الإدارة باستخدام محرر النصوص.`, author, image, categoryId, keywords, status: status as "published", isFeatured: Boolean(isFeatured), views, sortOrder, publishedAt: new Date() })));
  await db.insert(staticPages).values(seed.pages.map(([slug, title, content]) => ({ slug, title, content, metaTitle: title, metaDescription: content })));
}

let reviewMigrationPromise: Promise<void> | null = null;
async function ensureReviewRows() {
  if (reviewMigrationPromise) return reviewMigrationPromise;
  reviewMigrationPromise = (async () => {
    const db = await getDb();
    if (!db) return;
    const existing = await db.select({ id: reviews.id }).from(reviews).limit(1);
    if (existing.length) return;
    const legacy = (await db.select({ value: siteSettings.settingValue }).from(siteSettings).where(eq(siteSettings.settingKey, "reviews_items")).limit(1))[0]?.value;
    if (!legacy) return;
    try {
      const parsed = JSON.parse(legacy);
      const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
      if (items.length) await db.insert(reviews).values(items.filter((item: any) => item && typeof item.text === "string" && item.text.trim()).map((item: any, index: number) => ({ name: item.name ? String(item.name).slice(0, 180) : null, text: String(item.text).trim(), program: item.program ? String(item.program).slice(0, 240) : null, imageUrl: item.imageUrl ? String(item.imageUrl) : null, sortOrder: index, visible: item.visible !== false })));
    } catch { /* ignore malformed legacy data; the admin can create fresh rows */ }
  })().catch(error => { reviewMigrationPromise = null; throw error; });
  return reviewMigrationPromise;
}
export async function listReviews(includeHidden = false) {
  await ensureSeedData(); await ensureReviewRows(); const db = await getDb(); if (!db) return [];
  return includeHidden ? db.select().from(reviews).orderBy(asc(reviews.sortOrder), asc(reviews.id)) : db.select().from(reviews).where(eq(reviews.visible, true)).orderBy(asc(reviews.sortOrder), asc(reviews.id));
}
export async function createReview(data: { name?: string; text: string; program?: string; imageUrl?: string; sortOrder?: number; visible?: boolean }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable"); await ensureReviewRows(); const max = (await db.select({ sortOrder: reviews.sortOrder }).from(reviews).orderBy(desc(reviews.sortOrder)).limit(1))[0]?.sortOrder ?? -1; return db.insert(reviews).values({ name: data.name?.trim() || null, text: data.text.trim(), program: data.program?.trim() || null, imageUrl: data.imageUrl || null, sortOrder: data.sortOrder ?? max + 1, visible: data.visible !== false });
}
export async function updateReview(id: number, data: { name?: string; text: string; program?: string; imageUrl?: string; sortOrder?: number; visible?: boolean }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(reviews).set({ name: data.name?.trim() || null, text: data.text.trim(), program: data.program?.trim() || null, imageUrl: data.imageUrl || null, sortOrder: data.sortOrder ?? 0, visible: data.visible !== false, updatedAt: new Date() }).where(eq(reviews.id, id));
}
export async function deleteReview(id: number) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(reviews).where(eq(reviews.id, id));
}
export async function getSiteData() {
  await ensureSeedData(); const db = await getDb(); if (!db) return null;
  // Menu items are seeded only during the first database seed above. Do not
  // recreate deleted items here: deletion is an intentional admin choice.
  const existingLinks = await db.select({ id: socialLinks.id }).from(socialLinks).limit(1);
  if (!existingLinks.length) await db.insert(socialLinks).values([{ label: "Telegram", url: "#", icon: "telegram", sortOrder: 1, visible: true }, { label: "YouTube", url: "#", icon: "youtube", sortOrder: 2, visible: true }, { label: "X", url: "#", icon: "x", sortOrder: 3, visible: true }]);
  const [settings, sections, menu, links, buttons, reviewRows] = await Promise.all([db.select().from(siteSettings), db.select().from(homepageSections).orderBy(asc(homepageSections.sortOrder)), db.select().from(menuItems).orderBy(asc(menuItems.sortOrder)), db.select().from(socialLinks).where(eq(socialLinks.visible, true)).orderBy(asc(socialLinks.sortOrder)), db.select().from(sectionButtons).where(eq(sectionButtons.visible, true)).orderBy(asc(sectionButtons.sortOrder)), listReviews(false)]);
  return { settings, sections, menu, links, buttons, reviews: reviewRows };
}

export async function getHomeData(userId?: number) {
  await ensureSeedData(); const db = await getDb(); if (!db) return null;
  const [site, latest, featured, coursesRows, seriesList, articlesList] = await Promise.all([
    getSiteData(),
    db.select({ id: lectures.id, slug: lectures.slug, title: lectures.title, description: lectures.description, coverImage: lectures.coverImage, duration: lectures.duration, publishedAt: lectures.publishedAt, views: lectures.views, speakerName: speakers.name, categoryName: categories.name }).from(lectures).leftJoin(speakers, eq(lectures.speakerId, speakers.id)).leftJoin(categories, eq(lectures.categoryId, categories.id)).where(eq(lectures.status, "published")).orderBy(desc(lectures.createdAt)).limit(6),
    db.select({ id: lectures.id, slug: lectures.slug, title: lectures.title, description: lectures.description, coverImage: lectures.coverImage, duration: lectures.duration, speakerName: speakers.name }).from(lectures).leftJoin(speakers, eq(lectures.speakerId, speakers.id)).where(and(eq(lectures.status, "published"), eq(lectures.isFeatured, true))).orderBy(asc(lectures.sortOrder)).limit(3),
    db.select({ id: courses.id, slug: courses.slug, title: courses.title, description: courses.description, image: courses.image, lectureCount: courses.lectureCount, status: courses.status, statusLabel: courses.statusLabel, membersOnly: courses.membersOnly, speakerName: speakers.name }).from(courses).leftJoin(speakers, eq(courses.speakerId, speakers.id)).where(ne(courses.status, "hidden")).orderBy(asc(courses.sortOrder)),
    db.select({ id: series.id, slug: series.slug, title: series.title, description: series.description, image: series.image, speakerName: speakers.name }).from(series).leftJoin(speakers, eq(series.speakerId, speakers.id)).where(eq(series.status, "published")).orderBy(asc(series.sortOrder)).limit(3),
    db.select({ id: articles.id, slug: articles.slug, title: articles.title, excerpt: articles.excerpt, image: articles.image, author: articles.author, publishedAt: articles.publishedAt }).from(articles).where(eq(articles.status, "published")).orderBy(desc(articles.publishedAt)).limit(3),
  ]);
  const linkedStageRows = await db.select({ stageCourseId: courseStages.stageCourseId }).from(courseStages).where(sql`${courseStages.stageCourseId} is not null`);
  const stageCourseIds = new Set(linkedStageRows.map(row => row.stageCourseId).filter((id): id is number => id !== null));
  const enrolledIds = userId ? new Set((await db.select({ courseId: enrollments.courseId }).from(enrollments).where(eq(enrollments.userId, userId))).map(row => row.courseId)) : new Set<number>();
  const coursesList = coursesRows.filter(course => !stageCourseIds.has(course.id) && (!course.membersOnly || enrolledIds.has(course.id))).slice(0, 3);
  return { site, latest, featured, courses: coursesList, series: seriesList, articles: articlesList };
}

type Kind = "lectures" | "courses" | "series" | "articles";
export async function listContent(kind: Kind, filters?: { q?: string; category?: string; speaker?: string }, userId?: number) {
  await ensureSeedData(); const db = await getDb(); if (!db) return [];
  const q = filters?.q?.trim(); const term = q ? `%${q}%` : undefined;
  if (kind === "lectures") {
    const conditions = [eq(lectures.status, "published")]; if (term) conditions.push(or(like(lectures.title, term), like(lectures.description, term), like(lectures.keywords, term))!);
    return db.select({ id: lectures.id, slug: lectures.slug, title: lectures.title, description: lectures.description, coverImage: lectures.coverImage, duration: lectures.duration, views: lectures.views, publishedAt: lectures.publishedAt, speakerName: speakers.name, categoryName: categories.name }).from(lectures).leftJoin(speakers, eq(lectures.speakerId, speakers.id)).leftJoin(categories, eq(lectures.categoryId, categories.id)).where(and(...conditions)).orderBy(asc(lectures.sortOrder));
  }
  if (kind === "courses") { const rows = await db.select({ id: courses.id, slug: courses.slug, title: courses.title, description: courses.description, image: courses.image, lectureCount: courses.lectureCount, status: courses.status, statusLabel: courses.statusLabel, membersOnly: courses.membersOnly, speakerName: speakers.name }).from(courses).leftJoin(speakers, eq(courses.speakerId, speakers.id)).where(ne(courses.status, "hidden")).orderBy(asc(courses.sortOrder)); const linkedStageRows = await db.select({ stageCourseId: courseStages.stageCourseId }).from(courseStages).where(sql`${courseStages.stageCourseId} is not null`); const stageCourseIds = new Set(linkedStageRows.map(row => row.stageCourseId).filter((id): id is number => id !== null)); const enrolledIds = userId ? new Set((await db.select({ courseId: enrollments.courseId }).from(enrollments).where(eq(enrollments.userId, userId))).map(row => row.courseId)) : new Set<number>(); return rows.filter(course => !stageCourseIds.has(course.id) && (!course.membersOnly || enrolledIds.has(course.id))); }
  if (kind === "series") return db.select({ id: series.id, slug: series.slug, title: series.title, description: series.description, image: series.image, speakerName: speakers.name }).from(series).leftJoin(speakers, eq(series.speakerId, speakers.id)).where(eq(series.status, "published")).orderBy(asc(series.sortOrder));
  return db.select({ id: articles.id, slug: articles.slug, title: articles.title, excerpt: articles.excerpt, image: articles.image, author: articles.author, publishedAt: articles.publishedAt, views: articles.views }).from(articles).where(eq(articles.status, "published")).orderBy(asc(articles.sortOrder));
}

export async function getDetail(kind: Kind, slug: string, userId?: number) {
  await ensureSeedData(); const db = await getDb(); if (!db) return null;
  if (kind === "courses") { const course = (await db.select().from(courses).where(eq(courses.slug, slug)).limit(1))[0]; if (!course || course.status === "hidden") return null; const linkedStage = (await db.select({ id: courseStages.id }).from(courseStages).where(eq(courseStages.stageCourseId, course.id)).limit(1))[0]; if (linkedStage) return null; if (course.membersOnly) { if (!userId) return null; const membership = (await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, course.id))).limit(1))[0]; if (!membership) return null; } return course; }
  if (kind === "lectures") { const rows = await db.select({ id: lectures.id, slug: lectures.slug, title: lectures.title, description: lectures.description, coverImage: lectures.coverImage, duration: lectures.duration, audioUrl: lectures.audioUrl, videoUrl: lectures.videoUrl, youtubeUrl: lectures.youtubeUrl, episodeNumber: lectures.episodeNumber, publishedAt: lectures.publishedAt, views: lectures.views, speakerName: speakers.name, categoryName: categories.name, seriesTitle: series.title }).from(lectures).leftJoin(speakers, eq(lectures.speakerId, speakers.id)).leftJoin(categories, eq(lectures.categoryId, categories.id)).leftJoin(series, eq(lectures.seriesId, series.id)).where(and(eq(lectures.slug, slug), eq(lectures.status, "published"))).limit(1); return rows[0] ?? null; }
  if (kind === "series") { const rows = await db.select({ id: series.id, slug: series.slug, title: series.title, description: series.description, image: series.image, speakerName: speakers.name }).from(series).leftJoin(speakers, eq(series.speakerId, speakers.id)).where(eq(series.slug, slug)).limit(1); return rows[0] ?? null; }
  const rows = await db.select({ id: articles.id, slug: articles.slug, title: articles.title, content: articles.content, excerpt: articles.excerpt, image: articles.image, author: articles.author, publishedAt: articles.publishedAt, views: articles.views, categoryName: categories.name }).from(articles).leftJoin(categories, eq(articles.categoryId, categories.id)).where(and(eq(articles.slug, slug), eq(articles.status, "published"))).limit(1); return rows[0] ?? null;
}

export async function searchContent(query: string) {
  await ensureSeedData(); const db = await getDb(); if (!db || !query.trim()) return [];
  const term = `%${query.trim()}%`;
  const [lectureRows, courseRows, seriesRows, articleRows, speakerRows] = await Promise.all([
    db.select({ id: lectures.id, slug: lectures.slug, title: lectures.title, description: lectures.description }).from(lectures).where(and(eq(lectures.status, "published"), or(like(lectures.title, term), like(lectures.description, term), like(lectures.keywords, term))!)).limit(12),
    db.select({ id: courses.id, slug: courses.slug, title: courses.title, description: courses.description }).from(courses).where(or(like(courses.title, term), like(courses.description, term))!).limit(12),
    db.select({ id: series.id, slug: series.slug, title: series.title, description: series.description }).from(series).where(and(eq(series.status, "published"), or(like(series.title, term), like(series.description, term))!)).limit(12),
    db.select({ id: articles.id, slug: articles.slug, title: articles.title, description: articles.excerpt }).from(articles).where(and(eq(articles.status, "published"), or(like(articles.title, term), like(articles.content, term), like(articles.keywords, term))!)).limit(12),
    db.select({ id: speakers.id, slug: speakers.id, title: speakers.name, description: speakers.bio }).from(speakers).where(like(speakers.name, term)).limit(12),
  ]);
  return [...lectureRows.map(x => ({ ...x, type: "محاضرة", href: `/lectures/${x.slug}` })), ...courseRows.map(x => ({ ...x, type: "دورة", href: `/courses/${x.slug}` })), ...seriesRows.map(x => ({ ...x, type: "سلسلة", href: `/series/${x.slug}` })), ...articleRows.map(x => ({ ...x, type: "مقال", href: `/articles/${x.slug}` })), ...speakerRows.map(x => ({ ...x, type: "محاضر", href: "/lectures" }))];
}

export async function getStaticPage(slug: string) { await ensureSeedData(); const db = await getDb(); if (!db) return null; const rows = await db.select().from(staticPages).where(and(eq(staticPages.slug, slug), eq(staticPages.status, "published"))).limit(1); return rows[0] ?? null; }

export async function getAdminOverview() {
  await ensureSeedData(); const db = await getDb(); if (!db) return null;
  const [lectureCount, courseCount, seriesCount, articleCount, recent, popular] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(lectures), db.select({ count: sql<number>`count(*)` }).from(courses), db.select({ count: sql<number>`count(*)` }).from(series), db.select({ count: sql<number>`count(*)` }).from(articles),
    db.select({ id: lectures.id, title: lectures.title, status: lectures.status, createdAt: lectures.createdAt }).from(lectures).orderBy(desc(lectures.createdAt)).limit(6),
    db.select({ id: lectures.id, title: lectures.title, views: lectures.views }).from(lectures).orderBy(desc(lectures.views)).limit(5),
  ]);
  return { counts: { lectures: Number(lectureCount[0]?.count ?? 0), courses: Number(courseCount[0]?.count ?? 0), series: Number(seriesCount[0]?.count ?? 0), articles: Number(articleCount[0]?.count ?? 0) }, recent, popular };
}

export async function getAdminContent(kind: Kind | "settings" | "menu" | "sections" | "pages" | "users") {
  await ensureSeedData(); const db = await getDb(); if (!db) return [];
  if (kind === "settings") return db.select().from(siteSettings).orderBy(asc(siteSettings.settingKey));
  if (kind === "menu") return db.select().from(menuItems).orderBy(asc(menuItems.sortOrder));
  if (kind === "sections") return db.select().from(homepageSections).orderBy(asc(homepageSections.sortOrder));
  if (kind === "pages") return db.select().from(staticPages);
  if (kind === "users") return db.select({ id: users.id, name: users.name, email: users.email, role: users.role, lastSignedIn: users.lastSignedIn }).from(users).orderBy(desc(users.lastSignedIn));
  if (kind === "lectures") return db.select({ id: lectures.id, title: lectures.title, slug: lectures.slug, status: lectures.status, isFeatured: lectures.isFeatured, sortOrder: lectures.sortOrder, views: lectures.views, speakerName: speakers.name }).from(lectures).leftJoin(speakers, eq(lectures.speakerId, speakers.id)).orderBy(asc(lectures.sortOrder));
  if (kind === "courses") return db.select({ id: courses.id, title: courses.title, slug: courses.slug, status: courses.status, statusLabel: courses.statusLabel, registrationLimit: courses.registrationLimit, registrationClosesAt: courses.registrationClosesAt, registrationClosed: courses.registrationClosed, membersOnly: courses.membersOnly, passingScore: courses.passingScore, sortOrder: courses.sortOrder, lectureCount: courses.lectureCount, speakerName: speakers.name }).from(courses).leftJoin(speakers, eq(courses.speakerId, speakers.id)).orderBy(asc(courses.sortOrder));
  if (kind === "series") return db.select({ id: series.id, title: series.title, slug: series.slug, status: series.status, sortOrder: series.sortOrder, speakerName: speakers.name }).from(series).leftJoin(speakers, eq(series.speakerId, speakers.id)).orderBy(asc(series.sortOrder));
  return db.select({ id: articles.id, title: articles.title, slug: articles.slug, status: articles.status, isFeatured: articles.isFeatured, sortOrder: articles.sortOrder, views: articles.views, author: articles.author }).from(articles).orderBy(asc(articles.sortOrder));
}

async function resolveSpeakerId(db: any, value: unknown) { const name = String(value || "").trim(); if (!name) return null; const found = await db.select({ id: speakers.id }).from(speakers).where(eq(speakers.name, name)).limit(1); if (found[0]) return found[0].id; const inserted = await db.insert(speakers).values({ name, bio: null, photo: null }); return Number(inserted[0]?.insertId ?? inserted.insertId); }
export async function createAdminContent(kind: Kind, data: Record<string, unknown>) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable"); const slug = String(data.slug || `${kind.slice(0, -1)}-${Date.now()}`);
  if (kind === "lectures") return db.insert(lectures).values({ slug, title: String(data.title), description: String(data.description || ""), coverImage: String(data.image || ""), duration: String(data.duration || ""), audioUrl: String(data.audioUrl || ""), videoUrl: String(data.videoUrl || ""), youtubeUrl: String(data.youtubeUrl || ""), speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), categoryId: data.categoryId ? Number(data.categoryId) : null, status: (data.status === "published" ? "published" : "draft"), isFeatured: Boolean(data.isFeatured), keywords: String(data.keywords || ""), publishedAt: data.status === "published" ? new Date() : null });
  if (kind === "courses") return db.insert(courses).values({ slug, title: String(data.title), speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), description: String(data.description || ""), image: String(data.image || ""), lectureCount: Number(data.lectureCount || 0), statusLabel: data.statusLabel ? String(data.statusLabel) : null, registrationLimit: data.registrationLimit ? Number(data.registrationLimit) : null, registrationClosesAt: data.registrationClosesAt ? new Date(String(data.registrationClosesAt)) : null, registrationClosed: Boolean(data.registrationClosed), membersOnly: Boolean(data.membersOnly), passingScore: data.passingScore ? Number(data.passingScore) : null, status: data.status === "active" ? "active" : data.status === "upcoming" ? "upcoming" : data.status === "completed" ? "completed" : data.status === "hidden" ? "hidden" : "draft" });
  if (kind === "series") return db.insert(series).values({ slug, title: String(data.title), speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), description: String(data.description || ""), image: String(data.image || ""), status: (data.status === "published" ? "published" : "draft") });
  return db.insert(articles).values({ slug, title: String(data.title), content: String(data.content || data.description || ""), excerpt: String(data.description || ""), author: String(data.author || ""), image: String(data.image || ""), status: (data.status === "published" ? "published" : "draft"), isFeatured: Boolean(data.isFeatured), publishedAt: data.status === "published" ? new Date() : null });
}

export async function updateAdminContent(kind: Kind, id: number, data: Record<string, unknown>) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  if (kind === "lectures") return db.update(lectures).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title: String(data.title), description: String(data.description || ""), coverImage: String(data.image || ""), duration: String(data.duration || ""), audioUrl: String(data.audioUrl || ""), videoUrl: String(data.videoUrl || ""), youtubeUrl: String(data.youtubeUrl || ""), status: data.status === "published" ? "published" : data.status === "hidden" ? "hidden" : "draft", isFeatured: Boolean(data.isFeatured), keywords: String(data.keywords || ""), updatedAt: new Date() }).where(eq(lectures.id, id));
  if (kind === "courses") return db.update(courses).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title: String(data.title), description: String(data.description || ""), image: String(data.image || ""), statusLabel: data.statusLabel ? String(data.statusLabel) : null, registrationLimit: data.registrationLimit ? Number(data.registrationLimit) : null, registrationClosesAt: data.registrationClosesAt ? new Date(String(data.registrationClosesAt)) : null, registrationClosed: Boolean(data.registrationClosed), membersOnly: Boolean(data.membersOnly), passingScore: data.passingScore ? Number(data.passingScore) : null, status: data.status === "active" ? "active" : data.status === "upcoming" ? "upcoming" : data.status === "completed" ? "completed" : data.status === "hidden" ? "hidden" : "draft", updatedAt: new Date() }).where(eq(courses.id, id));
  if (kind === "series") return db.update(series).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title: String(data.title), description: String(data.description || ""), image: String(data.image || ""), status: data.status === "published" ? "published" : data.status === "hidden" ? "hidden" : "draft", updatedAt: new Date() }).where(eq(series.id, id));
  return db.update(articles).set({ title: String(data.title), content: String(data.content || data.description || ""), excerpt: String(data.description || ""), author: String(data.author || ""), image: String(data.image || ""), status: data.status === "published" ? "published" : data.status === "hidden" ? "hidden" : "draft", isFeatured: Boolean(data.isFeatured), updatedAt: new Date() }).where(eq(articles.id, id));
}

export async function deleteAdminContent(kind: Kind, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); if (kind === "lectures") return db.delete(lectures).where(eq(lectures.id, id)); if (kind === "courses") { const examRows = await db.select({ id: courseExams.id }).from(courseExams).where(eq(courseExams.courseId, id)); for (const exam of examRows) { await db.delete(examAttempts).where(eq(examAttempts.examId, exam.id)); await db.delete(examQuestions).where(eq(examQuestions.examId, exam.id)); } await db.delete(courseExams).where(eq(courseExams.courseId, id)); const assignmentRows = await db.select({ id: courseAssignments.id }).from(courseAssignments).where(eq(courseAssignments.courseId, id)); for (const assignment of assignmentRows) await db.delete(assignmentSubmissions).where(eq(assignmentSubmissions.assignmentId, assignment.id)); await db.delete(courseAssignments).where(eq(courseAssignments.courseId, id)); const lessonRows = await db.select({ id: courseLessons.id }).from(courseLessons).where(eq(courseLessons.courseId, id)); for (const lesson of lessonRows) await db.delete(lessonProgress).where(eq(lessonProgress.lessonId, lesson.id)); await db.delete(courseLessons).where(eq(courseLessons.courseId, id)); await db.delete(courseSchedules).where(eq(courseSchedules.courseId, id)); await db.delete(courseFields).where(eq(courseFields.courseId, id)); const stageRows = await db.select({ id: courseStages.id }).from(courseStages).where(eq(courseStages.courseId, id)); for (const stage of stageRows) await db.delete(courseStageProgress).where(eq(courseStageProgress.stageId, stage.id)); await db.delete(courseStages).where(eq(courseStages.courseId, id)); await db.delete(certificates).where(eq(certificates.courseId, id)); await db.delete(enrollments).where(eq(enrollments.courseId, id)); return db.delete(courses).where(eq(courses.id, id)); } if (kind === "series") return db.delete(series).where(eq(series.id, id)); return db.delete(articles).where(eq(articles.id, id)); }


export async function cloneCourse(courseId: number, title: string) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const source = (await db.select().from(courses).where(eq(courses.id, courseId)).limit(1))[0];
  if (!source) throw new Error("الدورة الأصلية غير موجودة.");
  const slug = `${source.slug}-copy-${Date.now()}`;
  const courseResult = await db.insert(courses).values({ slug, title: title.trim(), description: source.description, image: source.image, speakerId: source.speakerId, lectureCount: source.lectureCount, startsAt: source.startsAt, endsAt: source.endsAt, status: "active", statusLabel: source.statusLabel || "مستمرة", registrationLimit: null, registrationClosesAt: null, registrationClosed: false, passingScore: source.passingScore, sortOrder: source.sortOrder }).$returningId();
  const newCourseId = Number(courseResult[0]?.id);
  if (!newCourseId) throw new Error("تعذر إنشاء النسخة.");
  const lessons = await db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId));
  const lessonMap = new Map<number, number>();
  for (const lesson of lessons) { const result = await db.insert(courseLessons).values({ courseId: newCourseId, lectureId: lesson.lectureId, title: lesson.title, description: lesson.description, audioUrl: lesson.audioUrl, videoUrl: lesson.videoUrl, youtubeUrl: lesson.youtubeUrl, attachmentUrl: lesson.attachmentUrl, duration: lesson.duration, sortOrder: lesson.sortOrder, lessonDate: lesson.lessonDate, isClosed: lesson.isClosed, isPreview: lesson.isPreview }).$returningId(); lessonMap.set(lesson.id, Number(result[0]?.id)); }
  const schedules = await db.select().from(courseSchedules).where(eq(courseSchedules.courseId, courseId));
  if (schedules.length) await db.insert(courseSchedules).values(schedules.map(item => ({ courseId: newCourseId, title: item.title, description: item.description, startsAt: item.startsAt, endsAt: item.endsAt, location: item.location, sortOrder: item.sortOrder })));
  const fields = await db.select().from(courseFields).where(eq(courseFields.courseId, courseId));
  if (fields.length) await db.insert(courseFields).values(fields.map(item => ({ courseId: newCourseId, label: item.label, value: item.value, sortOrder: item.sortOrder, visible: item.visible })));
  const assignments = await db.select().from(courseAssignments).where(eq(courseAssignments.courseId, courseId));
  if (assignments.length) await db.insert(courseAssignments).values(assignments.map(item => ({ courseId: newCourseId, lessonId: item.lessonId ? (lessonMap.get(item.lessonId) ?? null) : null, title: item.title, description: item.description, dueAt: item.dueAt, sortOrder: item.sortOrder })));
  const exams = await db.select().from(courseExams).where(eq(courseExams.courseId, courseId));
  const examMap = new Map<number, number>();
  for (const exam of exams) { const examResult = await db.insert(courseExams).values({ courseId: newCourseId, title: exam.title, instructions: exam.instructions, opensAt: exam.opensAt, closesAt: exam.closesAt, passingScore: exam.passingScore, gradingMode: exam.gradingMode, maxAttempts: exam.maxAttempts }).$returningId(); const newExamId = Number(examResult[0]?.id); examMap.set(exam.id, newExamId); const questions = await db.select().from(examQuestions).where(eq(examQuestions.examId, exam.id)); if (questions.length) await db.insert(examQuestions).values(questions.map(q => ({ examId: newExamId, prompt: q.prompt, optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD, correctOption: q.correctOption, questionType: q.questionType, correctOptions: q.correctOptions, points: q.points }))); }
  const stages = await db.select().from(courseStages).where(eq(courseStages.courseId, courseId));
  if (stages.length) await db.insert(courseStages).values(stages.map(stage => ({ courseId: newCourseId, title: stage.title, description: stage.description, examId: stage.examId ? (examMap.get(stage.examId) ?? null) : null, sortOrder: stage.sortOrder, passingScore: stage.passingScore })));
  return { id: newCourseId, slug, title: title.trim() };
}

export async function cloneExam(examId: number, title: string, courseId: number | null) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const source = (await db.select().from(courseExams).where(eq(courseExams.id, examId)).limit(1))[0];
  if (!source) throw new Error("الاختبار الأصلي غير موجود.");
  const result = await db.insert(courseExams).values({ courseId, title: title.trim(), instructions: source.instructions, opensAt: source.opensAt, closesAt: source.closesAt, passingScore: source.passingScore, gradingMode: source.gradingMode, maxAttempts: source.maxAttempts, isRequired: source.isRequired }).$returningId();
  const newId = Number(result[0]?.id); if (!newId) throw new Error("تعذر نسخ الاختبار.");
  const questions = await db.select().from(examQuestions).where(eq(examQuestions.examId, examId));
  if (questions.length) await db.insert(examQuestions).values(questions.map(q => ({ examId: newId, prompt: q.prompt, optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD, correctOption: q.correctOption, questionType: q.questionType, correctOptions: q.correctOptions, points: q.points })));
  return { id: newId, title: title.trim(), courseId };
}
export async function getStudentCourseLessons(userId: number, courseId: number) {
  const db = await getDb(); if (!db) return [];
  return db.select({ id: courseLessons.id, title: courseLessons.title, lessonDate: courseLessons.lessonDate, completed: lessonProgress.completed, secondsWatched: lessonProgress.secondsWatched }).from(courseLessons).leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, courseLessons.id), eq(lessonProgress.userId, userId))).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder));
}
export async function setAdminLessonProgress(userId: number, lessonId: number, completed: boolean) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable"); const existing = (await db.select({ id: lessonProgress.id }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId))).limit(1))[0]; if (existing) return db.update(lessonProgress).set({ completed, updatedAt: new Date() }).where(eq(lessonProgress.id, existing.id)); return db.insert(lessonProgress).values({ userId, lessonId, completed, secondsWatched: 0 });
}

export async function saveCourseCertificatePolicy(data: { courseId: number; userId: number; policy: Record<string, unknown> }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const course = (await db.select({ id: courses.id }).from(courses).where(eq(courses.id, data.courseId)).limit(1))[0];
  if (!course) throw new Error("الدورة غير موجودة.");
  await db.insert(siteSettings).values({ settingKey: `certificate_policy_${data.courseId}`, settingValue: JSON.stringify(data.policy) }).onDuplicateKeyUpdate({ set: { settingValue: JSON.stringify(data.policy), updatedAt: new Date() } });
  const templateUrl = typeof data.policy.templateUrl === "string" ? data.policy.templateUrl.trim() : "";
  if (templateUrl) {
    const configJson = JSON.stringify(data.policy);
    const active = (await db.select({ id: courseCertificateTemplates.id, version: courseCertificateTemplates.version, templateUrl: courseCertificateTemplates.templateUrl, configJson: courseCertificateTemplates.configJson }).from(courseCertificateTemplates).where(and(eq(courseCertificateTemplates.courseId, data.courseId), eq(courseCertificateTemplates.isActive, true))).orderBy(desc(courseCertificateTemplates.version)).limit(1))[0];
    if (active?.templateUrl === templateUrl && active.configJson === configJson) return { saved: true, templateVersion: active.version };
    const latest = (await db.select({ version: courseCertificateTemplates.version }).from(courseCertificateTemplates).where(eq(courseCertificateTemplates.courseId, data.courseId)).orderBy(desc(courseCertificateTemplates.version)).limit(1))[0];
    const version = (latest?.version ?? 0) + 1;
    await db.update(courseCertificateTemplates).set({ isActive: false }).where(eq(courseCertificateTemplates.courseId, data.courseId));
    await db.insert(courseCertificateTemplates).values({ courseId: data.courseId, version, title: String(data.policy.title ?? "شهادة إتمام"), templateUrl, configJson, createdBy: data.userId, isActive: true });
    return { saved: true, templateVersion: version };
  }
  return { saved: true, templateVersion: null };
}
export async function issueAutomaticCertificate(data: { userId: number; courseId: number; approvedBy: number | null; baseUrl: string }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const status = await getStudentCertificateStatus(data.userId, data.courseId);
  if (status.status === "not_enrolled" || status.status === "in_progress") throw new Error(status.reasons.join(" ") || "الطالب لم يستوف شروط الشهادة.");
  if (status.status === "issued") throw new Error("توجد شهادة مسجلة لهذا الطالب في هذه الدورة بالفعل.");
  const template = (await db.select().from(courseCertificateTemplates).where(and(eq(courseCertificateTemplates.courseId, data.courseId), eq(courseCertificateTemplates.isActive, true))).orderBy(desc(courseCertificateTemplates.version)).limit(1))[0];
  if (!template) throw new Error("لا يوجد قالب شهادة معتمد لهذه الدورة.");
  if (!template.templateUrl.startsWith("/manus-storage/") || template.templateUrl.includes("..")) throw new Error("رابط قالب الشهادة غير صالح أو ليس من مساحة تخزين المنصة.");
  const profile = (await db.select({ certificateName: studentProfiles.certificateName, name: users.name }).from(users).leftJoin(studentProfiles, eq(studentProfiles.userId, users.id)).where(eq(users.id, data.userId)).limit(1))[0];
  if (!profile) throw new Error("الطالب غير موجود.");
  const course = (await db.select({ title: courses.title }).from(courses).where(eq(courses.id, data.courseId)).limit(1))[0];
  if (!course) throw new Error("الدورة غير موجودة.");
  const displayName = profile.certificateName?.trim() || profile.name?.trim() || "طالب مِداد";
  const serialNumber = `MD-${new Date().getFullYear()}-${randomBytes(5).toString("hex").toUpperCase()}`;
  const verificationToken = randomBytes(24).toString("hex");
  const verificationUrl = new URL(`/verify-certificate/${verificationToken}`, data.baseUrl).toString();
  const templateKey = template.templateUrl.slice("/manus-storage/".length);
  const signedTemplateUrl = await storageGetSignedUrl(templateKey);
  const templateResponse = await fetch(signedTemplateUrl);
  if (!templateResponse.ok) throw new Error("تعذر تنزيل قالب الشهادة من مساحة التخزين.");
  const templateBytes = new Uint8Array(await templateResponse.arrayBuffer());
  let config: Record<string, unknown> = {};
  try { config = JSON.parse(template.configJson); } catch { config = {}; }
  const pdfBytes = await renderCertificatePdf({
    template: templateBytes,
    studentName: displayName,
    courseTitle: course.title,
    serialNumber,
    verificationUrl,
    config: {
      nameX: Number(config.nameX ?? 50),
      nameY: Number(config.nameY ?? 52),
      fontSize: Number(config.fontSize ?? 24),
      fontColor: typeof config.fontColor === "string" ? config.fontColor : "#123D2C",
      alignment: config.alignment === "left" || config.alignment === "right" ? config.alignment : "center",
    },
  });
  const savedPdf = await storagePut(`certificates/${data.courseId}/${data.userId}-${serialNumber}.pdf`, Buffer.from(pdfBytes), "application/pdf");
  return db.transaction(async tx => {
    const issuance = await tx.insert(certificateIssuances).values({ userId: data.userId, courseId: data.courseId, templateId: template.id, approvedBy: data.approvedBy, serialNumber, verificationToken, pdfUrl: savedPdf.url, status: "pending" }).$returningId();
    const issuanceId = Number(issuance[0]?.id);
    if (!issuanceId) throw new Error("تعذر إنشاء سجل الشهادة.");
    await tx.update(certificateIssuances).set({ status: "issued", issuedAt: new Date(), updatedAt: new Date() }).where(eq(certificateIssuances.id, issuanceId));
    return { id: issuanceId, serialNumber, verificationToken, pdfUrl: savedPdf.url, issuedAt: new Date() };
  });
}
export async function getPublicCertificateVerification(token: string) {
  const db = await getDb(); if (!db) return null;
  const row = (await db.select({ serialNumber: certificateIssuances.serialNumber, status: certificateIssuances.status, issuedAt: certificateIssuances.issuedAt, pdfUrl: certificateIssuances.pdfUrl, courseTitle: courses.title, displayName: studentProfiles.certificateName, certificateTitle: courseCertificateTemplates.title, userName: users.name }).from(certificateIssuances).innerJoin(courses, eq(courses.id, certificateIssuances.courseId)).innerJoin(courseCertificateTemplates, eq(courseCertificateTemplates.id, certificateIssuances.templateId)).innerJoin(users, eq(users.id, certificateIssuances.userId)).leftJoin(studentProfiles, eq(studentProfiles.userId, certificateIssuances.userId)).where(eq(certificateIssuances.verificationToken, token)).limit(1))[0];
  if (!row) return null;
  return { ...row, displayName: row.displayName?.trim() || row.userName?.trim() || null, pdfUrl: row.status === "issued" ? row.pdfUrl : null };
}
export async function issueEligibleCertificatesForCourse(courseId: number, baseUrl: string) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const enrolled = await db.select({ userId: enrollments.userId }).from(enrollments).where(eq(enrollments.courseId, courseId));
  const results: Array<{ userId: number; serialNumber: string }> = [];
  for (const row of enrolled) {
    const status = await getStudentCertificateStatus(row.userId, courseId);
    if (status.status !== "eligible") continue;
    try {
      const issued = await issueAutomaticCertificate({ userId: row.userId, courseId, approvedBy: null, baseUrl });
      results.push({ userId: row.userId, serialNumber: issued.serialNumber });
    } catch (error) {
      console.error("[Certificates] Bulk automatic issuance skipped:", { userId: row.userId, courseId, error });
    }
  }
  return { issued: results.length, results };
}

export async function listCourseCertificateTemplates(courseId: number) {
  const db = await getDb(); if (!db) return [];
  return db.select().from(courseCertificateTemplates).where(eq(courseCertificateTemplates.courseId, courseId)).orderBy(desc(courseCertificateTemplates.version));
}
export async function updateSiteSetting(key: string, value: string) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(siteSettings).values({ settingKey: key, settingValue: value }).onDuplicateKeyUpdate({ set: { settingValue: value, updatedAt: new Date() } }); }
export async function getFaqItems() { const db = await getDb(); if (!db) return []; const row = (await db.select({ value: siteSettings.settingValue }).from(siteSettings).where(eq(siteSettings.settingKey, "faq_items")).limit(1))[0]; if (!row?.value) return []; try { const parsed = JSON.parse(row.value); return Array.isArray(parsed) ? parsed.filter(item => item && typeof item.question === "string" && typeof item.answer === "string") : []; } catch { return []; } }
export async function updateFaqItems(items: Array<{ question: string; answer: string }>) { return updateSiteSetting("faq_items", JSON.stringify(items)); }
export async function updateStaticPage(id: number, data: { title: string; content: string; metaTitle?: string | null; metaDescription?: string | null }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(staticPages).set({ title: data.title, content: data.content, metaTitle: data.metaTitle ?? data.title, metaDescription: data.metaDescription ?? data.content, updatedAt: new Date() }).where(eq(staticPages.id, id)); }
export async function updateSection(id: number, data: { title: string; subtitle?: string; ctaLabel?: string; ctaUrl?: string; visible: boolean; sortOrder: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(homepageSections).set({ title: data.title, subtitle: data.subtitle ?? null, ctaLabel: data.ctaLabel ?? null, ctaUrl: data.ctaUrl ?? null, visible: data.visible, sortOrder: data.sortOrder }).where(eq(homepageSections.id, id)); }
export async function createSection(data: { sectionKey: string; title: string; subtitle?: string; ctaLabel?: string; ctaUrl?: string; image?: string; visible: boolean; sortOrder: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(homepageSections).values({ sectionKey: data.sectionKey, title: data.title, subtitle: data.subtitle ?? null, ctaLabel: data.ctaLabel ?? null, ctaUrl: data.ctaUrl ?? null, image: data.image ?? null, visible: data.visible, sortOrder: data.sortOrder }); }
export async function deleteSection(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); await db.delete(sectionButtons).where(eq(sectionButtons.sectionId, id)); return db.delete(homepageSections).where(eq(homepageSections.id, id)); }
export async function updateMenuItem(id: number, data: { label: string; href: string; visible: boolean; sortOrder: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(menuItems).set(data).where(eq(menuItems.id, id)); }
export async function createMenuItem(data: { label: string; href: string; visible: boolean; sortOrder: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(menuItems).values(data); }
export async function deleteMenuItem(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(menuItems).where(eq(menuItems.id, id)); }
export async function listSectionButtons(sectionId: number) { const db = await getDb(); if (!db) return []; return db.select().from(sectionButtons).where(eq(sectionButtons.sectionId, sectionId)).orderBy(asc(sectionButtons.sortOrder)); }
export async function createSectionButton(data: { sectionId: number; label: string; href: string; sortOrder: number; visible: boolean }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(sectionButtons).values(data); }
export async function updateSectionButton(id: number, data: { label: string; href: string; sortOrder: number; visible: boolean }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(sectionButtons).set(data).where(eq(sectionButtons.id, id)); }
export async function deleteSectionButton(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(sectionButtons).where(eq(sectionButtons.id, id)); }
export async function updateUserRole(id: number, role: "editor" | "admin" | "user") { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const target = (await db.select({ openId: users.openId, email: users.email }).from(users).where(eq(users.id, id)).limit(1))[0]; const owner = target && (target.openId === ENV.ownerOpenId || target.email?.toLowerCase() === ENV.ownerEmail.toLowerCase()); if (owner && role !== "admin") throw new Error("لا يمكن خفض صلاحية مالك الموقع."); return db.update(users).set({ role }).where(eq(users.id, id)); }
export async function deleteUser(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const target = (await db.select({ openId: users.openId, email: users.email, role: users.role }).from(users).where(eq(users.id, id)).limit(1))[0]; if (!target) throw new Error("المستخدم غير موجود."); const owner = target.openId === ENV.ownerOpenId || target.email?.toLowerCase() === ENV.ownerEmail.toLowerCase(); if (owner || target.role === "admin") throw new Error("لا يمكن حذف مالك أو مشرف الموقع."); await db.delete(studentMessages).where(eq(studentMessages.userId, id)); await db.delete(contactMessages).where(eq(contactMessages.userId, id)); await db.delete(assignmentSubmissions).where(eq(assignmentSubmissions.userId, id)); await db.delete(examAttempts).where(eq(examAttempts.userId, id)); await db.delete(courseStageProgress).where(eq(courseStageProgress.userId, id)); await db.delete(lessonProgress).where(eq(lessonProgress.userId, id)); await db.delete(certificates).where(eq(certificates.userId, id)); await db.delete(enrollments).where(eq(enrollments.userId, id)); await db.delete(studentProfiles).where(eq(studentProfiles.userId, id)); return db.delete(users).where(eq(users.id, id)); }

export async function listAdminStudents() {
  const db = await getDb(); if (!db) return [];
  const rows = await db.select({ id: users.id, openId: users.openId, loginCode: users.loginCode, name: users.name, email: users.email, phone: users.phone, role: users.role, certificateName: studentProfiles.certificateName, age: studentProfiles.age, gender: studentProfiles.gender, nationality: studentProfiles.nationality, country: studentProfiles.country, notes: studentProfiles.notes, createdAt: users.createdAt }).from(users).leftJoin(studentProfiles, eq(studentProfiles.userId, users.id)).orderBy(desc(users.createdAt));
  return rows.map(({ openId, ...row }) => { const email = row.email || (openId.startsWith("email:") ? openId.slice(6) : null); return { ...row, name: row.name || row.certificateName || (row.phone ? `طالب ${row.phone}` : email ? `طالب ${email}` : `طالب رقم ${row.id}`), email }; });
}
export async function listStudentEnrollments(userId: number) { const db = await getDb(); if (!db) return []; const rows = await db.select({ courseId: courses.id, courseTitle: courses.title, status: enrollments.status, blockReason: enrollments.blockReason, enrolledAt: enrollments.enrolledAt, blockedAt: enrollments.blockedAt, overrideAt: enrollments.overrideAt }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(enrollments.userId, userId)).orderBy(desc(enrollments.enrolledAt)); return Promise.all(rows.map(async row => { const lessons = await db.select({ id: courseLessons.id }).from(courseLessons).where(eq(courseLessons.courseId, row.courseId)); const completedRows = lessons.length ? await db.select({ completed: lessonProgress.completed }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), sql`${lessonProgress.lessonId} in (${sql.join(lessons.map(lesson => sql`${lesson.id}`), sql`, `)})`)) : []; const exams = await db.select({ title: courseExams.title, passingScore: courseExams.passingScore, score: examAttempts.score, total: examAttempts.total, percentage: examAttempts.percentage, passed: examAttempts.passed }).from(courseExams).leftJoin(examAttempts, and(eq(examAttempts.examId, courseExams.id), eq(examAttempts.userId, userId))).where(eq(courseExams.courseId, row.courseId)); return { ...row, completedLessons: completedRows.filter(item => item.completed).length, totalLessons: lessons.length, progress: lessons.length ? Math.round(completedRows.filter(item => item.completed).length / lessons.length * 100) : 0, exams }; })); }
export async function listCourseAnalytics(courseId?: number) {
  const db = await getDb(); if (!db) return [];
  const courseRows = await db.select({ id: courses.id, title: courses.title }).from(courses).where(courseId ? eq(courses.id, courseId) : undefined).orderBy(asc(courses.title));
  const results = [];
  for (const course of courseRows) {
    const lessons = await db.select({ id: courseLessons.id }).from(courseLessons).where(eq(courseLessons.courseId, course.id));
    const enrolled = await db.select({ userId: enrollments.userId, status: enrollments.status, openId: users.openId, name: users.name, email: users.email, phone: users.phone, age: studentProfiles.age, gender: studentProfiles.gender, nationality: studentProfiles.nationality, country: studentProfiles.country }).from(enrollments).innerJoin(users, eq(users.id, enrollments.userId)).leftJoin(studentProfiles, eq(studentProfiles.userId, enrollments.userId)).where(eq(enrollments.courseId, course.id));
    const students = await Promise.all(enrolled.map(async student => { const progress = lessons.length ? await db.select({ completed: lessonProgress.completed }).from(lessonProgress).where(and(eq(lessonProgress.userId, student.userId), sql`${lessonProgress.lessonId} in (${sql.join(lessons.map(lesson => sql`${lesson.id}`), sql`, `)})`)) : []; const completed = progress.filter(item => item.completed).length; const email = student.email || (student.openId.startsWith("email:") ? student.openId.slice(6) : null); return { ...student, name: student.name || (student.phone ? `طالب ${student.phone}` : email ? `طالب ${email}` : `طالب رقم ${student.userId}`), email: email || "البريد غير مسجل", phone: student.phone || "الهاتف غير مسجل", completedLessons: completed, totalLessons: lessons.length, progress: lessons.length ? Math.round(completed / lessons.length * 100) : 0 }; }));
    results.push({ ...course, totalLessons: lessons.length, enrolledCount: enrolled.length, activeCount: enrolled.filter(student => student.status === "active").length, blockedCount: enrolled.filter(student => student.status === "blocked").length, students });
  }
  return results;
}
export async function getStudentProfile(userId: number) {
  const db = await getDb(); if (!db) return null;
  const row = (await db.select({ id: users.id, openId: users.openId, name: users.name, email: users.email, phone: users.phone, role: users.role, certificateName: studentProfiles.certificateName, age: studentProfiles.age, gender: studentProfiles.gender, nationality: studentProfiles.nationality, country: studentProfiles.country, notes: studentProfiles.notes }).from(users).leftJoin(studentProfiles, eq(studentProfiles.userId, users.id)).where(eq(users.id, userId)).limit(1))[0];
  if (!row) return null;
  const { openId, ...profile } = row; const email = profile.email || (openId.startsWith("email:") ? openId.slice(6) : null);
  return { ...profile, email, name: profile.name || profile.certificateName || (profile.phone ? `طالب ${profile.phone}` : email ? `طالب ${email}` : `طالب رقم ${profile.id}`) };
}
export async function createManualStudent(data: { email: string; name: string; loginCode?: string; password?: string; certificateName?: string; age?: number; gender?: "male" | "female"; nationality?: string; country?: string }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const email = data.email.trim().toLowerCase();
  const loginCode = data.loginCode?.trim().toLowerCase() || null;
  if (loginCode) { const codeOwner = (await db.select({ id: users.id }).from(users).where(eq(users.loginCode, loginCode)).limit(1))[0]; if (codeOwner) throw new Error("كود الدخول مستخدم لطالب آخر."); }
  const existing = (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0];
  let userId = existing?.id;
  const credentials = { ...(loginCode ? { loginCode } : {}), ...(data.password?.trim() ? { passwordHash: hashPassword(data.password.trim()) } : {}), ...(loginCode || data.password?.trim() ? { loginMethod: "email" } : {}) };
  if (!userId) { const result = await db.insert(users).values({ openId: `manual:${email}`, email, name: data.name.trim(), loginMethod: data.password?.trim() ? "email" : "manual", role: "user", ...credentials }); userId = Number(result[0]?.insertId ?? 0); } else if (Object.keys(credentials).length) await db.update(users).set(credentials).where(eq(users.id, userId));
  await db.insert(studentProfiles).values({ userId, certificateName: data.certificateName ?? data.name, age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null }).onDuplicateKeyUpdate({ set: { certificateName: data.certificateName ?? data.name, age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null, updatedAt: new Date() } });
  return { userId };
}
export async function updateStudentProfile(userId: number, data: { name?: string; certificateName?: string | null; age?: number | null; gender?: "male" | "female" | null; nationality?: string | null; country?: string | null; notes?: string | null }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  if (data.name !== undefined) await db.update(users).set({ name: data.name }).where(eq(users.id, userId));
  return db.insert(studentProfiles).values({ userId, certificateName: data.certificateName ?? null, age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null, notes: data.notes ?? null }).onDuplicateKeyUpdate({ set: { certificateName: data.certificateName ?? null, age: data.age ?? null, gender: data.gender ?? null, nationality: data.nationality ?? null, country: data.country ?? null, notes: data.notes ?? null, updatedAt: new Date() } });
}
export async function listCourseAssignments(courseId: number, userId?: number) {
  const db = await getDb(); if (!db) return [];
  if (!userId) return db.select({ id: courseAssignments.id, courseId: courseAssignments.courseId, lessonId: courseAssignments.lessonId, title: courseAssignments.title, description: courseAssignments.description, dueAt: courseAssignments.dueAt, sortOrder: courseAssignments.sortOrder, submissionId: sql<number | null>`null`, answer: sql<string | null>`null`, submissionStatus: sql<"submitted" | "reviewed" | "needs_revision" | null>`null` }).from(courseAssignments).where(eq(courseAssignments.courseId, courseId)).orderBy(asc(courseAssignments.sortOrder));
  const rows = await db.select({ id: courseAssignments.id, courseId: courseAssignments.courseId, lessonId: courseAssignments.lessonId, title: courseAssignments.title, description: courseAssignments.description, dueAt: courseAssignments.dueAt, sortOrder: courseAssignments.sortOrder, submissionId: assignmentSubmissions.id, answer: assignmentSubmissions.answer, submissionStatus: assignmentSubmissions.status }).from(courseAssignments).leftJoin(assignmentSubmissions, userId ? and(eq(assignmentSubmissions.assignmentId, courseAssignments.id), eq(assignmentSubmissions.userId, userId)) : eq(assignmentSubmissions.assignmentId, courseAssignments.id)).where(eq(courseAssignments.courseId, courseId)).orderBy(asc(courseAssignments.sortOrder));
  return rows;
}
export async function createCourseAssignment(data: { courseId: number; lessonId?: number | null; title: string; description?: string; dueAt?: Date | null; sortOrder?: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(courseAssignments).values({ courseId: data.courseId, lessonId: data.lessonId ?? null, title: data.title, description: data.description ?? null, dueAt: data.dueAt ?? null, sortOrder: data.sortOrder ?? 0 }); }
export async function deleteCourseAssignment(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(courseAssignments).where(eq(courseAssignments.id, id)); }
export async function submitAssignment(userId: number, assignmentId: number, answer: string) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const existing = (await db.select({ id: assignmentSubmissions.id }).from(assignmentSubmissions).where(and(eq(assignmentSubmissions.assignmentId, assignmentId), eq(assignmentSubmissions.userId, userId))).limit(1))[0]; if (existing) return db.update(assignmentSubmissions).set({ answer, status: "submitted", submittedAt: new Date(), reviewedAt: null }).where(eq(assignmentSubmissions.id, existing.id)); return db.insert(assignmentSubmissions).values({ assignmentId, userId, answer, status: "submitted" }); }
export async function listCertificates(userId: number, courseId?: number) { const db = await getDb(); if (!db) return []; const conditions = [eq(certificates.userId, userId)]; if (courseId) conditions.push(eq(certificates.courseId, courseId)); return db.select().from(certificates).where(and(...conditions)).orderBy(desc(certificates.issuedAt)); }
export async function getStudentCertificates(userId: number) {
  const db = await getDb(); if (!db) return [];
  const manual = await db.select({ id: certificates.id, courseId: certificates.courseId, courseTitle: courses.title, title: certificates.title, displayName: certificates.displayName, fileUrl: certificates.fileUrl, issuedAt: certificates.issuedAt, serialNumber: sql<string | null>`null`, verificationToken: sql<string | null>`null`, certificateType: sql<string>`'manual'` }).from(certificates).innerJoin(courses, eq(courses.id, certificates.courseId)).where(eq(certificates.userId, userId));
  const automatic = await db.select({ id: certificateIssuances.id, courseId: certificateIssuances.courseId, courseTitle: courses.title, title: courseCertificateTemplates.title, displayName: studentProfiles.certificateName, fileUrl: certificateIssuances.pdfUrl, issuedAt: certificateIssuances.issuedAt, serialNumber: certificateIssuances.serialNumber, verificationToken: certificateIssuances.verificationToken, certificateType: sql<string>`'automatic'` }).from(certificateIssuances).innerJoin(courses, eq(courses.id, certificateIssuances.courseId)).innerJoin(courseCertificateTemplates, eq(courseCertificateTemplates.id, certificateIssuances.templateId)).leftJoin(studentProfiles, eq(studentProfiles.userId, certificateIssuances.userId)).where(and(eq(certificateIssuances.userId, userId), eq(certificateIssuances.status, "issued")));
  return [...manual, ...automatic].sort((a, b) => new Date(b.issuedAt ?? 0).getTime() - new Date(a.issuedAt ?? 0).getTime());
}
export async function getStudentCertificateStatuses(userId: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const rows = await db.select({ courseId: enrollments.courseId }).from(enrollments).where(eq(enrollments.userId, userId)).orderBy(desc(enrollments.enrolledAt)); return Promise.all(rows.map(row => getStudentCertificateStatus(userId, row.courseId))); }
export async function getStudentCertificateStatus(userId: number, courseId: number) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const course = (await db.select({ id: courses.id, title: courses.title }).from(courses).where(eq(courses.id, courseId)).limit(1))[0];
  if (!course) throw new Error("الدورة غير موجودة.");
  const enrollment = (await db.select({ status: enrollments.status }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId))).limit(1))[0];
  if (!enrollment) return { courseId, courseTitle: course.title, status: "not_enrolled" as const, reasons: ["لم تسجل في هذه الدورة."], progress: 0, completedLessons: 0, totalLessons: 0, passedExams: 0, totalExams: 0, certificate: null };
  const key = `certificate_policy_${courseId}`;
  const setting = (await db.select({ value: siteSettings.settingValue }).from(siteSettings).where(eq(siteSettings.settingKey, key)).limit(1))[0];
  let policy: { enabled?: boolean; requireLessons?: boolean; requireExams?: boolean; requireManualApproval?: boolean; title?: string } = {};
  try { if (setting?.value) policy = JSON.parse(setting.value); } catch { policy = {}; }
  const lessons = await db.select({ id: courseLessons.id, isRequired: courseLessons.isRequired, progressWeight: courseLessons.progressWeight }).from(courseLessons).where(eq(courseLessons.courseId, courseId));
  const lessonIds = lessons.map(item => item.id);
  const progressRows = lessonIds.length ? await db.select({ lessonId: lessonProgress.lessonId, completed: lessonProgress.completed }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), inArray(lessonProgress.lessonId, lessonIds))) : [];
  const completedIds = new Set(progressRows.filter(item => item.completed).map(item => item.lessonId));
  const completedLessons = completedIds.size;
  const requiredLessons = lessons.filter(item => item.isRequired);
  const requiredCompletedLessons = requiredLessons.filter(item => completedIds.has(item.id)).length;
  const totalWeight = lessons.reduce((sum, item) => sum + Math.max(1, item.progressWeight || 1), 0);
  const completedWeight = lessons.filter(item => completedIds.has(item.id)).reduce((sum, item) => sum + Math.max(1, item.progressWeight || 1), 0);
  const progressPercent = totalWeight ? Math.round(completedWeight / totalWeight * 100) : 100;
  const exams = await db.select({ id: courseExams.id, passingScore: courseExams.passingScore, isRequired: courseExams.isRequired }).from(courseExams).where(eq(courseExams.courseId, courseId));
  const requiredExams = exams.filter(exam => exam.isRequired);
  const attempts = requiredExams.length ? await db.select({ examId: examAttempts.examId, passed: examAttempts.passed, published: examAttempts.published }).from(examAttempts).where(and(eq(examAttempts.userId, userId), inArray(examAttempts.examId, requiredExams.map(item => item.id)))) : [];
  const passedExams = requiredExams.filter(exam => attempts.some(attempt => attempt.examId === exam.id && attempt.passed && attempt.published)).length;
  const reasons: string[] = [];
  if (enrollment.status === "blocked" || enrollment.status === "paused") reasons.push("حالة تسجيلك لا تسمح باستحقاق الشهادة حاليًّا.");
  if (policy.enabled === false) reasons.push("إصدار الشهادة غير مفعّل لهذه الدورة.");
  if (policy.requireLessons !== false && requiredCompletedLessons < requiredLessons.length) reasons.push(`أكمل الدروس الإلزامية: ${requiredCompletedLessons} من ${requiredLessons.length}.`);
  if (policy.requireExams === true && passedExams < requiredExams.length) reasons.push(`اجتز الاختبارات الإلزامية: ${passedExams} من ${requiredExams.length}.`);
  const existing = (await db.select({ id: certificateIssuances.id, title: courseCertificateTemplates.title, fileUrl: certificateIssuances.pdfUrl, issuedAt: certificateIssuances.issuedAt, serialNumber: certificateIssuances.serialNumber, verificationToken: certificateIssuances.verificationToken }).from(certificateIssuances).innerJoin(courseCertificateTemplates, eq(courseCertificateTemplates.id, certificateIssuances.templateId)).where(and(eq(certificateIssuances.userId, userId), eq(certificateIssuances.courseId, courseId), eq(certificateIssuances.status, "issued"))).orderBy(desc(certificateIssuances.issuedAt)).limit(1))[0] ?? null;
  if (existing) return { courseId, courseTitle: course.title, status: "issued" as const, reasons: [], progress: progressPercent, completedLessons, totalLessons: lessons.length, requiredCompletedLessons, requiredTotalLessons: requiredLessons.length, passedExams, totalExams: requiredExams.length, certificate: existing };
  const eligible = reasons.length === 0;
  return { courseId, courseTitle: course.title, status: !eligible ? "in_progress" as const : policy.requireManualApproval ? "awaiting_manual" as const : "eligible" as const, reasons: policy.requireManualApproval && eligible ? ["اكتملت الشروط، وتنتظر الشهادة اعتماد الإدارة."] : reasons, progress: progressPercent, completedLessons, totalLessons: lessons.length, requiredCompletedLessons, requiredTotalLessons: requiredLessons.length, passedExams, totalExams: exams.length, certificate: null };
}
export async function issueCertificate(data: { courseId: number; userId: number; title: string; displayName?: string; fileUrl?: string }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const profile = (await db.select({ certificateName: studentProfiles.certificateName, name: users.name }).from(users).leftJoin(studentProfiles, eq(studentProfiles.userId, users.id)).where(eq(users.id, data.userId)).limit(1))[0]; return db.insert(certificates).values({ courseId: data.courseId, userId: data.userId, title: data.title, displayName: data.displayName ?? profile?.certificateName ?? profile?.name ?? null, fileUrl: data.fileUrl ?? null }); }
export async function listSocialLinks(includeHidden = false) { const db = await getDb(); if (!db) return []; return db.select().from(socialLinks).where(includeHidden ? undefined : eq(socialLinks.visible, true)).orderBy(asc(socialLinks.sortOrder)); }
export async function createSocialLink(data: { label: string; url: string; icon?: string; sortOrder?: number; visible?: boolean }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(socialLinks).values({ label: data.label, url: data.url, icon: data.icon ?? null, sortOrder: data.sortOrder ?? 0, visible: data.visible ?? true }); }
export async function updateSocialLink(id: number, data: { label: string; url: string; icon?: string; sortOrder?: number; visible?: boolean }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(socialLinks).set({ label: data.label, url: data.url, icon: data.icon ?? null, sortOrder: data.sortOrder ?? 0, visible: data.visible ?? true }).where(eq(socialLinks.id, id)); }
export async function deleteSocialLink(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(socialLinks).where(eq(socialLinks.id, id)); }
export async function createContactMessage(data: { userId?: number; name: string; email: string; subject?: string; message: string }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(contactMessages).values({ userId: data.userId ?? null, name: data.name.trim(), email: data.email.trim().toLowerCase(), subject: data.subject?.trim() || null, message: data.message.trim(), status: "new" }); }
export async function listStudentMessages(userId: number) { const db = await getDb(); if (!db) return []; const rows = await db.select().from(contactMessages).where(and(eq(contactMessages.userId, userId), eq(contactMessages.deletedForStudent, false))).orderBy(desc(contactMessages.createdAt)); return rows.map(row => ({ ...row, reply: row.replyHiddenForStudent ? null : row.reply, hasUnreadReply: Boolean(row.reply && !row.studentRead && !row.replyHiddenForStudent) })); }
export async function replyToContactMessage(id: number, reply: string) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ reply: reply.trim(), replyHiddenForStudent: false, repliedAt: new Date(), status: "read" }).where(eq(contactMessages.id, id)); }
export async function hideStudentReply(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ replyHiddenForStudent: true }).where(and(eq(contactMessages.id, id), eq(contactMessages.userId, userId))); }
export async function deleteStudentContactMessage(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ deletedForStudent: true }).where(and(eq(contactMessages.id, id), eq(contactMessages.userId, userId))); }
export async function markStudentContactRead(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ studentRead: true }).where(and(eq(contactMessages.id, id), eq(contactMessages.userId, userId))); }
export async function listContactMessages() { const db = await getDb(); if (!db) return []; return db.select().from(contactMessages).where(eq(contactMessages.deletedForAdmin, false)).orderBy(desc(contactMessages.createdAt)); }
export async function updateContactMessageStatus(id: number, status: "new" | "read" | "archived") { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ status, readAt: status === "read" ? new Date() : null }).where(eq(contactMessages.id, id)); }
export async function deleteContactMessage(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(contactMessages).set({ deletedForAdmin: true }).where(eq(contactMessages.id, id)); }
export async function sendStudentMessage(data: { userId: number; courseId?: number | null; lessonId?: number | null; title: string; message: string }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const target = (await db.select({ id: users.id }).from(users).where(eq(users.id, data.userId)).limit(1))[0]; if (!target) throw new Error("الطالب غير موجود."); return db.insert(studentMessages).values({ userId: data.userId, courseId: data.courseId ?? null, lessonId: data.lessonId ?? null, title: data.title.trim(), message: data.message.trim(), isRead: false, deletedForAdmin: false, deletedForStudent: false }); }
export async function listStudentDirectMessages(userId: number, courseId?: number) { const db = await getDb(); if (!db) return []; const conditions = [eq(studentMessages.userId, userId)]; if (courseId) conditions.push(eq(studentMessages.courseId, courseId)); conditions.push(eq(studentMessages.deletedForStudent, false)); return db.select({ id: studentMessages.id, userId: studentMessages.userId, title: studentMessages.title, message: studentMessages.message, courseId: studentMessages.courseId, lessonId: studentMessages.lessonId, isRead: studentMessages.isRead, createdAt: studentMessages.createdAt, courseTitle: courses.title }).from(studentMessages).leftJoin(courses, eq(studentMessages.courseId, courses.id)).where(and(...conditions)).orderBy(desc(studentMessages.createdAt)); }
export async function markStudentMessageRead(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(studentMessages).set({ isRead: true }).where(and(eq(studentMessages.id, id), eq(studentMessages.userId, userId))); }
export async function deleteStudentDirectMessage(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(studentMessages).set({ deletedForStudent: true }).where(and(eq(studentMessages.id, id), eq(studentMessages.userId, userId))); }
export async function listAdminStudentMessages() { const db = await getDb(); if (!db) return []; return db.select({ id: studentMessages.id, userId: studentMessages.userId, title: studentMessages.title, message: studentMessages.message, courseId: studentMessages.courseId, lessonId: studentMessages.lessonId, isRead: studentMessages.isRead, createdAt: studentMessages.createdAt, studentName: users.name, email: users.email, courseTitle: courses.title }).from(studentMessages).leftJoin(users, eq(studentMessages.userId, users.id)).leftJoin(courses, eq(studentMessages.courseId, courses.id)).where(eq(studentMessages.deletedForAdmin, false)).orderBy(desc(studentMessages.createdAt)); }
export async function deleteAdminStudentMessage(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(studentMessages).set({ deletedForAdmin: true }).where(eq(studentMessages.id, id)); }
export async function updateStudentCredentials(userId: number, email?: string, password?: string, loginCode?: string) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const current = (await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1))[0]; if (!current) throw new Error("الطالب غير موجود."); if (loginCode?.trim() && !password?.trim() && !current.passwordHash) throw new Error("أدخل كلمة المرور نفسها ليعمل كود الدخول."); const patch: any = {}; if (email?.trim()) { const normalized=email.trim().toLowerCase(); const existing=(await db.select({ id: users.id }).from(users).where(and(eq(users.email, normalized), ne(users.id,userId))).limit(1))[0]; if (existing) throw new Error("هذا البريد مستخدم بالفعل."); patch.email=normalized; patch.openId=`email:${normalized}`; } if (loginCode?.trim()) { const normalizedCode = loginCode.trim().toLowerCase(); const existingCode = (await db.select({ id: users.id }).from(users).where(and(eq(users.loginCode, normalizedCode), ne(users.id, userId))).limit(1))[0]; if (existingCode) throw new Error("كود الدخول مستخدم لطالب آخر."); patch.loginCode = normalizedCode; } if (password?.trim()) patch.passwordHash=hashPassword(password.trim()); if (!Object.keys(patch).length) throw new Error("أدخل البريد أو كلمة المرور الجديدة."); patch.loginMethod="email"; await db.update(users).set(patch).where(eq(users.id,userId)); return (await db.select().from(users).where(eq(users.id,userId)).limit(1))[0]; }
export async function listCourseFields(courseId: number) { const db = await getDb(); if (!db) return []; return db.select().from(courseFields).where(and(eq(courseFields.courseId, courseId), eq(courseFields.visible, true))).orderBy(asc(courseFields.sortOrder)); }
export async function createCourseField(data: { courseId: number; label: string; value: string; sortOrder?: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(courseFields).values({ courseId: data.courseId, label: data.label, value: data.value, sortOrder: data.sortOrder ?? 0, visible: true }); }
export async function deleteCourseField(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(courseFields).where(eq(courseFields.id, id)); }

async function ensureLearningSeed() {
  const db = await getDb();
  if (!db) return;
  const existing = await db.select({ id: courseLessons.id }).from(courseLessons).limit(1);
  if (existing.length) return;
  const courseRows = await db.select({ id: courses.id, slug: courses.slug }).from(courses).orderBy(asc(courses.sortOrder));
  const lectureRows = await db.select({ id: lectures.id, title: lectures.title, duration: lectures.duration }).from(lectures).orderBy(asc(lectures.sortOrder));
  if (!courseRows.length) return;
  const lessonSeed = courseRows.flatMap((course, index) => {
    const first = lectureRows[index] ?? lectureRows[0];
    const second = lectureRows[index + 1] ?? lectureRows[1] ?? lectureRows[0];
    return [
      { courseId: course.id, lectureId: first?.id ?? null, title: first?.title ?? `الدرس الأول في ${course.slug}`, description: "درس تمهيدي يساعدك على بناء أساس واضح قبل الانتقال إلى التطبيق.", audioUrl: first?.id === lectureRows[0]?.id ? "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3" : null, duration: first?.duration ?? "32:00", lessonDate: new Date(Date.now() + (index * 2 + 1) * 86400000), sortOrder: 1, isPreview: true },
      { courseId: course.id, lectureId: second?.id ?? null, title: second?.title ?? `الدرس الثاني في ${course.slug}`, description: "درس عملي مع نقاط مختصرة تساعدك على المراجعة والمتابعة.", audioUrl: null, duration: second?.duration ?? "28:00", lessonDate: new Date(Date.now() + (index * 2 + 2) * 86400000), sortOrder: 2, isPreview: false },
    ];
  });
  await db.insert(courseLessons).values(lessonSeed);
  await db.insert(courseSchedules).values(courseRows.map((course, index) => ({ courseId: course.id, title: index === 0 ? "اللقاء الأسبوعي" : "جلسة المراجعة والتطبيق", description: "موعد مقترح يمكن تعديله من لوحة إدارة الدورة.", startsAt: new Date(Date.now() + (index + 1) * 86400000), endsAt: new Date(Date.now() + (index + 1) * 86400000 + 90 * 60000), location: "قاعة مداد الافتراضية", sortOrder: 1 })));
}

export async function getCourseBuilder(courseId: number) {
  await ensureSeedData(); await ensureLearningSeed();
  const db = await getDb(); if (!db) return null;
  const course = (await db.select().from(courses).where(eq(courses.id, courseId)).limit(1))[0];
  if (!course) return null;
  const lessons = await db.select({ id: courseLessons.id, courseId: courseLessons.courseId, lectureId: courseLessons.lectureId, title: courseLessons.title, description: courseLessons.description, audioUrl: courseLessons.audioUrl, videoUrl: courseLessons.videoUrl, youtubeUrl: courseLessons.youtubeUrl, attachmentUrl: courseLessons.attachmentUrl, duration: courseLessons.duration, sortOrder: courseLessons.sortOrder, lessonDate: courseLessons.lessonDate, isClosed: courseLessons.isClosed, isPreview: courseLessons.isPreview, lectureTitle: lectures.title }).from(courseLessons).leftJoin(lectures, eq(courseLessons.lectureId, lectures.id)).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder));
  const schedules = await db.select().from(courseSchedules).where(eq(courseSchedules.courseId, courseId)).orderBy(asc(courseSchedules.sortOrder));
  const assignments = await listCourseAssignments(courseId);
  const fields = await db.select().from(courseFields).where(eq(courseFields.courseId, courseId)).orderBy(asc(courseFields.sortOrder));
  return { course, lessons, schedules, assignments, fields };
}

export async function createCourseLesson(data: { courseId: number; lectureId?: number | null; title: string; description?: string; audioUrl?: string; videoUrl?: string; youtubeUrl?: string; attachmentUrl?: string; duration?: string; lessonDate?: Date | null; isClosed?: boolean; sortOrder?: number; isPreview?: boolean; isRequired?: boolean; progressWeight?: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  return db.insert(courseLessons).values({ courseId: data.courseId, lectureId: data.lectureId ?? null, title: data.title, description: data.description ?? null, audioUrl: data.audioUrl ?? null, videoUrl: data.videoUrl ?? null, youtubeUrl: data.youtubeUrl ?? null, attachmentUrl: data.attachmentUrl ?? null, duration: data.duration ?? null, lessonDate: data.lessonDate ?? null, isClosed: data.isClosed ?? false, sortOrder: data.sortOrder ?? 0, isPreview: data.isPreview ?? false, isRequired: data.isRequired ?? true, progressWeight: data.progressWeight ?? 1 });
}
export async function updateCourseLesson(id: number, data: { lectureId?: number | null; title: string; description?: string; audioUrl?: string; videoUrl?: string; youtubeUrl?: string; attachmentUrl?: string; duration?: string; lessonDate?: Date | null; isClosed?: boolean; sortOrder?: number; isPreview?: boolean; isRequired?: boolean; progressWeight?: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  return db.update(courseLessons).set({ lectureId: data.lectureId ?? null, title: data.title, description: data.description ?? null, audioUrl: data.audioUrl ?? null, videoUrl: data.videoUrl ?? null, youtubeUrl: data.youtubeUrl ?? null, attachmentUrl: data.attachmentUrl ?? null, duration: data.duration ?? null, lessonDate: data.lessonDate ?? null, isClosed: data.isClosed ?? false, sortOrder: data.sortOrder ?? 0, isPreview: data.isPreview ?? false, isRequired: data.isRequired ?? true, progressWeight: data.progressWeight ?? 1, updatedAt: new Date() }).where(eq(courseLessons.id, id));
}
export async function deleteCourseLesson(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(courseLessons).where(eq(courseLessons.id, id)); }
export async function createCourseSchedule(data: { courseId: number; title: string; description?: string; startsAt?: Date | null; endsAt?: Date | null; location?: string; sortOrder?: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.insert(courseSchedules).values({ courseId: data.courseId, title: data.title, description: data.description ?? null, startsAt: data.startsAt ?? null, endsAt: data.endsAt ?? null, location: data.location ?? null, sortOrder: data.sortOrder ?? 0 }); }
export async function updateCourseSchedule(id: number, data: { title: string; description?: string; startsAt?: Date | null; endsAt?: Date | null; location?: string; sortOrder?: number }) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(courseSchedules).set({ title: data.title, description: data.description ?? null, startsAt: data.startsAt ?? null, endsAt: data.endsAt ?? null, location: data.location ?? null, sortOrder: data.sortOrder ?? 0 }).where(eq(courseSchedules.id, id)); }
export async function deleteCourseSchedule(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(courseSchedules).where(eq(courseSchedules.id, id)); }

export async function getStudentDashboard(userId: number) {
  await ensureSeedData(); await ensureLearningSeed(); const db = await getDb(); if (!db) return { enrollments: [] };
  const linkedRows = await db.select({ stageCourseId: courseStages.stageCourseId }).from(courseStages).where(sql`${courseStages.stageCourseId} is not null`);
  const childCourseIds = new Set(linkedRows.map(row => row.stageCourseId).filter((id): id is number => id !== null));
  const rows = (await db.select({ enrollmentId: enrollments.id, status: enrollments.status, statusLabel: courses.statusLabel, enrolledAt: enrollments.enrolledAt, courseId: courses.id, slug: courses.slug, title: courses.title, description: courses.description, image: courses.image, totalLessons: sql<number>`(select count(*) from course_lessons cl where cl.courseId = ${courses.id})`, completedLessons: sql<number>`(select count(*) from lesson_progress lp inner join course_lessons clp on clp.id = lp.lessonId where lp.userId = ${userId} and lp.completed = true and clp.courseId = ${courses.id})` }).from(enrollments).innerJoin(courses, eq(enrollments.courseId, courses.id)).where(eq(enrollments.userId, userId)).orderBy(desc(enrollments.updatedAt))).filter(row => !childCourseIds.has(row.courseId));
  return { enrollments: rows.map(row => ({ ...row, totalLessons: Number(row.totalLessons), completedLessons: Number(row.completedLessons), progress: Number(row.totalLessons) ? Math.round(Number(row.completedLessons) / Number(row.totalLessons) * 100) : 0 })) };
}
export async function getCourseEnrollmentState(courseId: number) {
  const db = await getDb(); if (!db) return { allowed: false, reason: "قاعدة البيانات غير متاحة." };
  const course = (await db.select({ status: courses.status, registrationLimit: courses.registrationLimit, registrationClosesAt: courses.registrationClosesAt, registrationClosed: courses.registrationClosed }).from(courses).where(eq(courses.id, courseId)).limit(1))[0];
  if (!course) return { allowed: false, reason: "الدورة غير موجودة." };
  if (course.status === "completed") return { allowed: false, reason: "انتهت الدورة ولا يمكن التسجيل بها." };
  if (course.status === "hidden" || course.status === "draft") return { allowed: false, reason: "التسجيل في هذه الدورة غير متاح حاليًا." };
  if (course.registrationClosed) return { allowed: false, reason: "أغلقت الإدارة التسجيل في هذه الدورة." };
  if (course.registrationClosesAt && new Date(course.registrationClosesAt).getTime() < Date.now()) return { allowed: false, reason: "انتهى موعد التسجيل في هذه الدورة." };
  const count = (await db.select({ count: sql<number>`count(*)` }).from(enrollments).where(and(eq(enrollments.courseId, courseId), eq(enrollments.status, "active"))))[0];
  const enrolled = Number(count?.count ?? 0);
  if (course.registrationLimit !== null && course.registrationLimit !== undefined && enrolled >= course.registrationLimit) return { allowed: false, reason: "اكتمل العدد المسموح به للتسجيل في هذه الدورة." };
  return { allowed: true, remaining: course.registrationLimit === null || course.registrationLimit === undefined ? null : Math.max(0, course.registrationLimit - enrolled) };
}
export async function enrollStudent(userId: number, courseId: number, enforceRules = true) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const existing = await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId))).limit(1);
  if (existing.length) return existing[0];
  if (enforceRules) { const availability = await getCourseEnrollmentState(courseId); if (!availability.allowed) throw new Error(availability.reason); }
  const result = await db.insert(enrollments).values({ userId, courseId, status: "active" }); return { id: result[0]?.insertId ?? 0 };
}
export async function listStudentExams(courseId: number, userId: number) {
  const db = await getDb(); if (!db) return [];
  const exams = await db.select().from(courseExams).where(eq(courseExams.courseId, courseId)).orderBy(asc(courseExams.id));
  const result = [];
  for (const exam of exams) {
    const questions = await db.select({ id: examQuestions.id, prompt: examQuestions.prompt, optionA: examQuestions.optionA, optionB: examQuestions.optionB, optionC: examQuestions.optionC, optionD: examQuestions.optionD, questionType: examQuestions.questionType, points: examQuestions.points }).from(examQuestions).where(eq(examQuestions.examId, exam.id)).orderBy(asc(examQuestions.id));
    const attempts = await db.select({ id: examAttempts.id, score: examAttempts.score, total: examAttempts.total, percentage: examAttempts.percentage, passed: examAttempts.passed, published: examAttempts.published, feedback: examAttempts.feedback, submittedAt: examAttempts.submittedAt, gradedAt: examAttempts.gradedAt }).from(examAttempts).where(and(eq(examAttempts.examId, exam.id), eq(examAttempts.userId, userId))).orderBy(desc(examAttempts.submittedAt));
    const visibleAttempts = attempts.filter(attempt => attempt.published);
    const stage = (await db.select({ id: courseStages.id, courseId: courseStages.courseId }).from(courseStages).where(eq(courseStages.examId, exam.id)).limit(1))[0];
    let stageAvailable = true;
    if (stage) { await ensureStageProgress(userId, stage.courseId); const state = (await db.select({ status: courseStageProgress.status }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, stage.id), eq(courseStageProgress.userId, userId))).limit(1))[0]; stageAvailable = state?.status === "active"; }
    result.push({ ...exam, questions, attempts: visibleAttempts, pendingReview: attempts.some(attempt => !attempt.published), stageId: stage?.id ?? null, stageAvailable, canAttempt: stageAvailable && !attempts.length && (!exam.opensAt || new Date(exam.opensAt).getTime() <= Date.now()) && (!exam.closesAt || new Date(exam.closesAt).getTime() >= Date.now()) });
  }
  return result;
}

export async function createExam(data: { courseId: number | null; title: string; instructions?: string; opensAt?: Date | null; closesAt?: Date | null; passingScore: number; gradingMode?: "auto" | "manual"; maxAttempts?: number; isRequired?: boolean }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const result = await db.insert(courseExams).values({ courseId: data.courseId, title: data.title, instructions: data.instructions ?? null, opensAt: data.opensAt ?? null, closesAt: data.closesAt ?? null, passingScore: data.passingScore, gradingMode: data.gradingMode ?? "auto", maxAttempts: data.maxAttempts ?? 1, isRequired: data.isRequired ?? true });
  return { id: Number(result[0]?.insertId ?? 0) };
}

export async function addExamQuestion(data: { examId: number; prompt: string; optionA: string; optionB?: string; optionC?: string; optionD?: string; correctOption: "a" | "b" | "c" | "d"; correctOptions?: string[]; questionType?: "choice" | "essay"; points?: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const options = data.correctOptions?.length ? data.correctOptions : [data.correctOption];
  return db.insert(examQuestions).values({ examId: data.examId, prompt: data.prompt, optionA: data.optionA, optionB: data.optionB ?? "", optionC: data.optionC?.trim() || null, optionD: data.optionD?.trim() || null, correctOption: data.correctOption, questionType: data.questionType ?? "choice", correctOptions: JSON.stringify(options), points: data.points ?? 1 });
}

export async function updateExam(data: { id: number; title: string; instructions?: string; opensAt?: Date | null; closesAt?: Date | null; passingScore: number; gradingMode?: "auto" | "manual"; isRequired?: boolean }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  return db.update(courseExams).set({ title: data.title, instructions: data.instructions ?? null, opensAt: data.opensAt ?? null, closesAt: data.closesAt ?? null, passingScore: data.passingScore, gradingMode: data.gradingMode ?? "auto", isRequired: data.isRequired ?? true }).where(eq(courseExams.id, data.id));
}

export async function deleteExam(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); await db.update(courseStages).set({ examId: null, updatedAt: new Date() }).where(eq(courseStages.examId, id)); await db.delete(examAttempts).where(eq(examAttempts.examId, id)); await db.delete(examQuestions).where(eq(examQuestions.examId, id)); return db.delete(courseExams).where(eq(courseExams.id, id)); }

export async function updateExamQuestion(data: { id: number; prompt: string; optionA: string; optionB?: string; optionC?: string; optionD?: string; correctOption: "a" | "b" | "c" | "d"; correctOptions?: string[]; questionType?: "choice" | "essay"; points?: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const options = data.correctOptions?.length ? data.correctOptions : [data.correctOption];
  return db.update(examQuestions).set({ prompt: data.prompt, optionA: data.optionA, optionB: data.optionB ?? "", optionC: data.optionC?.trim() || null, optionD: data.optionD?.trim() || null, correctOption: data.correctOption, questionType: data.questionType ?? "choice", correctOptions: JSON.stringify(options), points: data.points ?? 1 }).where(eq(examQuestions.id, data.id));
}

export async function deleteExamQuestion(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(examQuestions).where(eq(examQuestions.id, id)); }

export async function listAdminExams(courseId?: number) {
  const db = await getDb(); if (!db) return [];
  const rows = await db.select({ exam: courseExams, courseTitle: courses.title }).from(courseExams).leftJoin(courses, eq(courses.id, courseExams.courseId)).where(courseId ? eq(courseExams.courseId, courseId) : undefined).orderBy(desc(courseExams.createdAt));
  return Promise.all(rows.map(async row => ({
    ...row.exam,
    courseTitle: row.courseTitle ?? "اختبار مستقل",
    questions: await db.select().from(examQuestions).where(eq(examQuestions.examId, row.exam.id)),
    attempts: (await db.select({ id: examAttempts.id, userId: examAttempts.userId, openId: users.openId, studentName: users.name, email: users.email, phone: users.phone, age: studentProfiles.age, gender: studentProfiles.gender, nationality: studentProfiles.nationality, country: studentProfiles.country, certificateName: studentProfiles.certificateName, score: examAttempts.score, total: examAttempts.total, percentage: examAttempts.percentage, passed: examAttempts.passed, published: examAttempts.published, feedback: examAttempts.feedback, answers: examAttempts.answers, submittedAt: examAttempts.submittedAt, gradedAt: examAttempts.gradedAt }).from(examAttempts).innerJoin(users, eq(users.id, examAttempts.userId)).leftJoin(studentProfiles, eq(studentProfiles.userId, examAttempts.userId)).where(eq(examAttempts.examId, row.exam.id))).map(attempt => {
      const email = attempt.email || (attempt.openId.startsWith("email:") ? attempt.openId.slice(6) : null);
      const { openId, ...safeAttempt } = attempt;
      return { ...safeAttempt, email, studentName: safeAttempt.studentName || safeAttempt.certificateName || (safeAttempt.phone ? `طالب ${safeAttempt.phone}` : email ? `طالب ${email}` : `طالب رقم ${safeAttempt.userId}`) };
    }),
  })));
}

function parseCorrectOptions(question: typeof examQuestions.$inferSelect) {
  try { const parsed = question.correctOptions ? JSON.parse(question.correctOptions) : [question.correctOption]; return Array.isArray(parsed) && parsed.length ? parsed as string[] : [question.correctOption]; }
  catch { return [question.correctOption]; }
}
export function calculateExamScore(questions: Array<{ id: number; questionType: "choice" | "essay"; points: number; correctOption: string; correctOptions?: string | null }>, answers: Record<string, string | string[]>) {
  let score = 0;
  let hasEssay = false;
  let total = 0;
  for (const question of questions) {
    total += question.points;
    if (question.questionType === "essay") { hasEssay = true; continue; }
    let expected: string[];
    try { const parsed = question.correctOptions ? JSON.parse(question.correctOptions) : [question.correctOption]; expected = Array.isArray(parsed) && parsed.length ? parsed : [question.correctOption]; }
    catch { expected = [question.correctOption]; }
    const value = answers[String(question.id)];
    const given = (Array.isArray(value) ? value : value ? [value] : []).slice().sort();
    if (given.join(",") === expected.slice().sort().join(",")) score += question.points;
  }
  return { score, total, hasEssay };
}

export async function getCourseIdForExam(examId: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const row = (await db.select({ courseId: courseExams.courseId }).from(courseExams).where(eq(courseExams.id, examId)).limit(1))[0]; return row?.courseId ?? null; }

export async function submitExam(userId: number, examId: number, answers: Record<string, string | string[]>) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const exam = (await db.select().from(courseExams).where(eq(courseExams.id, examId)).limit(1))[0];
  if (!exam) throw new Error("الاختبار غير موجود.");
  if (!exam.courseId) throw new Error("هذا اختبار مستقل غير مرتبط بدورة.");
  const linkedStage = (await db.select().from(courseStages).where(eq(courseStages.examId, examId)).limit(1))[0];
  if (linkedStage) { await ensureStageProgress(userId, linkedStage.courseId); const stageState = (await db.select({ status: courseStageProgress.status }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, linkedStage.id), eq(courseStageProgress.userId, userId))).limit(1))[0]; if (stageState?.status !== "active") throw new Error("هذه المرحلة لم تُفتح لك بعد. أكمل المرحلة السابقة أولًا."); }
  const enrollment = (await db.select({ status: enrollments.status }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, exam.courseId))).limit(1))[0];
  if (!enrollment || enrollment.status === "blocked") throw new Error("تم منعك من إكمال هذه الدورة بسبب الدرجة. راجع الإدارة للسماح بالعودة.");
  const existing = await db.select({ id: examAttempts.id }).from(examAttempts).where(and(eq(examAttempts.examId, examId), eq(examAttempts.userId, userId))).limit(1);
  if (existing.length >= exam.maxAttempts) throw new Error("لا يمكن إعادة الاختبار.");
  if ((exam.opensAt && new Date(exam.opensAt).getTime() > Date.now()) || (exam.closesAt && new Date(exam.closesAt).getTime() < Date.now())) throw new Error("الاختبار غير متاح الآن.");
  const questions = await db.select().from(examQuestions).where(eq(examQuestions.examId, examId));
  const { score, total, hasEssay } = calculateExamScore(questions, answers);
  const percentage = total ? Math.round((score / total) * 100) : 0;
  const published = exam.gradingMode === "auto" && !hasEssay;
  const passed = published && percentage >= exam.passingScore;
  await db.insert(examAttempts).values({ examId, userId, score, total, percentage, passed, answers: JSON.stringify(answers), published, gradedAt: published ? new Date() : null });
  if (published) await applyStageResult(userId, examId, score, percentage, passed);
  return { score, total, percentage, passed, published, pending: !published, courseId: exam.courseId };
}

export async function gradeExamAttempt(data: { attemptId: number; score: number; feedback?: string }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const row = (await db.select({ attempt: examAttempts, exam: courseExams }).from(examAttempts).innerJoin(courseExams, eq(courseExams.id, examAttempts.examId)).where(eq(examAttempts.id, data.attemptId)).limit(1))[0];
  if (!row) throw new Error("محاولة الاختبار غير موجودة.");
  const score = Math.max(0, Math.min(row.attempt.total, Math.round(data.score)));
  const percentage = row.attempt.total ? Math.round((score / row.attempt.total) * 100) : 0;
  const passed = percentage >= row.exam.passingScore;
  await db.update(examAttempts).set({ score, percentage, passed, published: true, feedback: data.feedback?.trim() || null, gradedAt: new Date() }).where(eq(examAttempts.id, data.attemptId));
  if (row.exam.courseId) await applyStageResult(row.attempt.userId, row.exam.id, score, percentage, passed);
  return { score, total: row.attempt.total, percentage, passed, published: true, userId: row.attempt.userId, courseId: row.exam.courseId };
}
export async function setEnrollmentOverride(userId: number, courseId: number, allow: boolean) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.update(enrollments).set(allow ? { status: "active", blockReason: null, blockedAt: null, overrideAt: new Date() } : { status: "blocked", blockReason: "تم إيقافه من الإدارة.", blockedAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId))); }
async function ensureStageProgress(userId: number, courseId: number) {
  const db = await getDb(); if (!db) return [];
  const stages = await db.select().from(courseStages).where(eq(courseStages.courseId, courseId)).orderBy(asc(courseStages.sortOrder), asc(courseStages.id));
  for (const [index, stage] of Array.from(stages.entries())) {
    const existing = (await db.select({ id: courseStageProgress.id }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, stage.id), eq(courseStageProgress.userId, userId))).limit(1))[0];
    if (!existing) await db.insert(courseStageProgress).values({ stageId: stage.id, userId, status: index === 0 ? "active" : "locked" });
  }
  return stages;
}
export async function listCourseStages(courseId: number) {
  const db = await getDb(); if (!db) return [];
  const stages = await db.select({ stage: courseStages, examTitle: courseExams.title }).from(courseStages).leftJoin(courseExams, eq(courseExams.id, courseStages.examId)).where(eq(courseStages.courseId, courseId)).orderBy(asc(courseStages.sortOrder), asc(courseStages.id));
  return Promise.all(stages.map(async row => {
    const students = await db.select({ userId: users.id, name: users.name, email: users.email, certificateName: studentProfiles.certificateName, status: courseStageProgress.status, score: courseStageProgress.score, percentage: courseStageProgress.percentage, note: courseStageProgress.note }).from(enrollments).innerJoin(users, eq(users.id, enrollments.userId)).leftJoin(studentProfiles, eq(studentProfiles.userId, users.id)).leftJoin(courseStageProgress, and(eq(courseStageProgress.stageId, row.stage.id), eq(courseStageProgress.userId, users.id))).where(eq(enrollments.courseId, courseId));
    const stageCourse = row.stage.stageCourseId ? (await db.select({ id: courses.id, title: courses.title, slug: courses.slug }).from(courses).where(eq(courses.id, row.stage.stageCourseId)).limit(1))[0] : null;
    return { ...row.stage, examTitle: row.examTitle ?? null, stageCourse, students: students.map(student => ({ ...student, name: student.name || student.certificateName || student.email || `طالب رقم ${student.userId}`, status: student.status ?? "locked" })) };
  }));
}
export async function createCourseStage(data: { courseId: number; stageCourseId?: number | null; title: string; description?: string; examId?: number | null; sortOrder?: number; passingScore: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const result = await db.insert(courseStages).values({ courseId: data.courseId, stageCourseId: data.stageCourseId ?? null, title: data.title.trim(), description: data.description?.trim() || null, examId: data.examId ?? null, sortOrder: data.sortOrder ?? 1, passingScore: data.passingScore });
  return { id: Number(result[0]?.insertId ?? 0) };
}
export async function updateCourseStage(data: { id: number; stageCourseId?: number | null; title: string; description?: string; examId?: number | null; sortOrder?: number; passingScore: number }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  return db.update(courseStages).set({ stageCourseId: data.stageCourseId ?? null, title: data.title.trim(), description: data.description?.trim() || null, examId: data.examId ?? null, sortOrder: data.sortOrder ?? 1, passingScore: data.passingScore, updatedAt: new Date() }).where(eq(courseStages.id, data.id));
}
export async function deleteCourseStage(id: number) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  await db.delete(courseStageProgress).where(eq(courseStageProgress.stageId, id));
  return db.delete(courseStages).where(eq(courseStages.id, id));
}
async function applyStageResult(userId: number, examId: number, score: number, percentage: number, passed: boolean) {
  const db = await getDb(); if (!db) return;
  const stage = (await db.select().from(courseStages).where(eq(courseStages.examId, examId)).limit(1))[0];
  const exam = (await db.select({ courseId: courseExams.courseId, title: courseExams.title }).from(courseExams).where(eq(courseExams.id, examId)).limit(1))[0];
  if (!exam?.courseId) return;
  if (!stage) {
    if (!passed) await db.update(enrollments).set({ status: "blocked", blockReason: `لم يحقق الطالب الحد الأدنى في اختبار ${exam.title} (${percentage}%).`, blockedAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, exam.courseId), eq(enrollments.status, "active")));
    else await db.update(enrollments).set({ status: "active", blockReason: null, blockedAt: null, overrideAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, exam.courseId), eq(enrollments.status, "blocked")));
    return;
  }
  const stagePassed = percentage >= stage.passingScore;
  const current = (await db.select({ id: courseStageProgress.id }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, stage.id), eq(courseStageProgress.userId, userId))).limit(1))[0];
  const stageStatus = stagePassed ? "passed" : "failed";
  if (current) await db.update(courseStageProgress).set({ status: stageStatus, score, percentage, reviewedAt: new Date(), updatedAt: new Date() }).where(eq(courseStageProgress.id, current.id));
  else await db.insert(courseStageProgress).values({ stageId: stage.id, userId, status: stageStatus, score, percentage, reviewedAt: new Date() });
  const next = (await db.select().from(courseStages).where(and(eq(courseStages.courseId, stage.courseId), sql`${courseStages.sortOrder} > ${stage.sortOrder}`)).orderBy(asc(courseStages.sortOrder), asc(courseStages.id)).limit(1))[0];
  if (stagePassed && next) {
    const nextProgress = (await db.select({ id: courseStageProgress.id }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, next.id), eq(courseStageProgress.userId, userId))).limit(1))[0];
    if (nextProgress) await db.update(courseStageProgress).set({ status: "active", note: null, updatedAt: new Date() }).where(eq(courseStageProgress.id, nextProgress.id));
    else await db.insert(courseStageProgress).values({ stageId: next.id, userId, status: "active" });
    if (next.stageCourseId) { const nextEnrollment = (await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, next.stageCourseId))).limit(1))[0]; if (!nextEnrollment) await db.insert(enrollments).values({ userId, courseId: next.stageCourseId, status: "active" }); else await db.update(enrollments).set({ status: "active", blockReason: null, blockedAt: null, overrideAt: new Date() }).where(eq(enrollments.id, nextEnrollment.id)); }
    await db.update(enrollments).set({ status: "active", blockReason: null, blockedAt: null, overrideAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, stage.courseId)));
  } else if (stagePassed) {
    await db.update(enrollments).set({ status: "completed", blockReason: null, blockedAt: null, overrideAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, stage.courseId)));
    if (exam.courseId !== stage.courseId) await db.update(enrollments).set({ status: "completed", blockReason: null, blockedAt: null, overrideAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, exam.courseId)));
  } else {
    const reason = `تم استبعاد الطالب من المرحلة «${stage.title}» بسبب عدم تحقيق درجة النجاح (${percentage}%).`;
    await db.update(enrollments).set({ status: "blocked", blockReason: reason, blockedAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, stage.courseId)));
    if (exam.courseId !== stage.courseId) await db.update(enrollments).set({ status: "blocked", blockReason: reason, blockedAt: new Date() }).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, exam.courseId)));
  }
}
export async function setCourseStageProgress(data: { stageId: number; userId: number; status: "locked" | "active" | "passed" | "failed" | "excluded"; score?: number | null; percentage?: number | null; note?: string | null }) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const stage = (await db.select().from(courseStages).where(eq(courseStages.id, data.stageId)).limit(1))[0]; if (!stage) throw new Error("المرحلة غير موجودة.");
  const current = (await db.select({ id: courseStageProgress.id }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, data.stageId), eq(courseStageProgress.userId, data.userId))).limit(1))[0];
  const values = { status: data.status, score: data.score ?? null, percentage: data.percentage ?? null, note: data.note?.trim() || null, reviewedAt: new Date(), updatedAt: new Date() } as const;
  if (current) await db.update(courseStageProgress).set(values).where(eq(courseStageProgress.id, current.id)); else await db.insert(courseStageProgress).values({ stageId: data.stageId, userId: data.userId, ...values });
  const next = (await db.select().from(courseStages).where(and(eq(courseStages.courseId, stage.courseId), sql`${courseStages.sortOrder} > ${stage.sortOrder}`)).orderBy(asc(courseStages.sortOrder), asc(courseStages.id)).limit(1))[0];
  if (data.status === "passed" && next) { const existing = (await db.select({ id: courseStageProgress.id }).from(courseStageProgress).where(and(eq(courseStageProgress.stageId, next.id), eq(courseStageProgress.userId, data.userId))).limit(1))[0]; if (existing) await db.update(courseStageProgress).set({ status: "active", updatedAt: new Date() }).where(eq(courseStageProgress.id, existing.id)); else await db.insert(courseStageProgress).values({ stageId: next.id, userId: data.userId, status: "active" }); if (next.stageCourseId) { const nextEnrollment = (await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.userId, data.userId), eq(enrollments.courseId, next.stageCourseId))).limit(1))[0]; if (!nextEnrollment) await db.insert(enrollments).values({ userId: data.userId, courseId: next.stageCourseId, status: "active" }); } }
  const shouldBlock = data.status === "failed" || data.status === "excluded";
  const enrollmentStatus = data.status === "passed" && !next ? "completed" : "active";
  return db.update(enrollments).set(shouldBlock ? { status: "blocked", blockReason: data.note?.trim() || `تم ${data.status === "excluded" ? "استبعاد" : "إيقاف"} الطالب في المرحلة.`, blockedAt: new Date() } : { status: enrollmentStatus, blockReason: null, blockedAt: null, overrideAt: new Date() }).where(and(eq(enrollments.userId, data.userId), eq(enrollments.courseId, stage.courseId)));
}
export async function listStudentStages(userId: number, courseId: number) {
  const db = await getDb(); if (!db) return [];
  await ensureStageProgress(userId, courseId);
  return db.select({ id: courseStages.id, title: courseStages.title, description: courseStages.description, stageCourseId: courseStages.stageCourseId, sortOrder: courseStages.sortOrder, passingScore: courseStages.passingScore, status: courseStageProgress.status, score: courseStageProgress.score, percentage: courseStageProgress.percentage, note: courseStageProgress.note, examId: courseStages.examId }).from(courseStages).leftJoin(courseStageProgress, and(eq(courseStageProgress.stageId, courseStages.id), eq(courseStageProgress.userId, userId))).where(eq(courseStages.courseId, courseId)).orderBy(asc(courseStages.sortOrder), asc(courseStages.id));
}

export async function getStudentCourse(userId: number, courseId: number) {
  await ensureSeedData(); await ensureLearningSeed(); const db = await getDb(); if (!db) return null;
  const enrollment = (await db.select().from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId))).limit(1))[0];
  if (!enrollment) return null;
  await ensureStageProgress(userId, courseId);
  const stageProgress = await listStudentStages(userId, courseId);
  const activeStageCourses = stageProgress.filter(stage => (stage.status === "active" || stage.status === "passed") && stage.stageCourseId).map(stage => stage.stageCourseId as number);
  for (const stageCourseId of activeStageCourses) { const existing = (await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, stageCourseId))).limit(1))[0]; if (!existing) await db.insert(enrollments).values({ userId, courseId: stageCourseId, status: "active" }); }
  const contentCourseIds = Array.from(new Set([courseId, ...activeStageCourses]));
  const course = (await db.select().from(courses).where(eq(courses.id, courseId)).limit(1))[0];
  const lessonRows = await db.select({ id: courseLessons.id, title: courseLessons.title, description: courseLessons.description, audioUrl: courseLessons.audioUrl, videoUrl: courseLessons.videoUrl, youtubeUrl: courseLessons.youtubeUrl, attachmentUrl: courseLessons.attachmentUrl, duration: courseLessons.duration, sortOrder: courseLessons.sortOrder, lessonDate: courseLessons.lessonDate, isClosed: courseLessons.isClosed, isPreview: courseLessons.isPreview, completed: lessonProgress.completed, secondsWatched: lessonProgress.secondsWatched }).from(courseLessons).leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, courseLessons.id), eq(lessonProgress.userId, userId))).where(inArray(courseLessons.courseId, contentCourseIds)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
  const lessons = lessonRows.map(lesson => { const beforeDate = Boolean(lesson.lessonDate && new Date(lesson.lessonDate).getTime() > Date.now()); const available = !lesson.isClosed && !beforeDate; return { ...lesson, audioUrl: available ? lesson.audioUrl : null, videoUrl: available ? lesson.videoUrl : null, youtubeUrl: available ? lesson.youtubeUrl : null, attachmentUrl: available ? lesson.attachmentUrl : null, isAvailable: available, lockedReason: lesson.isClosed ? "أغلقت الإدارة هذا الدرس." : beforeDate ? `يفتح في ${new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(lesson.lessonDate!))}` : null }; });
  const schedules = await db.select().from(courseSchedules).where(inArray(courseSchedules.courseId, contentCourseIds)).orderBy(asc(courseSchedules.sortOrder));
  const assignmentGroups = await Promise.all(contentCourseIds.map(id => listCourseAssignments(id, userId)));
  const assignments = assignmentGroups.flat();
  const studentCertificates = await listCertificates(userId, courseId);
  const fields = await listCourseFields(courseId);
  const examGroups = await Promise.all(contentCourseIds.map(id => listStudentExams(id, userId)));
  const exams = examGroups.flat();
  const messages = await listStudentDirectMessages(userId, courseId);
  return { enrollment, course, lessons, schedules, assignments, certificates: studentCertificates, fields, exams, messages, stageProgress };
}
export async function getCourseIdForLesson(lessonId: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); const row = (await db.select({ courseId: courseLessons.courseId }).from(courseLessons).where(eq(courseLessons.id, lessonId)).limit(1))[0]; return row?.courseId ?? null; }

export async function setLessonProgress(userId: number, lessonId: number, completed: boolean, secondsWatched: number) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const lesson = (await db.select({ lessonDate: courseLessons.lessonDate, isClosed: courseLessons.isClosed, courseId: courseLessons.courseId, enrollmentStatus: enrollments.status }).from(courseLessons).leftJoin(enrollments, and(eq(enrollments.courseId, courseLessons.courseId), eq(enrollments.userId, userId))).where(eq(courseLessons.id, lessonId)).limit(1))[0];
  if (lesson?.enrollmentStatus === "blocked") throw new Error("تم إيقافك عن متابعة هذه الدورة حتى تراجع الإدارة حالتك.");
  if (!lesson || lesson.isClosed || (lesson.lessonDate && new Date(lesson.lessonDate).getTime() > Date.now())) throw new Error("هذا الدرس غير متاح بعد.");
  const existing = (await db.select({ id: lessonProgress.id }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId))).limit(1))[0];
  if (existing) return db.update(lessonProgress).set({ completed, secondsWatched: Math.max(0, secondsWatched), updatedAt: new Date() }).where(eq(lessonProgress.id, existing.id));
  return db.insert(lessonProgress).values({ userId, lessonId, completed, secondsWatched: Math.max(0, secondsWatched) });
}
