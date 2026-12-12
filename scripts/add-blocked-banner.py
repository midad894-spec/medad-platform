from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
needle='return <SiteLayout><section className="container py-12 sm:py-16"><div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">'
replacement='return <SiteLayout><section className="container py-12 sm:py-16">{data.enrollment?.status === "blocked" && <div className="mb-6 rounded-2xl border-r-4 border-[#a14c40] bg-[#f7dfda] p-5 text-sm leading-7 text-[#7f3c34]"><b className="block text-base">تم إيقاف إكمال الدورة</b><span>{data.enrollment.blockReason || "راجع الإدارة لمعرفة التفاصيل والسماح بالعودة."}</span></div>}<div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">'
if needle not in s: raise SystemExit('course header marker not found')
p.write_text(s.replace(needle, replacement, 1))
