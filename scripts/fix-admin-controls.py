from pathlib import Path

# Cascade homepage section buttons before deleting section.
p=Path('/home/ubuntu/medad-platform/server/db.ts')
s=p.read_text()
s=s.replace('export async function deleteSection(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); return db.delete(homepageSections).where(eq(homepageSections.id, id)); }', 'export async function deleteSection(id: number) { const db = await getDb(); if (!db) throw new Error("Database unavailable"); await db.delete(sectionButtons).where(eq(sectionButtons.sectionId, id)); return db.delete(homepageSections).where(eq(homepageSections.id, id)); }')
# Resolve speaker names on create/update for lectures, courses, series.
marker='export async function createAdminContent(kind: Kind, data: Record<string, unknown>) {'
helper='async function resolveSpeakerId(db: any, value: unknown) { const name = String(value || "").trim(); if (!name) return null; const found = await db.select({ id: speakers.id }).from(speakers).where(eq(speakers.name, name)).limit(1); if (found[0]) return found[0].id; const inserted = await db.insert(speakers).values({ name, bio: null, photo: null }); return Number(inserted[0]?.insertId ?? inserted.insertId); }\n'
if helper not in s: s=s.replace(marker, helper+marker)
s=s.replace('if (kind === "lectures") return db.insert(lectures).values({ slug, title: String(data.title),', 'if (kind === "lectures") return db.insert(lectures).values({ slug, title: String(data.title),')
s=s.replace('speakerId: data.speakerId ? Number(data.speakerId) : null, categoryId:', 'speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), categoryId:')
s=s.replace('if (kind === "courses") return db.insert(courses).values({ slug, title: String(data.title),', 'if (kind === "courses") return db.insert(courses).values({ slug, title: String(data.title), speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)),')
s=s.replace('if (kind === "series") return db.insert(series).values({ slug, title: String(data.title),', 'if (kind === "series") return db.insert(series).values({ slug, title: String(data.title), speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)),')
s=s.replace('if (kind === "lectures") return db.update(lectures).set({ title:', 'if (kind === "lectures") return db.update(lectures).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title:')
s=s.replace('if (kind === "courses") return db.update(courses).set({ title:', 'if (kind === "courses") return db.update(courses).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title:')
s=s.replace('if (kind === "series") return db.update(series).set({ title:', 'if (kind === "series") return db.update(series).set({ speakerId: data.speakerId ? Number(data.speakerId) : (await resolveSpeakerId(db, data.speakerName)), title:')
p.write_text(s)

# Add speakerName to API contract.
p=Path('/home/ubuntu/medad-platform/server/routers.ts')
s=p.read_text().replace('author: z.string().max(180).optional(),', 'author: z.string().max(180).optional(), speakerName: z.string().max(180).optional(),')
p.write_text(s)

# Remove duplicate logout control from student dashboard; site header remains the account logout.
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
old='<button onClick={() => logout().catch(error => toast.error(error.message))} className="self-start rounded-xl border border-[#d9ddd5] px-4 py-2.5 text-sm text-[#637970] dark:border-white/15">تسجيل الخروج</button>'
s=s.replace(old, '', 1)
p.write_text(s)

# Make the public logout redirect cleanly after the cookie is cleared.
p=Path('/home/ubuntu/medad-platform/client/src/_core/hooks/useAuth.ts')
s=p.read_text().replace('await utils.auth.me.invalidate();\n    }', 'await utils.auth.me.invalidate();\n      if (typeof window !== "undefined") window.location.assign("/");\n    }')
p.write_text(s)
