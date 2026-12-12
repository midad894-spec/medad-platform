from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminExams.tsx')
s=p.read_text().replace('{a.studentName || "طالب بلا اسم"}', '{a.studentName || (a.phone ? `طالب ${a.phone}` : `طالب رقم ${a.userId}`)}')
p.write_text(s)
