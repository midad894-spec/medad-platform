from pathlib import Path

p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminControls.tsx')
s=p.read_text()
component='''function StaticPagesManager() { const { data } = trpc.admin.list.useQuery({ kind: "pages" }); const utils = trpc.useUtils(); const [rows, setRows] = useState<any[]>([]); useEffect(() => setRows(data ?? []), [data]); const update = trpc.admin.updatePage.useMutation({ onSuccess: () => { toast.success("تم حفظ نص الصفحة"); utils.admin.list.invalidate({ kind: "pages" }); }, onError: error => toast.error(error.message) }); return <section className="mt-10 rounded-2xl bg-white p-5 shadow-sm dark:bg-[#16342e]"><h2 className="font-serif text-2xl">نصوص الصفحات الداخلية</h2><p className="mt-2 text-sm leading-7 text-[#71837a]">عدّل كل النص الظاهر في صفحات «من نحن» و«الشروط» و«الخصوصية» من هنا.</p><div className="mt-5 space-y-5">{rows.map(row => <div key={row.id} className="rounded-2xl border border-[#e1e7e1] p-4 dark:border-white/10"><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-[#71837a]">المعرّف<input value={row.slug} readOnly className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-[#f4f6f2] px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"/></label><label className="text-xs text-[#71837a]">عنوان الصفحة<input value={row.title} onChange={e => setRows(all => all.map(item => item.id === row.id ? { ...item, title: e.target.value } : item))} className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-2.5 text-sm dark:border-white/10"/></label></div><label className="mt-3 block text-xs text-[#71837a]">النص الجانبي والمحتوى<textarea value={row.content ?? ""} onChange={e => setRows(all => all.map(item => item.id === row.id ? { ...item, content: e.target.value } : item))} rows={6} className="mt-1 w-full rounded-xl border border-[#d9ddd5] bg-transparent px-3 py-2.5 text-sm leading-7 dark:border-white/10"/></label><button onClick={() => update.mutate({ id: row.id, title: row.title, content: row.content ?? "", metaTitle: row.metaTitle ?? null, metaDescription: row.metaDescription ?? null })} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#1d6b5c] px-4 py-2.5 text-sm font-bold text-white"><Save size={15}/>حفظ نص الصفحة</button></div>)}</div></section>; }\n'''
if 'function StaticPagesManager' not in s:
    s=s.replace('export default function AdminControls()', component+'export default function AdminControls()', 1)
# add before component's final close, immediately after MenuManager rendering
s=s.replace('<MenuManager/></div>; }', '<MenuManager/><StaticPagesManager/></div>; }', 1)
p.write_text(s)

p=Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
s=p.read_text()
old='function CourseManager() { const { data, isLoading } = trpc.admin.list.useQuery({ kind: "courses" }); const [selectedId, setSelectedId] = useState<number | null>(null);'
new='function CourseManager() { const { data, isLoading } = trpc.admin.list.useQuery({ kind: "courses" }); const utils = trpc.useUtils(); const remove = trpc.admin.delete.useMutation({ onSuccess: () => { toast.success("تم حذف الدورة نهائيًا"); utils.admin.list.invalidate({ kind: "courses" }); utils.admin.overview.invalidate(); }, onError: error => toast.error(error.message) }); const [selectedId, setSelectedId] = useState<number | null>(null);'
s=s.replace(old,new,1)
old2='<Pencil onClick={event => { event.stopPropagation(); setEditing(course); }} className="mt-1 text-[#1d6b5c]" size={15}/>'
new2='<Pencil onClick={event => { event.stopPropagation(); setEditing(course); }} className="mt-1 text-[#1d6b5c]" size={15}/><Trash2 onClick={event => { event.stopPropagation(); if (window.confirm(`حذف الدورة ${course.title} نهائيًا؟`)) { remove.mutate({ kind: "courses", id: course.id }); setSelectedId(current => current === course.id ? null : current); } }} className="mt-1 text-[#a14c40]" size={15}/>'
s=s.replace(old2,new2,1)
# Add editable speaker name field to lectures/courses/series form.
needle='{kind === "lectures" && <div className="grid gap-5 sm:grid-cols-2">'
s=s.replace(needle, '<Input label="اسم المحاضر" value={form.speakerName} onChange={value => field("speakerName", value)} placeholder="اكتب أو غيّر اسم المحاضر"/>'+needle,1)
needle2='{kind === "articles" && <Input label="اسم الكاتب" value={form.author} onChange={value => field("author", value)}/>}'
s=s.replace(needle2, needle2+' {kind === "courses" && <Input label="اسم المحاضر" value={form.speakerName} onChange={value => field("speakerName", value)} placeholder="اكتب أو غيّر اسم المحاضر"/>}',1)
# Existing course field grid is fine; speaker input now sits before it.
p.write_text(s)
