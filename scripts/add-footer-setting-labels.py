from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
s=p.read_text()
s=s.replace('copyright: "حقوق النشر", facebook:', 'copyright: "حقوق النشر", footerFollowTitle: "عنوان قسم تابع مداد", footerFollowText: "النص أسفل تابع مداد", facebook:')
p.write_text(s)
