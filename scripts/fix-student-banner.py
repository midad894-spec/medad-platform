from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
block='{data.enrollment?.status === "blocked" && <div className="mb-6 rounded-2xl border-r-4 border-[#a14c40] bg-[#f7dfda] p-5 text-sm leading-7 text-[#7f3c34]"><b className="block text-base">تم إيقاف إكمال الدورة</b><span>{data.enrollment.blockReason || "راجع الإدارة لمعرفة التفاصيل والـسماح بالعودة."}</span></div>}'
# exact current text has no diacritic variation; remove by bounds
start=s.find('{data.enrollment?.status === "blocked"')
if start>=0:
    end=s.find('</div>}', start)+7
    s=s[:start]+s[end:]
# locate main course page after its function and replace its primary content start
pos=s.find('export function StudentCoursePage')
needle='return <SiteLayout><section className="container py-10 sm:py-14">'
idx=s.find(needle,pos)
if idx<0: raise SystemExit('course page primary return not found')
insert=needle+'{data.enrollment?.status === "blocked" && <div className="mb-6 rounded-2xl border-r-4 border-[#a14c40] bg-[#f7dfda] p-5 text-sm leading-7 text-[#7f3c34]"><b className="block text-base">تم إيقاف إكمال الدورة</b><span>{data.enrollment.blockReason || "راجع الإدارة للسماح بالعودة."}</span></div>}'
s=s[:idx]+s[idx:].replace(needle,insert,1)
p.write_text(s)
