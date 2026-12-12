from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminControls.tsx')
s=p.read_text()
old='<div><div className="mb-7"><h1 className="font-serif text-3xl sm:text-4xl">تحكم مستقل في واجهة الموقع</h1><p className="mt-2 text-sm leading-7 text-[#71837a]">عدّل أسماء الأقسام، أزرارها وروابطها وترتيبها، وأضف أزرارًا إضافية دون الرجوع إلى الكود.</p></div>'
new='<div><div className="mb-7"><h1 className="font-serif text-3xl sm:text-4xl">تحكم مستقل في واجهة الموقع</h1><p className="mt-2 text-sm leading-7 text-[#71837a]">تحكم كامل في الأقسام والأزرار والقائمة والصفحات والنصوص. الأسئلة الشائعة لها محرر مستقل في أسفل الصفحة.</p><nav className="mt-5 flex flex-wrap gap-2 rounded-2xl bg-[#edf3ed] p-2 dark:bg-white/5"><a href="#site-sections" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1d6b5c]">الأقسام والأزرار</a><a href="#site-menu" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1d6b5c]">القائمة والروابط</a><a href="#site-pages" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1d6b5c]">الصفحات والنصوص</a><a href="#site-faq" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1d6b5c]">الأسئلة الشائعة</a></nav></div><div id="site-sections">'
if old not in s: raise SystemExit('header target missing')
s=s.replace(old,new,1)
s=s.replace('</div><MenuManager/><StaticPagesManager/><FaqManager/></div>; }','</div><div id="site-menu"><MenuManager/></div><div id="site-pages"><StaticPagesManager/></div><div id="site-faq"><FaqManager/></div></div>; }',1)
p.write_text(s)
print('updated')
