from pathlib import Path

p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminMessages.tsx')
s=p.read_text()
# apply direct UI if not already applied
if 'sendDirect' not in s:
    import subprocess
    subprocess.run(['python3','scripts/add-direct-message-ui.py'], cwd=Path('/home/ubuntu/medad-platform'), check=True)

p=Path('/home/ubuntu/medad-platform/client/src/pages/ContentPages.tsx')
s=p.read_text()
old='const { user } = useAuth(); const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) });'
new='const { user } = useAuth(); const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) }); const { data: notifications } = trpc.student.notifications.useQuery(undefined, { enabled: Boolean(user) }); const utils = trpc.useUtils(); const markNotification = trpc.student.markNotificationRead.useMutation({ onSuccess: () => { void utils.student.notifications.invalidate(); }, onError: error => toast.error(error.message) });'
if old not in s: raise SystemExit('contact query marker missing')
s=s.replace(old,new,1)
needle='<section className="mt-8 rounded-3xl bg-[#edf3ed] p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">أسئلتك وردود الإدارة</h2>'
insert='''{notifications?.length ? <section className="mt-8 rounded-3xl border border-[#d8c18e]/50 bg-[#fff9e8] p-5 dark:bg-[#2d3a2d]"><div className="flex items-center justify-between gap-3"><h2 className="font-serif text-2xl">إشعارات الإدارة</h2><span className="rounded-full bg-[#b18c47] px-2.5 py-1 text-xs font-bold text-white">{notifications.filter((item: any) => !item.isRead).length} جديد</span></div><div className="mt-4 space-y-3">{notifications.map((notification: any) => <button key={notification.id} onClick={() => !notification.isRead && markNotification.mutate({ id: notification.id })} className={`block w-full rounded-2xl p-4 text-right ${notification.isRead ? "bg-white/60" : "bg-white shadow-sm"}`}><div className="flex items-center justify-between gap-3"><b>{notification.title}</b><span className="text-[11px] text-[#8b7651]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(notification.createdAt))}</span></div><p className="mt-2 text-sm leading-7">{notification.message}</p></button>)}</div></section> : null}<section className="mt-8 rounded-3xl bg-[#edf3ed] p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">أسئلتك وردود الإدارة</h2>'''
if needle not in s: raise SystemExit('contact section marker missing')
s=s.replace(needle,insert,1)
p.write_text(s)

p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
old='const assignments = data?.assignments ?? []; const completed = useMemo'
new='const assignments = data?.assignments ?? []; const markNotification = trpc.student.markNotificationRead.useMutation({ onSuccess: () => { void utils.student.course.invalidate({ courseId }); }, onError: error => toast.error(error.message) }); const completed = useMemo'
if old not in s: raise SystemExit('student declarations marker missing')
s=s.replace(old,new,1)
needle='<CourseCalendar lessons={lessons.map((lesson: any) => ({ ...lesson, assignments: assignmentFor(lesson.id) }))}'
insert='''{data.messages?.length ? <section className="mb-8 rounded-3xl border border-[#d8c18e]/50 bg-[#fff9e8] p-5 shadow-sm dark:bg-[#2d3a2d]"><div className="flex items-center justify-between gap-3"><h2 className="font-serif text-2xl">رسائل خاصة بالمقرر</h2><span className="text-xs text-[#8b7651]">من الإدارة</span></div><div className="mt-4 space-y-3">{data.messages.map((message: any) => <button key={message.id} onClick={() => !message.isRead && markNotification.mutate({ id: message.id })} className={`block w-full rounded-2xl p-4 text-right ${message.isRead ? "bg-white/60" : "bg-white shadow-sm"}`}><div className="flex items-center justify-between gap-3"><b>{message.title}</b><span className="text-[11px] text-[#8b7651]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(message.createdAt))}</span></div><p className="mt-2 text-sm leading-7">{message.message}</p></button>)}</div></section> : null}<CourseCalendar lessons={lessons.map((lesson: any) => ({ ...lesson, assignments: assignmentFor(lesson.id) }))}'''
if needle not in s: raise SystemExit('course calendar marker missing')
s=s.replace(needle,insert,1)
p.write_text(s)
print('updated notifications')
