from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
text = path.read_text()
old = 'kind === "courses" && <Input label="عدد المحاضرات المتوقع" type="number" value={form.lectureCount} onChange={value => field("lectureCount", Number(value))}/>}'
new = 'kind === "courses" && <div className="grid gap-5 sm:grid-cols-2"><Input label="عدد المحاضرات المتوقع" type="number" value={form.lectureCount} onChange={value => field("lectureCount", Number(value))}/><Input label="النص الظاهر على حالة الدورة (اتركه فارغًا لإخفائه)" value={form.statusLabel} onChange={value => field("statusLabel", value)} placeholder="مثال: التسجيل مفتوح"/></div>}'
if old not in text:
    raise SystemExit('course field target not found')
path.write_text(text.replace(old, new, 1))
