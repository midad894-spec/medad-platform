from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
text = path.read_text()
old = '{course.status === "completed" ? "مكتملة" : "مستمرة"}'
new = '{course.statusLabel || ""}'
if old not in text:
    raise SystemExit("target not found")
path.write_text(text.replace(old, new, 1))
