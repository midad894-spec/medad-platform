from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
text = path.read_text()
old = '</div><div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">'
new = '</div><CourseCalendar lessons={lessons.map((lesson: any) => ({ ...lesson, assignments: assignmentFor(lesson.id) }))} onSelect={id => document.getElementById(`lesson-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}/><div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">'
if old not in text:
    raise SystemExit('calendar placement marker not found')
text = text.replace(old, new, 1)
text = text.replace('<div key={lesson.id} className={`rounded-2xl border-2', '<div id={`lesson-${lesson.id}`} key={lesson.id} className={`rounded-2xl border-2', 1)
path.write_text(text)
