from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/AdminStudents.tsx')
text = path.read_text()
old = 'create.mutate({ email: form.email, name: form.name, age: form.age ? Number(form.age) : undefined, nationality: form.nationality || undefined, country: form.country || undefined })'
new = 'create.mutate({ email: form.email, name: form.name, certificateName: form.certificateName || undefined, age: form.age ? Number(form.age) : undefined, nationality: form.nationality || undefined, country: form.country || undefined })'
if old not in text:
    raise SystemExit('admin create target not found')
path.write_text(text.replace(old, new, 1))
