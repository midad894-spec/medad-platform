from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/AdminStudents.tsx')
text = path.read_text()
text = text.replace('courses?.map(course =>', 'courses?.map((course: any) =>')
path.write_text(text)
