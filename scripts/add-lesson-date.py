from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
text = path.read_text()
text = text.replace('duration: record?.duration ?? "", sortOrder: record?.sortOrder ?? 0, isPreview', 'duration: record?.duration ?? "", lessonDate: record?.lessonDate ? new Date(record.lessonDate).toISOString().slice(0, 16) : "", sortOrder: record?.sortOrder ?? 0, isPreview', 1)
text = text.replace('duration: form.duration, sortOrder: Number(form.sortOrder), isPreview: form.isPreview', 'duration: form.duration, lessonDate: form.lessonDate ? new Date(form.lessonDate) : null, sortOrder: Number(form.sortOrder), isPreview: form.isPreview', 1)
old = '<Input label="مدة الدرس" value={form.duration} onChange={value => field("duration", value)} placeholder="30:00"/><Input label="الترتيب" type="number" value={form.sortOrder} onChange={value => field("sortOrder", Number(value))}/>'
new = '<Input label="مدة الدرس" value={form.duration} onChange={value => field("duration", value)} placeholder="30:00"/><Input label="تاريخ الدرس في التقويم" type="datetime-local" value={form.lessonDate} onChange={value => field("lessonDate", value)}/><Input label="الترتيب" type="number" value={form.sortOrder} onChange={value => field("sortOrder", Number(value))}/>'
if old not in text:
    raise SystemExit('lesson grid target not found')
path.write_text(text.replace(old, new, 1))
