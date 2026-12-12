from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
s=p.read_text().replace('author: "", status:', 'author: "", speakerName: "", status:', 1)
p.write_text(s)
