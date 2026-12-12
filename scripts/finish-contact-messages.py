from pathlib import Path
content=Path('/home/ubuntu/medad-platform/client/src/pages/ContentPages.tsx')
s=content.read_text()
if 'useAuth' not in s:
 s=s.replace('import { CourseEnrollmentAction } from "@/pages/Student";', 'import { CourseEnrollmentAction } from "@/pages/Student";\nimport { useAuth } from "@/_core/hooks/useAuth";',1)
s=s.replace('export function ContactPage() {\n  const [form', 'export function ContactPage() {\n  const { user } = useAuth(); const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) });\n  const [form',1)
needle='</form></div></section></SiteLayout>;\n}'
replacement='</form>{user && <section className="mt-8 rounded-3xl bg-[#edf3ed] p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">أسئلتك وردود الإدارة</h2><div className="mt-4 space-y-3">{messages?.length ? messages.map(message => <article key={message.id} className="rounded-2xl bg-white p-4 dark:bg-[#16342e]"><b>{message.subject || "رسالتك إلى مداد"}</b><p className="mt-2 text-sm leading-7">{message.message}</p>{message.reply && <div className="mt-3 rounded-xl bg-[#f4eedf] p-3 text-sm leading-7"><b className="text-[#1d6b5c]">رد الإدارة:</b><p>{message.reply}</p></div>}</article>) : <p className="text-sm text-[#71837a]">ستظهر هنا رسائلك والردود الخاصة بك فقط.</p>}</div></section>}</div></section></SiteLayout>;\n}'
if needle not in s: raise SystemExit('contact ending missing')
s=s.replace(needle,replacement,1)
content.write_text(s)
student=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=student.read_text()
start=s.find('<section className="mb-8 rounded-3xl bg-[#edf3ed]')
if start >= 0:
 end=s.find('</section>',start)
 if end<0: raise SystemExit('student section missing')
 s=s[:start]+s[end+10:]
student.write_text(s)
print('updated')
