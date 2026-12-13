import { Award, ArrowLeft, Download, FileBadge, LockKeyhole } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import SiteLayout from "@/components/SiteLayout";
import { trpc } from "@/lib/trpc";

function issuedDate(value: Date | string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("ar", { dateStyle: "long" }).format(date);
}

export default function StudentCertificatesPage() {
  const { user, loading } = useAuth();
  const { data, isLoading, error } = trpc.student.certificates.useQuery(undefined, { enabled: Boolean(user) });
  const { data: statuses, isLoading: statusesLoading } = trpc.student.certificateStatuses.useQuery(undefined, { enabled: Boolean(user) });

  if (loading || (user && (isLoading || statusesLoading))) return <SiteLayout><main className="container py-16"><div className="h-48 animate-pulse rounded-3xl bg-[#e8eee8] dark:bg-white/10"/></main></SiteLayout>;
  if (!user) return <SiteLayout><main dir="rtl" className="container grid min-h-[55vh] place-items-center py-16"><div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-lg dark:bg-[#16342e]"><LockKeyhole className="mx-auto text-[#b18c47]" size={34}/><h1 className="mt-4 font-serif text-2xl">شهاداتك محفوظة في حسابك</h1><p className="mt-2 text-sm leading-7 text-[#71837a]">سجّل الدخول للاطلاع على شهادات الدورات التي أتممتها.</p><Link href="/account" className="mt-5 inline-flex rounded-xl bg-[#1d6b5c] px-5 py-3 text-sm font-bold text-white">تسجيل الدخول</Link></div></main></SiteLayout>;

  return <SiteLayout><main dir="rtl" className="container py-12 sm:py-16">
    <Link href="/learn" className="inline-flex items-center gap-2 text-sm text-[#6b8076] hover:text-[#1d6b5c]"><ArrowLeft size={16}/>العودة إلى مساحتي التعليمية</Link>
    <header className="mt-7 flex items-center gap-4"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#e7f0ea] text-[#1d6b5c] dark:bg-white/10 dark:text-[#e7c77d]"><Award size={29}/></span><div><p className="text-xs font-bold tracking-widest text-[#b18c47]">إنجازاتك التعليمية</p><h1 className="mt-1 font-serif text-3xl sm:text-4xl">شهاداتي</h1><p className="mt-2 text-sm text-[#71837a] dark:text-[#bdccc5]">تجد هنا الشهادات الصادرة لحسابك في منصة مِداد.</p></div></header>
    {statuses?.length ? <section className="mt-8"><h2 className="font-serif text-2xl">متابعة استحقاق الشهادات</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{statuses.map((item:any)=><article key={item.courseId} className="rounded-2xl border border-[#e4e8e1] bg-white p-5 dark:border-white/10 dark:bg-[#16342e]"><div className="flex items-start justify-between gap-3"><h3 className="font-serif text-lg">{item.courseTitle}</h3><span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${item.status==="issued"?"bg-[#e4f1e8] text-[#246944]":item.status==="eligible"?"bg-[#f4eedf] text-[#8d6d2f]":"bg-[#edf1ed] text-[#60766c]"}`}>{item.status==="issued"?"صدرت":item.status==="eligible"?"مستحق":item.status==="awaiting_manual"?"قيد المراجعة":item.status==="not_enrolled"?"غير مسجل":"قيد الإنجاز"}</span></div><div className="mt-4 flex items-center justify-between text-xs text-[#71837a]"><span>إتمام الدروس</span><span>{item.completedLessons} / {item.totalLessons}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e8eee8]"><div className="h-full rounded-full bg-[#caa663]" style={{width:`${item.progress}%`}}/></div>{item.reasons?.length>0&&<ul className="mt-3 list-inside list-disc space-y-1 text-xs leading-6 text-[#71837a]">{item.reasons.map((reason:string,index:number)=><li key={index}>{reason}</li>)}</ul>}{item.status==="eligible"&&<p className="mt-3 text-xs text-[#8d6d2f]">اكتملت الشروط، لكن إنشاء ملف الشهادة التلقائي لم يُفعّل بعد.</p>}</article>)}</div></section>:null}
    {error ? <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">تعذر تحميل الشهادات الآن. حاول تحديث الصفحة.</div> : data?.length ? <section className="mt-9 grid gap-4 md:grid-cols-2">
      {data.map(certificate => <article key={certificate.id} className="rounded-3xl border border-[#e4e8e1] bg-white p-6 shadow-[0_8px_30px_rgba(23,53,46,.06)] dark:border-white/10 dark:bg-[#16342e]">
        <div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#f5efdf] text-[#a27b39]"><FileBadge size={24}/></span><div className="min-w-0 flex-1"><p className="text-xs text-[#9a7a43]">شهادة إتمام دورة</p><h2 className="mt-1 font-serif text-xl">{certificate.courseTitle}</h2><p className="mt-2 text-sm text-[#71837a] dark:text-[#bdccc5]">{certificate.title}</p></div></div>
        <div className="mt-5 border-t border-dashed border-[#dce3dc] pt-4 text-sm"><p className="text-[#71837a]">الاسم على الشهادة</p><p className="mt-1 font-semibold">{certificate.displayName || user.name || "طالب مِداد"}</p><p className="mt-3 text-xs text-[#71837a]">تاريخ الإصدار: {issuedDate(certificate.issuedAt)}</p></div>
        {certificate.fileUrl ? <a href={certificate.fileUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1d6b5c] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#155548]"><Download size={17}/>عرض الشهادة وتنزيلها</a> : <p className="mt-5 rounded-xl bg-[#f7f4eb] px-4 py-3 text-center text-xs text-[#806b45] dark:bg-white/5">سُجّل إصدار الشهادة، والملف غير مرفق حاليًّا.</p>}
        {certificate.verificationToken && <a href={`/verify-certificate/${certificate.verificationToken}`} className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-[#dce5dc] px-4 py-3 text-sm font-bold text-[#1d6b5c] dark:border-white/10 dark:text-[#e7c77d]">التحقق من صحة الشهادة · {certificate.serialNumber}</a>}
      </article>)}
    </section> : <section className="mt-9 rounded-3xl border border-dashed border-[#cbd6ce] bg-white/70 px-6 py-14 text-center dark:border-white/15 dark:bg-white/[.03]"><Award className="mx-auto text-[#b18c47]" size={38}/><h2 className="mt-4 font-serif text-2xl">لا توجد شهادات صادرة بعد</h2><p className="mx-auto mt-2 max-w-md text-sm leading-7 text-[#71837a] dark:text-[#bdccc5]">عندما تصدر لك شهادة عن إحدى الدورات، ستظهر هنا ويمكنك الرجوع إليها في أي وقت.</p><Link href="/courses" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1d6b5c] px-5 py-3 text-sm font-bold text-white">استكشف الدورات <ArrowLeft size={16}/></Link></section>}
  </main></SiteLayout>;
}
