from pathlib import Path
p=Path('/home/ubuntu/medad-platform/server/db.ts')
s=p.read_text()
s=s.replace('name: student.name || (student.phone ? `طالب ${student.phone}` : `طالب رقم ${student.userId}`), completedLessons:', 'name: student.name || (student.phone ? `طالب ${student.phone}` : `طالب رقم ${student.userId}`), email: student.email || "البريد غير مسجل", phone: student.phone || "الهاتف غير مسجل", completedLessons:', 1)
needle='}))); }\nexport async function updateExam'
if needle in s:
    s=s.replace(needle, '}))).then(items => items.map(item => ({ ...item, attempts: item.attempts.map(attempt => ({ ...attempt, studentName: attempt.studentName || (attempt.phone ? `طالب ${attempt.phone}` : `طالب رقم ${attempt.userId}`), email: attempt.email || "البريد غير مسجل", phone: attempt.phone || "الهاتف غير مسجل" })) }))); }\nexport async function updateExam', 1)
p.write_text(s)
