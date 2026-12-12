from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminMessages.tsx')
s=p.read_text()
needle='  const { data, isLoading } = trpc.admin.messages.useQuery();'
insert='''  const { data, isLoading } = trpc.admin.messages.useQuery();
  const { data: students } = trpc.admin.students.useQuery();
  const { data: courses } = trpc.admin.list.useQuery({ kind: "courses" });
  const [direct, setDirect] = useState({ userId: "", courseId: "", title: "", message: "" });
  const sendDirect = trpc.admin.sendStudentMessage.useMutation({ onSuccess: () => { toast.success("تم إرسال الرسالة وظهر إشعار للطالب"); setDirect({ userId: "", courseId: "", title: "", message: "" }); }, onError: error => toast.error(error.message) });'''
if needle not in s: raise SystemExit('query marker missing')
s=s.replace(needle,insert,1)
needle2='</div><div className="space-y-4">'
compose='''</div><section className="mb-6 rounded-2xl bg-[#edf3ed] p-5 shadow-sm dark:bg-[#16342e]"><h2 className="font-serif text-2xl">إرسال رسالة لطالب</h2><p className="mt-2 text-sm leading-7 text-[#71837a]">ستظهر الرسالة في «تواصل معنا» للطالب فقط، وسيظهر له إشعار بها. إذا اخترت دورة ستظهر الرسالة أيضًا داخل مقررها.</p><div className="mt-4 grid gap-3 md:grid-cols-2"><label className="text-xs text-[#71837a]">الطالب<select value={direct.userId} onChange={event => setDirect(value => ({ ...value, userId: event.target.value }))} className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-3 text-sm"><option value="">اختر الطالب</option>{students?.filter((student: any) => student.role === "user").map((student: any) => <option key={student.id} value={student.id}>{student.name} — {student.email || "بلا بريد"}</option>)}</select></label><label className="text-xs text-[#71837a]">المقرر (اختياري)<select value={direct.courseId} onChange={event => setDirect(value => ({ ...value, courseId: event.target.value }))} className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-3 text-sm"><option value="">رسالة عامة في التواصل فقط</option>{(courses as any[] | undefined)?.map((course: any) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label></div><input value={direct.title} onChange={event => setDirect(value => ({ ...value, title: event.target.value }))} placeholder="عنوان الرسالة" className="mt-3 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-3 text-sm"/><textarea value={direct.message} onChange={event => setDirect(value => ({ ...value, message: event.target.value }))} placeholder="اكتب الرسالة للطالب..." rows={4} className="mt-3 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-3 text-sm"/><button disabled={!direct.userId || !direct.title.trim() || !direct.message.trim() || sendDirect.isPending} onClick={() => sendDirect.mutate({ userId: Number(direct.userId), courseId: direct.courseId ? Number(direct.courseId) : null, title: direct.title, message: direct.message })} className="mt-3 rounded-xl bg-[#1d6b5c] px-5 py-3 text-sm font-bold text-white disabled:opacity-40">إرسال الرسالة وإظهار الإشعار</button></section><div className="space-y-4">'''
if needle2 not in s: raise SystemExit('render marker missing')
s=s.replace(needle2,compose,1)
p.write_text(s)
print('updated')
