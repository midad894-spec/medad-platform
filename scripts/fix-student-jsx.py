from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
s=s.replace('className="mt-4 w-full"/>}</>}{tasks.length > 0', 'className="mt-4 w-full"/>}</>}</div>{tasks.length > 0')
# The replacement above leaves the inner action div unclosed before the fragment close; close it after the attachment instead.
s=s.replace('{lesson.attachmentUrl && <a href={lesson.attachmentUrl} download className="inline-flex items-center gap-1 rounded-lg bg-white/75 px-3 py-2 text-xs font-bold"><Download size={14}/>المرفق</a>}</div>{activeLesson', '{lesson.attachmentUrl && <a href={lesson.attachmentUrl} download className="inline-flex items-center gap-1 rounded-lg bg-white/75 px-3 py-2 text-xs font-bold"><Download size={14}/>المرفق</a>}{activeLesson')
s=s.replace('className="mt-4 w-full"/>}</>}</div>{tasks.length > 0', 'className="mt-4 w-full"/>}</>}</div>{tasks.length > 0')
p.write_text(s)
