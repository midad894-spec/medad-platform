from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminMessages.tsx')
s=p.read_text()
s=s.replace('const [direct, setDirect] = useState({ userId: "", courseId: "", title: "", message: "" });', 'const [direct, setDirect] = useState({ userId: "", courseId: "", lessonId: "", title: "", message: "" }); const { data: selectedCourse } = trpc.admin.course.useQuery({ courseId: Number(direct.courseId) }, { enabled: Boolean(direct.courseId) });')
s=s.replace('setDirect({ userId: "", courseId: "", title: "", message: "" });', 'setDirect({ userId: "", courseId: "", lessonId: "", title: "", message: "" });')
needle='''</label></div><input value={direct.title}'''
replace='''</label>{direct.courseId && <label className="text-xs text-[#71837a]">المحاضرة (اختياري)<select value={direct.lessonId} onChange={event => setDirect(value => ({ ...value, lessonId: event.target.value }))} className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-3 text-sm"><option value="">رسالة عامة داخل المقرر</option>{(selectedCourse as any)?.lessons?.map((lesson: any) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>}</div><input value={direct.title}'''
if needle not in s: raise SystemExit('lesson select marker missing')
s=s.replace(needle,replace,1)
s=s.replace('courseId: direct.courseId ? Number(direct.courseId) : null, title:', 'courseId: direct.courseId ? Number(direct.courseId) : null, lessonId: direct.lessonId ? Number(direct.lessonId) : null, title:',1)
p.write_text(s)
print('updated lesson target')
