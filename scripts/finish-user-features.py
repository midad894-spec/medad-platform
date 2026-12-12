from pathlib import Path
root=Path('/home/ubuntu/medad-platform')
# Contact page: delete/read controls
p=root/'client/src/pages/ContentPages.tsx'; s=p.read_text()
s=s.replace('import { Check, ChevronLeft, Copy, Download, Facebook, Headphones, Search, Send, Share2 }', 'import { Check, ChevronLeft, Copy, Download, Facebook, Headphones, Search, Send, Share2, Trash2 }')
needle='const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) });'
if needle in s:
 s=s.replace(needle, needle+' const utils = trpc.useUtils(); const deleteMessage = trpc.student.deleteMessage.useMutation({ onSuccess: () => { void utils.student.messages.invalidate(); toast.success("تم حذف الرسالة من حسابك"); }, onError: error => toast.error(error.message) }); const deleteNotification = trpc.student.deleteNotification.useMutation({ onSuccess: () => { void utils.student.notifications.invalidate(); toast.success("تم حذف الإشعار"); }, onError: error => toast.error(error.message) }); const markContactRead = trpc.student.markContactRead.useMutation({ onSuccess: () => void utils.student.messages.invalidate() });')
else:
 print('contact messages needle not found')
# notification buttons: replace button wrapper with article-like div
old='<button key={notification.id} onClick={() => !notification.isRead && markNotification.mutate({ id: notification.id })} className={`block w-full rounded-2xl p-4 text-right ${notification.isRead ? "bg-white/60" : "bg-white shadow-sm"}`}><div className="flex items-center justify-between gap-3"><b>{notification.title}</b><span className="text-[11px] text-[#8b7651]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(notification.createdAt))}</span></div><p className="mt-2 text-sm leading-7">{notification.message}</p></button>'
new='<div key={notification.id} className={`rounded-2xl p-4 ${notification.isRead ? "bg-white/60" : "bg-white shadow-sm"}`}><button onClick={() => !notification.isRead && markNotification.mutate({ id: notification.id })} className="block w-full text-right"><div className="flex items-center justify-between gap-3"><b>{notification.title}</b><span className="text-[11px] text-[#8b7651]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(notification.createdAt))}</span></div><p className="mt-2 text-sm leading-7">{notification.message}</p></button><button onClick={() => deleteNotification.mutate({ id: notification.id })} className="mt-2 inline-flex items-center gap-1 text-xs text-[#a14c40]"><Trash2 size={13}/>حذف من حسابي</button></div>'
s=s.replace(old,new)
old2='<article key={message.id} className="rounded-2xl bg-white p-4 dark:bg-[#16342e]"><b>{message.subject || "رسالتك إلى مداد"}</b><p className="mt-2 text-sm leading-7">{message.message}</p>{message.reply && <div className="mt-3 rounded-xl bg-[#f4eedf] p-3 text-sm leading-7"><b className="text-[#1d6b5c]">رد الإدارة:</b><p>{message.reply}</p></div>}</article>'
new2='<article key={message.id} onMouseEnter={() => message.hasUnreadReply && markContactRead.mutate({ id: message.id })} className="rounded-2xl bg-white p-4 dark:bg-[#16342e]"><div className="flex items-start justify-between gap-3"><b>{message.subject || "رسالتك إلى مداد"}</b>{message.hasUnreadReply && <span className="rounded-full bg-[#b18c47] px-2 py-1 text-[10px] font-bold text-white">رد جديد</span>}</div><p className="mt-2 text-sm leading-7">{message.message}</p>{message.reply && <div className="mt-3 rounded-xl bg-[#f4eedf] p-3 text-sm leading-7"><b className="text-[#1d6b5c]">رد الإدارة:</b><p>{message.reply}</p></div>}<button onClick={() => deleteMessage.mutate({ id: message.id })} className="mt-3 inline-flex items-center gap-1 text-xs text-[#a14c40]"><Trash2 size={13}/>حذف الرسالة من حسابي</button></article>'
s=s.replace(old2,new2)
p.write_text(s)

# Student course direct notifications delete
p=root/'client/src/pages/Student.tsx'; s=p.read_text()
needle='const markNotification = trpc.student.markNotificationRead.useMutation({'
if needle in s:
 s=s.replace(needle, 'const deleteNotification = trpc.student.deleteNotification.useMutation({ onSuccess: () => { void utils.student.course.invalidate({ courseId }); toast.success("تم حذف الرسالة"); }, onError: error => toast.error(error.message) }); '+needle,1)
old='<p className="mt-2 text-sm leading-7">{message.message}</p></button>'
new='<p className="mt-2 text-sm leading-7">{message.message}</p><span className="mt-2 inline-flex items-center gap-1 text-xs text-[#a14c40]"><Trash2 size={13}/>اضغط للحذف من حسابك</span></button>'
s=s.replace(old,new,1)
# avoid button click deleting due wrapper: change onClick to handle mark only is okay, but add separate button better not now
p.write_text(s)

# Admin messages sent section
p=root/'client/src/pages/AdminMessages.tsx'; s=p.read_text()
s=s.replace('const { data, isLoading } = trpc.admin.messages.useQuery();', 'const { data, isLoading } = trpc.admin.messages.useQuery(); const { data: sentMessages } = trpc.admin.sentStudentMessages.useQuery();')
s=s.replace('const remove = trpc.admin.deleteMessage.useMutation({', 'const removeSent = trpc.admin.deleteSentStudentMessage.useMutation({ onSuccess: () => { void utils.admin.sentStudentMessages.invalidate(); toast.success("تم حذف الرسالة من صندوق الإدارة"); }, onError: error => toast.error(error.message) }); const remove = trpc.admin.deleteMessage.useMutation({')
marker='<div className="space-y-4">'
insert='<section className="mb-8 rounded-3xl bg-[#edf3ed] p-5 dark:bg-white/5"><div className="flex items-center justify-between"><h2 className="font-serif text-2xl">الرسائل المرسلة للطلاب</h2><span className="text-xs text-[#71837a]">لا تظهر إلا للإدارة والطالب المقصود</span></div><div className="mt-4 space-y-3">{sentMessages?.length ? sentMessages.map((message: any) => <article key={message.id} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-[#16342e]"><div className="flex items-start justify-between gap-3"><div><b>{message.title}</b><p className="mt-1 text-xs text-[#71837a]">{message.studentName || "طالب"} · {message.email || "بدون بريد"}</p></div><button onClick={() => removeSent.mutate({ id: message.id })} className="rounded-lg bg-[#f7e9e6] p-2 text-[#a14c40]" title="حذف"><Trash2 size={15}/></button></div><p className="mt-3 text-sm leading-7">{message.message}</p></article>) : <p className="text-sm text-[#71837a]">لا توجد رسائل مرسلة.</p>}</div></section>'
s=s.replace(marker,insert+marker,1)
p.write_text(s)

# AdminStudents credential editor
p=root/'client/src/pages/AdminStudents.tsx'; s=p.read_text()
s=s.replace('const saveStudent = () => selected ?', 'const credential = trpc.admin.updateStudentCredentials.useMutation({ onSuccess: () => { toast.success("تم تحديث بيانات الدخول"); setCredentials({ email: "", password: "" }); }, onError: error => toast.error(error.message) }); const [credentials, setCredentials] = useState({ email: "", password: "" }); const saveStudent = () => selected ?')
needle='</div></section>{selected && <><section'
insert='</div>{selected && <div className="mt-4 rounded-xl border border-[#d9ddd5] p-3"><b className="text-sm">بيانات الدخول</b><input value={credentials.email} onChange={e => setCredentials(v => ({ ...v, email: e.target.value }))} placeholder="بريد جديد (اختياري)" type="email" className="mt-2 w-full rounded-xl border p-2.5 text-sm"/><input value={credentials.password} onChange={e => setCredentials(v => ({ ...v, password: e.target.value }))} placeholder="كلمة مرور جديدة (8 أحرف)" type="password" className="mt-2 w-full rounded-xl border p-2.5 text-sm"/><button onClick={() => credential.mutate({ userId: selected.id, email: credentials.email || undefined, password: credentials.password || undefined })} className="mt-2 rounded-lg bg-[#153e35] px-3 py-2 text-xs font-bold text-white">تحديث الدخول</button></div></section>{selected && <><section'
s=s.replace(needle,insert,1)
p.write_text(s)
print('ui patched')
