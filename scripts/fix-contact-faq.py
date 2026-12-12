from pathlib import Path

controls=Path('/home/ubuntu/medad-platform/client/src/pages/AdminControls.tsx')
s=controls.read_text()
marker='function AdminControls()'
faq='''function FaqManager() { const { data } = trpc.site.faq.useQuery(); const utils = trpc.useUtils(); const [rows, setRows] = useState<any[]>([]); useEffect(() => setRows(data?.length ? data : [{ question: "كيف أبدأ في مداد؟", answer: "ابدأ من المحاضرات أو اختر دورة وأنشئ حسابًا لحفظ تقدمك." }]), [data]); const save = trpc.admin.saveFaq.useMutation({ onSuccess: () => { toast.success("تم حفظ الأسئلة الشائعة"); void utils.site.faq.invalidate(); }, onError: e => toast.error(e.message) }); return <section className="mt-10 rounded-2xl bg-white p-5 shadow-sm dark:bg-[#16342e]"><h2 className="font-serif text-2xl">أسئلة قسم الأسئلة</h2><p className="mt-2 text-sm text-[#71837a]">عدّل أسئلة «كيف تبدأ مع مداد» وإجاباتها أو أضف أسئلة جديدة.</p><div className="mt-5 space-y-4">{rows.map((row, index) => <div key={index} className="rounded-xl border border-[#e1e7e1] p-4 dark:border-white/10"><input value={row.question} onChange={e => setRows(all => all.map((item, i) => i === index ? { ...item, question: e.target.value } : item))} className="w-full rounded-xl border px-3 py-2.5 text-sm" placeholder="السؤال"/><textarea value={row.answer} onChange={e => setRows(all => all.map((item, i) => i === index ? { ...item, answer: e.target.value } : item))} className="mt-2 w-full rounded-xl border px-3 py-2.5 text-sm" rows={3} placeholder="الإجابة"/><button onClick={() => setRows(all => all.filter((_, i) => i !== index))} className="mt-2 text-xs text-[#a14c40]">حذف السؤال</button></div>)}</div><div className="mt-4 flex gap-2"><button onClick={() => setRows(all => [...all, { question: "", answer: "" }])} className="rounded-xl border px-4 py-2.5 text-sm">إضافة سؤال</button><button onClick={() => save.mutate({ items: rows })} disabled={save.isPending || rows.some(row => !row.question.trim() || !row.answer.trim())} className="rounded-xl bg-[#1d6b5c] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">حفظ الأسئلة</button></div></section>; }
'''
if marker not in s: raise SystemExit('controls marker missing')
s=s.replace(marker, faq+marker, 1)
s=s.replace('<MenuManager/><StaticPagesManager/></div>; }', '<MenuManager/><StaticPagesManager/><FaqManager/></div>; }', 1)
controls.write_text(s)

community=Path('/home/ubuntu/medad-platform/client/src/pages/CommunityPages.tsx')
s=community.read_text()
old='export function QuestionsPage() { const [open, setOpen] = useState(0); return <SiteLayout>'
new='export function QuestionsPage() { const [open, setOpen] = useState(0); const { data } = trpc.site.faq.useQuery(); const visibleQuestions = data?.length ? data : questions.map(([question, answer]) => ({ question, answer })); return <SiteLayout>'
s=s.replace(old,new,1)
s=s.replace('{questions.map(([question, answer], index) =>', '{visibleQuestions.map(({ question, answer }, index) =>',1)
community.write_text(s)

content=Path('/home/ubuntu/medad-platform/client/src/pages/ContentPages.tsx')
s=content.read_text()
s=s.replace('import { CourseEnrollmentAction } from "@/pages/Student";', 'import { CourseEnrollmentAction } from "@/pages/Student";\nimport { useAuth } from "@/_core/hooks/useAuth";',1)
s=s.replace('export function ContactPage() {\n  const [form', 'export function ContactPage() {\n  const { user } = useAuth(); const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) });\n  const [form',1)
needle='</form></div></section>;\n}'
replacement='</form>{user && <section className="mt-8 rounded-3xl bg-[#edf3ed] p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">أسئلتك وردود الإدارة</h2><div className="mt-4 space-y-3">{messages?.length ? messages.map(message => <article key={message.id} className="rounded-2xl bg-white p-4 dark:bg-[#16342e]"><b>{message.subject || "رسالتك إلى مداد"}</b><p className="mt-2 text-sm leading-7">{message.message}</p>{message.reply && <div className="mt-3 rounded-xl bg-[#f4eedf] p-3 text-sm leading-7"><b className="text-[#1d6b5c]">رد الإدارة:</b><p>{message.reply}</p></div>}</article>) : <p className="text-sm text-[#71837a]">ستظهر هنا رسائلك والردود الخاصة بك فقط.</p>}</div></section>}</div></section>;\n}'
if needle not in s: raise SystemExit('contact ending missing')
s=s.replace(needle,replacement,1)
content.write_text(s)

student=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=student.read_text()
start=s.find('<section className="mb-8 rounded-3xl bg-[#edf3ed]')
if start >= 0:
    end=s.find('</section>', start)
    if end < 0: raise SystemExit('student message section ending missing')
    s=s[:start]+s[end+10:]
student.write_text(s)
print('updated')
