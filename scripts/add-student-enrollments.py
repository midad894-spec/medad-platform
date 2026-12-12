from pathlib import Path
p=Path('/home/ubuntu/medad-platform/server/db.ts')
s=p.read_text()
marker='export async function getStudentProfile(userId: number) {'
block='''export async function listStudentEnrollments(userId: number) { const db = await getDb(); if (!db) return []; return db.select({ courseId: courses.id, courseTitle: courses.title, status: enrollments.status, blockReason: enrollments.blockReason, enrolledAt: enrollments.enrolledAt, blockedAt: enrollments.blockedAt, overrideAt: enrollments.overrideAt }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(enrollments.userId, userId)).orderBy(desc(enrollments.enrolledAt)); }\n'''
s=s.replace(marker, block+marker)
p.write_text(s)
