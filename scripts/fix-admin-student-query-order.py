from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminStudents.tsx')
s=p.read_text()
s=s.replace('export default function AdminStudents() { const { data: students } = trpc.admin.students.useQuery(); const { data: enrollments } = trpc.admin.studentEnrollments.useQuery({ userId: selected?.id ?? 0 }, { enabled: Boolean(selected?.id) }); const { data: courses } = trpc.admin.list.useQuery({ kind: "courses" }); const utils = trpc.useUtils(); const [selected, setSelected] = useState<any | null>(null);', 'export default function AdminStudents() { const { data: students } = trpc.admin.students.useQuery(); const { data: courses } = trpc.admin.list.useQuery({ kind: "courses" }); const utils = trpc.useUtils(); const [selected, setSelected] = useState<any | null>(null); const { data: enrollments } = trpc.admin.studentEnrollments.useQuery({ userId: selected?.id ?? 0 }, { enabled: Boolean(selected?.id) });')
p.write_text(s)
