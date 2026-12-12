import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { storagePut } from "./storage";
import { sdk } from "./_core/sdk";
import { ENV } from "./_core/env";
import axios from "axios";

const kindSchema = z.enum(["lectures", "courses", "series", "articles"]);
const hasAdminAccess = (user: { role: string; openId?: string | null; email?: string | null }) => user.role === "admin" || user.openId === ENV.ownerOpenId || user.email?.toLowerCase() === ENV.ownerEmail.toLowerCase();
const editorProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!hasAdminAccess(ctx.user) && ctx.user.role !== "editor") throw new TRPCError({ code: "FORBIDDEN", message: "هذه العملية متاحة للمحررين والمديرين فقط." });
  return next();
});
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!hasAdminAccess(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "هذه العملية متاحة لمدير الموقع فقط." });
  return next();
});
async function tryAutomaticCertificateIssue(ctx: any, userId: number, courseId: number) {
  const eligibility = await db.getStudentCertificateStatus(userId, courseId);
  if (eligibility.status !== "eligible") return null;
  const protocol = String(ctx.req.headers["x-forwarded-proto"] || ctx.req.protocol).split(",")[0].trim();
  const baseUrl = `${protocol}://${ctx.req.get("host")}`;
  try {
    return await db.issueAutomaticCertificate({ userId, courseId, approvedBy: null, baseUrl });
  } catch (error) {
    console.error("[Certificates] Automatic issuance failed:", error);
    return null;
  }
}

const contentInput = z.object({
  title: z.string().min(3).max(240), slug: z.string().max(180).optional(), description: z.string().max(20000).optional(), content: z.string().max(40000).optional(),
  image: z.string().max(2000).optional(), audioUrl: z.string().max(2000).optional(), videoUrl: z.string().max(2000).optional(), youtubeUrl: z.string().max(2000).optional(), duration: z.string().max(24).optional(), author: z.string().max(180).optional(), speakerName: z.string().max(180).optional(),
  status: z.enum(["draft", "published", "hidden", "active", "completed", "upcoming"]).optional(), statusLabel: z.string().max(100).nullable().optional(), registrationLimit: z.number().int().min(1).nullable().optional(), registrationClosesAt: z.coerce.date().nullable().optional(), isFeatured: z.boolean().optional(), keywords: z.string().max(1000).optional(),
  lectureCount: z.number().int().min(0).max(10000).optional(), speakerId: z.number().int().positive().optional(), categoryId: z.number().int().positive().optional(), registrationClosed: z.boolean().optional(), membersOnly: z.boolean().optional(), passingScore: z.number().int().min(0).max(100).nullable().optional(),
});
const phoneInput = z.string().trim().regex(/^\+?[0-9]{8,15}$/, "أدخل رقم جوال صحيحًا بصيغة دولية.");

async function twilioVerification(phone: string, action: "start" | "check", code?: string, verificationSid?: string) {
  if (ENV.smsProvider !== "twilio" || !ENV.twilioAccountSid || !ENV.twilioAuthToken || !ENV.twilioVerifyServiceSid) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "تسجيل الهاتف يحتاج إلى تفعيل مزود الرسائل SMS في إعدادات الموقع." });
  const endpoint = `https://verify.twilio.com/v2/Services/${ENV.twilioVerifyServiceSid}/Verifications${action === "check" ? "/VerificationCheck" : ""}`;
  const params = action === "check" ? new URLSearchParams({ VerificationSid: verificationSid ?? "", Code: code ?? "" }) : new URLSearchParams({ To: phone, Channel: "sms" });
  const response = await axios.post(endpoint, params, { auth: { username: ENV.twilioAccountSid, password: ENV.twilioAuthToken }, headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000 });
  return response.data as { sid?: string; status?: string };
}

export const appRouter = router({
  system: systemRouter,
  certificateVerification: router({ verify: publicProcedure.input(z.object({ token: z.string().regex(/^[a-f0-9]{48}$/) })).query(({ input }) => db.getPublicCertificateVerification(input.token)) }),
  auth: router({
    me: publicProcedure.query(({ ctx }) => { if (!ctx.user) return undefined; const { passwordHash: _passwordHash, ...safeUser } = ctx.user; return safeUser; }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
    email: router({
      register: publicProcedure.input(z.object({ email: z.string().email(), password: z.string().min(8).max(200), name: z.string().min(2).max(180), certificateName: z.string().min(2).max(180), age: z.number().int().min(1).max(120), gender: z.enum(["male", "female"]), nationality: z.string().min(1).max(120), country: z.string().min(1).max(120) })).mutation(async ({ ctx, input }) => {
        const user = await db.registerEmailUser(input); if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر إنشاء الحساب." });
        const token = await sdk.createSessionToken(user.openId, { name: user.name ?? input.name }); ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: ONE_YEAR_MS }); return { success: true };
      }),
      login: publicProcedure.input(z.object({ email: z.string().trim().min(1).max(320), password: z.string().min(1).max(200) })).mutation(async ({ ctx, input }) => {
        let user;
        try { user = await db.loginEmailUser(input.email, input.password); } catch (error) { throw new TRPCError({ code: "UNAUTHORIZED", message: error instanceof Error ? error.message : "تعذر تسجيل الدخول." }); }
        const token = await sdk.createSessionToken(user.openId, { name: user.name ?? "طالب مداد" }); ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: ONE_YEAR_MS }); return { success: true };
      }),
    }),
    phone: router({
      requestCode: publicProcedure.input(z.object({ phone: phoneInput, name: z.string().min(2).max(180), certificateName: z.string().max(180).optional(), age: z.number().int().min(1).max(120), gender: z.enum(["male", "female"]), nationality: z.string().min(1).max(120), country: z.string().min(1).max(120) })).mutation(async ({ input }) => { const phone = db.normalizePhone(input.phone); const result = await twilioVerification(phone, "start"); await db.savePhoneChallenge(phone, result.sid ?? null); return { sent: true }; }),
      verifyCode: publicProcedure.input(z.object({ phone: phoneInput, code: z.string().regex(/^\d{4,8}$/, "أدخل رمز التحقق الصحيح."), name: z.string().min(2).max(180), certificateName: z.string().max(180).optional(), age: z.number().int().min(1).max(120), gender: z.enum(["male", "female"]), nationality: z.string().min(1).max(120), country: z.string().min(1).max(120) })).mutation(async ({ ctx, input }) => { const phone = db.normalizePhone(input.phone); const challenge = await db.getPhoneChallenge(phone); if (!challenge?.providerReference) throw new TRPCError({ code: "BAD_REQUEST", message: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا." }); const result = await twilioVerification(phone, "check", input.code, challenge.providerReference); if (result.status !== "approved") throw new TRPCError({ code: "UNAUTHORIZED", message: "رمز التحقق غير صحيح." }); const user = await db.upsertPhoneUser(phone, input); if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر إنشاء الحساب." }); const token = await sdk.createSessionToken(user.openId, { name: user.name ?? "طالب مداد" }); ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: ONE_YEAR_MS }); return { success: true }; }),
    }),
  }),
  site: router({
    config: publicProcedure.query(() => db.getSiteData()),
    home: publicProcedure.query(({ ctx }) => db.getHomeData(ctx.user?.id)),
    enrollmentState: publicProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ input }) => db.getCourseEnrollmentState(input.courseId)),
    faq: publicProcedure.query(() => db.getFaqItems()),
    page: publicProcedure.input(z.object({ slug: z.string().max(120) })).query(({ input }) => db.getStaticPage(input.slug)),
    contact: publicProcedure.input(z.object({ name: z.string().trim().min(2).max(180), email: z.string().email().max(320), subject: z.string().trim().max(240).optional(), message: z.string().trim().min(5).max(20000) })).mutation(({ ctx, input }) => db.createContactMessage({ ...input, userId: ctx.user?.id })),
  }),
  content: router({
    list: publicProcedure.input(z.object({ kind: kindSchema, q: z.string().max(100).optional() })).query(({ ctx, input }) => db.listContent(input.kind, { q: input.q }, ctx.user?.id)),
    detail: publicProcedure.input(z.object({ kind: kindSchema, slug: z.string().max(180) })).query(({ ctx, input }) => db.getDetail(input.kind, input.slug, ctx.user?.id)),
    search: publicProcedure.input(z.object({ query: z.string().max(100) })).query(({ input }) => db.searchContent(input.query)),
  }),
  admin: router({
    overview: editorProcedure.query(() => db.getAdminOverview()),
    list: editorProcedure.input(z.object({ kind: z.enum(["lectures", "courses", "series", "articles", "settings", "menu", "sections", "pages", "users"]) })).query(({ input }) => db.getAdminContent(input.kind)),
    reviews: editorProcedure.query(() => db.listReviews(true)),
    createReview: editorProcedure.input(z.object({ name: z.string().max(180).optional(), text: z.string().trim().min(1).max(20000), program: z.string().max(240).optional(), imageUrl: z.string().max(2000).optional(), sortOrder: z.number().int().min(0).optional(), visible: z.boolean().optional() })).mutation(({ input }) => db.createReview(input)),
    updateReview: editorProcedure.input(z.object({ id: z.number().int().positive(), name: z.string().max(180).optional(), text: z.string().trim().min(1).max(20000), program: z.string().max(240).optional(), imageUrl: z.string().max(2000).optional(), sortOrder: z.number().int().min(0).optional(), visible: z.boolean().optional() })).mutation(({ input }) => db.updateReview(input.id, input)),
    deleteReview: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteReview(input.id)),
    students: editorProcedure.query(() => db.listAdminStudents()),
    studentEnrollments: editorProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ input }) => db.listStudentEnrollments(input.userId)),
    courseAnalytics: editorProcedure.input(z.object({ courseId: z.number().int().positive().optional() })).query(({ input }) => db.listCourseAnalytics(input.courseId)),
    exams: editorProcedure.input(z.object({ courseId: z.number().int().positive().optional() })).query(({ input }) => db.listAdminExams(input.courseId)),
    createExam: editorProcedure.input(z.object({ courseId: z.number().int().positive().nullable(), title: z.string().min(2).max(240), instructions: z.string().max(10000).optional(), opensAt: z.coerce.date().nullable().optional(), closesAt: z.coerce.date().nullable().optional(), passingScore: z.number().int().min(0).max(100), gradingMode: z.enum(["auto", "manual"]).default("auto"), maxAttempts: z.number().int().min(1).max(1).default(1), isRequired: z.boolean().optional() })).mutation(({ input }) => db.createExam(input)),
    cloneExam: editorProcedure.input(z.object({ examId: z.number().int().positive(), title: z.string().min(2).max(240), courseId: z.number().int().positive().nullable() })).mutation(({ input }) => db.cloneExam(input.examId, input.title, input.courseId)),
    updateExam: editorProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().min(2).max(240), instructions: z.string().max(10000).optional(), opensAt: z.coerce.date().nullable().optional(), closesAt: z.coerce.date().nullable().optional(), passingScore: z.number().int().min(0).max(100), gradingMode: z.enum(["auto", "manual"]).default("auto"), isRequired: z.boolean().optional() })).mutation(({ input }) => db.updateExam(input)),
    deleteExam: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteExam(input.id)),
    addExamQuestion: editorProcedure.input(z.object({ examId: z.number().int().positive(), prompt: z.string().min(2).max(10000), optionA: z.string().min(1).max(500), optionB: z.string().max(500).optional(), optionC: z.string().max(500).optional(), optionD: z.string().max(500).optional(), correctOption: z.enum(["a", "b", "c", "d"]), correctOptions: z.array(z.enum(["a", "b", "c", "d"])).min(1).max(4).optional(), questionType: z.enum(["choice", "essay"]).default("choice"), points: z.number().int().min(1).max(100).optional() })).mutation(({ input }) => db.addExamQuestion(input)),
    updateExamQuestion: editorProcedure.input(z.object({ id: z.number().int().positive(), examId: z.number().int().positive(), prompt: z.string().min(2).max(10000), optionA: z.string().min(1).max(500), optionB: z.string().max(500).optional(), optionC: z.string().max(500).optional(), optionD: z.string().max(500).optional(), correctOption: z.enum(["a", "b", "c", "d"]), correctOptions: z.array(z.enum(["a", "b", "c", "d"])).min(1).max(4).optional(), questionType: z.enum(["choice", "essay"]).default("choice"), points: z.number().int().min(1).max(100).optional() })).mutation(({ input }) => db.updateExamQuestion(input)),
    deleteExamQuestion: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteExamQuestion(input.id)),
    gradeExamAttempt: editorProcedure.input(z.object({ attemptId: z.number().int().positive(), score: z.number().int().min(0).max(100000), feedback: z.string().max(20000).optional() })).mutation(async ({ ctx, input }) => { const result = await db.gradeExamAttempt(input); if (result.passed && result.courseId) await tryAutomaticCertificateIssue(ctx, result.userId, result.courseId); return result; }),
    overrideEnrollment: adminProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive(), allow: z.boolean() })).mutation(({ input }) => db.setEnrollmentOverride(input.userId, input.courseId, input.allow)),
    create: editorProcedure.input(z.object({ kind: kindSchema, data: contentInput })).mutation(({ input }) => db.createAdminContent(input.kind, input.data)),
    update: editorProcedure.input(z.object({ kind: kindSchema, id: z.number().int().positive(), data: contentInput })).mutation(({ input }) => db.updateAdminContent(input.kind, input.id, input.data)),
    delete: editorProcedure.input(z.object({ kind: kindSchema, id: z.number().int().positive() })).mutation(({ input }) => db.deleteAdminContent(input.kind, input.id)),
    saveSetting: adminProcedure.input(z.object({ key: z.string().min(1).max(100), value: z.string().max(300000) })).mutation(({ input }) => db.updateSiteSetting(input.key, input.value)),
    saveCertificatePolicy: adminProcedure.input(z.object({ courseId: z.number().int().positive(), enabled: z.boolean(), requireLessons: z.boolean(), requireExams: z.boolean(), requireManualApproval: z.boolean(), title: z.string().trim().min(2).max(240), templateUrl: z.string().max(2000).optional(), nameX: z.number().min(0).max(100).optional(), nameY: z.number().min(0).max(100).optional(), fontSize: z.number().int().min(8).max(72).optional(), fontColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), alignment: z.enum(["left", "center", "right"]).optional() })).mutation(async ({ ctx, input }) => { const result = await db.saveCourseCertificatePolicy({ courseId: input.courseId, userId: ctx.user.id, policy: { enabled: input.enabled, requireLessons: input.requireLessons, requireExams: input.requireExams, requireManualApproval: input.requireManualApproval, title: input.title, templateUrl: input.templateUrl ?? "", nameX: input.nameX ?? 50, nameY: input.nameY ?? 52, fontSize: input.fontSize ?? 24, fontColor: input.fontColor ?? "#123D2C", alignment: input.alignment ?? "center" } }); if (input.enabled && !input.requireManualApproval && (await db.listCourseCertificateTemplates(input.courseId)).some(item => item.isActive)) { const protocol = String(ctx.req.headers["x-forwarded-proto"] || ctx.req.protocol).split(",")[0].trim(); await db.issueEligibleCertificatesForCourse(input.courseId, `${protocol}://${ctx.req.get("host")}`); } return result; }),
    issueAutomaticCertificate: adminProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive() })).mutation(({ ctx, input }) => { const protocol = String(ctx.req.headers["x-forwarded-proto"] || ctx.req.protocol).split(",")[0].trim(); const baseUrl = `${protocol}://${ctx.req.get("host")}`; return db.issueAutomaticCertificate({ ...input, approvedBy: ctx.user.id, baseUrl }); }),
    certificateTemplates: editorProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ input }) => db.listCourseCertificateTemplates(input.courseId)),
    certificateEligibility: editorProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive() })).query(({ input }) => db.getStudentCertificateStatus(input.userId, input.courseId)),
    saveFaq: adminProcedure.input(z.object({ items: z.array(z.object({ question: z.string().min(1).max(500), answer: z.string().min(1).max(5000) })).max(100) })).mutation(({ input }) => db.updateFaqItems(input.items)),
    updateSection: adminProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().min(2).max(220), subtitle: z.string().max(1000).optional(), ctaLabel: z.string().max(100).optional(), ctaUrl: z.string().max(250).optional(), visible: z.boolean(), sortOrder: z.number().int().min(0) })).mutation(({ input }) => db.updateSection(input.id, input)),
    updatePage: adminProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().min(1).max(240), content: z.string().max(100000), metaTitle: z.string().max(240).nullable().optional(), metaDescription: z.string().max(1000).nullable().optional() })).mutation(({ input }) => db.updateStaticPage(input.id, input)),
    createSection: adminProcedure.input(z.object({ sectionKey: z.string().min(2).max(100), title: z.string().min(2).max(220), subtitle: z.string().max(1000).optional(), ctaLabel: z.string().max(100).optional(), ctaUrl: z.string().max(250).optional(), image: z.string().max(2000).optional(), visible: z.boolean(), sortOrder: z.number().int().min(0) })).mutation(({ input }) => db.createSection(input)),
    deleteSection: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteSection(input.id)),
    updateMenu: adminProcedure.input(z.object({ id: z.number().int().positive(), label: z.string().min(1).max(100), href: z.string().min(1).max(250), visible: z.boolean(), sortOrder: z.number().int().min(0) })).mutation(({ input }) => db.updateMenuItem(input.id, input)),
    createMenu: adminProcedure.input(z.object({ label: z.string().min(1).max(100), href: z.string().min(1).max(250), visible: z.boolean(), sortOrder: z.number().int().min(0) })).mutation(({ input }) => db.createMenuItem(input)),
    deleteMenu: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteMenuItem(input.id)),
    sectionButtons: adminProcedure.input(z.object({ sectionId: z.number().int().positive() })).query(({ input }) => db.listSectionButtons(input.sectionId)),
    createSectionButton: adminProcedure.input(z.object({ sectionId: z.number().int().positive(), label: z.string().min(1).max(100), href: z.string().min(1).max(250), sortOrder: z.number().int().min(0), visible: z.boolean() })).mutation(({ input }) => db.createSectionButton(input)),
    updateSectionButton: adminProcedure.input(z.object({ id: z.number().int().positive(), label: z.string().min(1).max(100), href: z.string().min(1).max(250), sortOrder: z.number().int().min(0), visible: z.boolean() })).mutation(({ input }) => db.updateSectionButton(input.id, input)),
    deleteSectionButton: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteSectionButton(input.id)),
    updateUserRole: adminProcedure.input(z.object({ id: z.number().int().positive(), role: z.enum(["user", "editor", "admin"]) })).mutation(({ input }) => db.updateUserRole(input.id, input.role)),
    deleteUser: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteUser(input.id)),
    socialLinks: adminProcedure.query(() => db.listSocialLinks(true)),
    createSocialLink: adminProcedure.input(z.object({ label: z.string().min(1).max(100), url: z.string().min(1).max(2000), icon: z.string().max(40).optional(), sortOrder: z.number().int().min(0).optional(), visible: z.boolean().optional() })).mutation(({ input }) => db.createSocialLink(input)),
    updateSocialLink: adminProcedure.input(z.object({ id: z.number().int().positive(), label: z.string().min(1).max(100), url: z.string().min(1).max(2000), icon: z.string().max(40).optional(), sortOrder: z.number().int().min(0).optional(), visible: z.boolean().optional() })).mutation(({ input }) => db.updateSocialLink(input.id, input)),
    deleteSocialLink: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteSocialLink(input.id)),
    messages: adminProcedure.query(() => db.listContactMessages()),
    sentStudentMessages: adminProcedure.query(() => db.listAdminStudentMessages()),
    updateMessageStatus: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "read", "archived"]) })).mutation(({ input }) => db.updateContactMessageStatus(input.id, input.status)),
    replyMessage: adminProcedure.input(z.object({ id: z.number().int().positive(), reply: z.string().min(1).max(20000) })).mutation(({ input }) => db.replyToContactMessage(input.id, input.reply)),
    deleteMessage: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteContactMessage(input.id)),
    deleteSentStudentMessage: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteAdminStudentMessage(input.id)),
    sendStudentMessage: adminProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive().nullable().optional(), lessonId: z.number().int().positive().nullable().optional(), title: z.string().trim().min(2).max(240), message: z.string().trim().min(2).max(20000) })).mutation(({ input }) => db.sendStudentMessage(input)),
    course: editorProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ input }) => db.getCourseBuilder(input.courseId)),
    courseStages: editorProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ input }) => db.listCourseStages(input.courseId)),
    createCourseStage: editorProcedure.input(z.object({ courseId: z.number().int().positive(), stageCourseId: z.number().int().positive().nullable().optional(), title: z.string().trim().min(2).max(240), description: z.string().max(20000).optional(), examId: z.number().int().positive().nullable().optional(), sortOrder: z.number().int().min(1).max(100).optional(), passingScore: z.number().int().min(0).max(100) })).mutation(({ input }) => db.createCourseStage(input)),
    updateCourseStage: editorProcedure.input(z.object({ id: z.number().int().positive(), stageCourseId: z.number().int().positive().nullable().optional(), title: z.string().trim().min(2).max(240), description: z.string().max(20000).optional(), examId: z.number().int().positive().nullable().optional(), sortOrder: z.number().int().min(1).max(100).optional(), passingScore: z.number().int().min(0).max(100) })).mutation(({ input }) => db.updateCourseStage(input)),
    deleteCourseStage: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteCourseStage(input.id)),
    setCourseStageProgress: adminProcedure.input(z.object({ stageId: z.number().int().positive(), userId: z.number().int().positive(), status: z.enum(["locked", "active", "passed", "failed", "excluded"]), score: z.number().int().min(0).nullable().optional(), percentage: z.number().int().min(0).max(100).nullable().optional(), note: z.string().max(10000).nullable().optional() })).mutation(({ input }) => db.setCourseStageProgress(input)),
    cloneCourse: editorProcedure.input(z.object({ courseId: z.number().int().positive(), title: z.string().min(3).max(240) })).mutation(({ input }) => db.cloneCourse(input.courseId, input.title)),
    studentCourseLessons: adminProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive() })).query(({ input }) => db.getStudentCourseLessons(input.userId, input.courseId)),
    setStudentLessonProgress: adminProcedure.input(z.object({ userId: z.number().int().positive(), lessonId: z.number().int().positive(), completed: z.boolean() })).mutation(({ input }) => db.setAdminLessonProgress(input.userId, input.lessonId, input.completed)),
    createLesson: editorProcedure.input(z.object({ courseId: z.number().int().positive(), lectureId: z.number().int().positive().nullable().optional(), title: z.string().min(2).max(240), description: z.string().max(20000).optional(), audioUrl: z.string().max(2000).optional(), videoUrl: z.string().max(2000).optional(), youtubeUrl: z.string().max(2000).optional(), attachmentUrl: z.string().max(2000).optional(), duration: z.string().max(24).optional(), lessonDate: z.coerce.date().nullable().optional(), isClosed: z.boolean().optional(), sortOrder: z.number().int().min(0).optional(), isPreview: z.boolean().optional(), isRequired: z.boolean().optional(), progressWeight: z.number().int().min(1).max(100).optional() })).mutation(({ input }) => db.createCourseLesson(input)),
    updateLesson: editorProcedure.input(z.object({ id: z.number().int().positive(), lectureId: z.number().int().positive().nullable().optional(), title: z.string().min(2).max(240), description: z.string().max(20000).optional(), audioUrl: z.string().max(2000).optional(), videoUrl: z.string().max(2000).optional(), youtubeUrl: z.string().max(2000).optional(), attachmentUrl: z.string().max(2000).optional(), duration: z.string().max(24).optional(), lessonDate: z.coerce.date().nullable().optional(), isClosed: z.boolean().optional(), sortOrder: z.number().int().min(0).optional(), isPreview: z.boolean().optional(), isRequired: z.boolean().optional(), progressWeight: z.number().int().min(1).max(100).optional() })).mutation(({ input }) => db.updateCourseLesson(input.id, input)),
    deleteLesson: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteCourseLesson(input.id)),
    createSchedule: editorProcedure.input(z.object({ courseId: z.number().int().positive(), title: z.string().min(2).max(240), description: z.string().max(20000).optional(), startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional(), location: z.string().max(240).optional(), sortOrder: z.number().int().min(0).optional() })).mutation(({ input }) => db.createCourseSchedule(input)),
    updateSchedule: editorProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().min(2).max(240), description: z.string().max(20000).optional(), startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional(), location: z.string().max(240).optional(), sortOrder: z.number().int().min(0).optional() })).mutation(({ input }) => db.updateCourseSchedule(input.id, input)),
    deleteSchedule: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteCourseSchedule(input.id)),
    createAssignment: editorProcedure.input(z.object({ courseId: z.number().int().positive(), lessonId: z.number().int().positive().nullable().optional(), title: z.string().min(2).max(240), description: z.string().max(20000).optional(), dueAt: z.coerce.date().nullable().optional(), sortOrder: z.number().int().min(0).optional() })).mutation(({ input }) => db.createCourseAssignment(input)),
    deleteAssignment: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteCourseAssignment(input.id)),
    createField: editorProcedure.input(z.object({ courseId: z.number().int().positive(), label: z.string().min(1).max(180), value: z.string().max(10000), sortOrder: z.number().int().min(0).optional() })).mutation(({ input }) => db.createCourseField(input)),
    deleteField: editorProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => db.deleteCourseField(input.id)),
    createStudent: adminProcedure.input(z.object({ email: z.string().email(), loginCode: z.string().trim().min(3).max(64).optional(), password: z.string().min(8).max(200).optional(), name: z.string().min(2).max(180), certificateName: z.string().max(180).optional(), age: z.number().int().min(1).max(120).optional(), gender: z.enum(["male", "female"]).optional(), nationality: z.string().max(120).optional(), country: z.string().max(120).optional() })).mutation(({ input }) => db.createManualStudent(input)),
    updateStudentCredentials: adminProcedure.input(z.object({ userId: z.number().int().positive(), email: z.string().email().optional(), loginCode: z.string().trim().min(3).max(64).optional(), password: z.string().min(8).max(200).optional() })).mutation(({ input }) => db.updateStudentCredentials(input.userId, input.email, input.password, input.loginCode)),
    updateStudentProfile: adminProcedure.input(z.object({ userId: z.number().int().positive(), name: z.string().min(2).max(180).optional(), certificateName: z.string().max(180).nullable().optional(), age: z.number().int().min(1).max(120).nullable().optional(), gender: z.enum(["male", "female"]).nullable().optional(), nationality: z.string().max(120).nullable().optional(), country: z.string().max(120).nullable().optional(), notes: z.string().max(10000).nullable().optional() })).mutation(({ input }) => db.updateStudentProfile(input.userId, input)),
    enrollStudent: adminProcedure.input(z.object({ userId: z.number().int().positive(), courseId: z.number().int().positive() })).mutation(({ input }) => db.enrollStudent(input.userId, input.courseId, false)),
    issueCertificate: adminProcedure.input(z.object({ courseId: z.number().int().positive(), userId: z.number().int().positive(), title: z.string().min(2).max(240), displayName: z.string().max(180).optional(), fileUrl: z.string().min(1, "ارفع ملف الشهادة أولًا.").max(2000) })).mutation(({ input }) => db.issueCertificate(input)),
    upload: editorProcedure.input(z.object({ filename: z.string().min(1).max(180), mimeType: z.string().min(3).max(120).refine(value => value.startsWith("audio/") || value.startsWith("video/") || ["image/jpeg", "image/png", "image/webp", "application/pdf", "application/octet-stream"].includes(value), "صيغة الملف غير مسموحة"), mediaKind: z.enum(["image", "audio", "video", "both"]).optional(), dataUrl: z.string().max(125_000_000) })).mutation(async ({ ctx, input }) => {
      const match = input.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match || (match[1] !== input.mimeType && input.mimeType !== "application/octet-stream")) throw new TRPCError({ code: "BAD_REQUEST", message: "صيغة الملف غير صالحة." });
      const raw = Buffer.from(match[2], "base64");
      const extension = input.filename.toLowerCase().split(".").pop() ?? "";
      const audioExtensions = ["mp3", "m4a", "m4b", "aac", "wav", "ogg", "oga", "flac", "opus", "webm"];
      const videoExtensions = ["mp4", "webm", "ogv", "mov", "m4v"];
      const looksLikeAudio = raw.subarray(0, 12).toString("ascii").startsWith("ID3") || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xfb])) || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xf3])) || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xf2])) || raw.subarray(0, 4).toString("ascii") === "OggS" || raw.subarray(0, 4).toString("ascii") === "fLaC" || raw.subarray(0, 4).toString("ascii") === "RIFF" || raw.subarray(4, 8).toString("ascii") === "ftyp" || raw.subarray(0, 8).toString("ascii") === "OpusHead";
      const isAudio = input.mimeType.startsWith("audio/") || (input.mimeType === "application/octet-stream" && (audioExtensions.includes(extension) || looksLikeAudio || input.mediaKind === "audio" || input.mediaKind === "both"));
      const isVideo = input.mimeType.startsWith("video/") || (input.mimeType === "application/octet-stream" && (videoExtensions.includes(extension) || input.mediaKind === "video" || input.mediaKind === "both"));
      if (input.mimeType === "application/octet-stream" && !isAudio && !isVideo) throw new TRPCError({ code: "BAD_REQUEST", message: "امتداد الملف غير مدعوم. استخدم MP3 أو M4A أو WAV أو AAC أو FLAC أو MP4." });
      const maxBytes = input.mimeType.startsWith("image/") ? 5 * 1024 * 1024 : input.mimeType === "application/pdf" ? 20 * 1024 * 1024 : isVideo ? 100 * 1024 * 1024 : 60 * 1024 * 1024;
      if (!raw.length || raw.length > maxBytes) throw new TRPCError({ code: "BAD_REQUEST", message: "حجم الملف يتجاوز الحد المسموح." });
      const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, "-");
      const detectedMime = input.mimeType !== "application/octet-stream" ? input.mimeType : raw.subarray(0, 3).toString("ascii") === "ID3" || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xfb])) || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xf3])) || raw.subarray(0, 2).equals(Buffer.from([0xff, 0xf2])) ? "audio/mpeg" : raw.subarray(0, 4).toString("ascii") === "OggS" || raw.subarray(0, 8).toString("ascii") === "OpusHead" ? "audio/ogg" : raw.subarray(0, 4).toString("ascii") === "fLaC" ? "audio/flac" : raw.subarray(0, 4).toString("ascii") === "RIFF" ? "audio/wav" : raw.subarray(4, 8).toString("ascii") === "ftyp" ? "audio/mp4" : isAudio ? "audio/mpeg" : input.mimeType;
      return storagePut(`${ctx.user.id}/media/${safeName}`, raw, detectedMime);
    }),
  }),
  student: router({
    dashboard: protectedProcedure.query(({ ctx }) => db.getStudentDashboard(ctx.user.id)),
    messages: protectedProcedure.query(({ ctx }) => db.listStudentMessages(ctx.user.id)),
    notifications: protectedProcedure.query(({ ctx }) => db.listStudentDirectMessages(ctx.user.id)),
    markNotificationRead: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => db.markStudentMessageRead(ctx.user.id, input.id)),
    hideMessageReply: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => db.hideStudentReply(ctx.user.id, input.id)),
    deleteMessage: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => db.deleteStudentContactMessage(ctx.user.id, input.id)),
    markContactRead: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => db.markStudentContactRead(ctx.user.id, input.id)),
    deleteNotification: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => db.deleteStudentDirectMessage(ctx.user.id, input.id)),
    profile: protectedProcedure.query(({ ctx }) => db.getStudentProfile(ctx.user.id)),
    certificates: protectedProcedure.query(({ ctx }) => db.getStudentCertificates(ctx.user.id)),
    certificateStatus: protectedProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ ctx, input }) => db.getStudentCertificateStatus(ctx.user.id, input.courseId)),
    certificateStatuses: protectedProcedure.query(({ ctx }) => db.getStudentCertificateStatuses(ctx.user.id)),
    updateProfile: protectedProcedure.input(z.object({ name: z.string().min(2).max(180).optional(), certificateName: z.string().max(180).nullable().optional(), age: z.number().int().min(1).max(120).nullable().optional(), gender: z.enum(["male", "female"]).nullable().optional(), nationality: z.string().max(120).nullable().optional(), country: z.string().max(120).nullable().optional(), notes: z.string().max(10000).nullable().optional() })).mutation(({ ctx, input }) => db.updateStudentProfile(ctx.user.id, input)),
    course: protectedProcedure.input(z.object({ courseId: z.number().int().positive() })).query(({ ctx, input }) => db.getStudentCourse(ctx.user.id, input.courseId)),
    enroll: protectedProcedure.input(z.object({ courseId: z.number().int().positive() })).mutation(async ({ ctx, input }) => { const availability = await db.getCourseEnrollmentState(input.courseId); if (!availability.allowed) throw new TRPCError({ code: "BAD_REQUEST", message: availability.reason }); return db.enrollStudent(ctx.user.id, input.courseId, true); }),
    progress: protectedProcedure.input(z.object({ lessonId: z.number().int().positive(), completed: z.boolean(), secondsWatched: z.number().int().min(0).max(86_400) })).mutation(async ({ ctx, input }) => { const result = await db.setLessonProgress(ctx.user.id, input.lessonId, input.completed, input.secondsWatched); if (input.completed) { const courseId = await db.getCourseIdForLesson(input.lessonId); if (courseId) await tryAutomaticCertificateIssue(ctx, ctx.user.id, courseId); } return result; }),
    submitAssignment: protectedProcedure.input(z.object({ assignmentId: z.number().int().positive(), answer: z.string().min(1).max(30000) })).mutation(({ ctx, input }) => db.submitAssignment(ctx.user.id, input.assignmentId, input.answer)),
    submitExam: protectedProcedure.input(z.object({ examId: z.number().int().positive(), answers: z.record(z.string(), z.union([z.enum(["a", "b", "c", "d"]), z.array(z.enum(["a", "b", "c", "d"])), z.string().max(30000)])) })).mutation(async ({ ctx, input }) => { const result = await db.submitExam(ctx.user.id, input.examId, input.answers); if (result.passed && result.published && result.courseId) await tryAutomaticCertificateIssue(ctx, ctx.user.id, result.courseId); return result; }),
  }),
});

export type AppRouter = typeof appRouter;
