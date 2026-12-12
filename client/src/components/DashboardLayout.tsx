import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { BarChart3, BookOpen, ClipboardList, FileText, GraduationCap, Home, Layers3, LayoutDashboard, Link2, LogOut, Mail, Menu, Settings, Users, UserRound, X, CheckSquare, Award } from "lucide-react";
import { ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";

const links = [
  { icon: LayoutDashboard, label: "نظرة عامة", href: "/admin" },
  { icon: BookOpen, label: "المحاضرات", href: "/admin/lectures" },
  { icon: GraduationCap, label: "الدورات", href: "/admin/courses" },
  { icon: Layers3, label: "السلاسل", href: "/admin/series" },
  { icon: FileText, label: "المقالات", href: "/admin/articles" },
  { icon: BarChart3, label: "واجهة الموقع", href: "/admin/sections" },
  { icon: Settings, label: "الإعدادات", href: "/admin/settings" },
  { icon: Users, label: "الفريق والصلاحيات", href: "/admin/users" },
  { icon: UserRound, label: "الطلاب والتسجيلات", href: "/admin/students" },
  { icon: ClipboardList, label: "الواجبات والخانات", href: "/admin/assignments" },
  { icon: CheckSquare, label: "الاختبارات والنتائج", href: "/admin/exams" },
  { icon: Award, label: "الشهادات", href: "/admin/certificates" },
  { icon: BarChart3, label: "متابعة الدورات", href: "/admin/course-analytics" },
  { icon: Layers3, label: "مراحل الدورات", href: "/admin/stages" },
  { icon: Link2, label: "الروابط العامة", href: "/admin/links" },
  { icon: Mail, label: "رسائل التواصل", href: "/admin/messages" },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { loading, user, logout } = useAuth(); const [location] = useLocation(); const [open, setOpen] = useState(false);
  if (loading) return <div dir="rtl" className="grid min-h-screen place-items-center bg-[#f8f8f5] text-[#1b473d]"><div className="h-10 w-10 animate-spin rounded-full border-4 border-[#d2b16e] border-t-[#1d6b5c]"/></div>;
  if (!user) return <div dir="rtl" className="grid min-h-screen place-items-center bg-[#f8f8f5] p-5 dark:bg-[#102720]"><div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl dark:bg-[#16342e]"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#1d6b5c] text-2xl font-bold text-white">م</span><h1 className="mt-5 font-serif text-3xl">دخول إدارة مداد</h1><p className="mt-3 text-sm leading-7 text-[#6f8178]">هذه المساحة لفريق مداد فقط. سجّل الدخول بحساب المدير أو المحرر.</p><button onClick={() => startLogin()} className="mt-7 w-full rounded-xl bg-[#1d6b5c] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#155548] active:scale-[.97]">تسجيل الدخول</button><Link href="/" className="mt-4 block text-sm text-[#1d6b5c]">العودة للموقع</Link></div></div>;
  if (user.role !== "admin" && user.role !== "editor") return <div dir="rtl" className="grid min-h-screen place-items-center bg-[#f8f8f5] p-5 dark:bg-[#102720]"><div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl dark:bg-[#16342e]"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f4eedf] text-2xl font-bold text-[#a27938]">م</span><h1 className="mt-5 font-serif text-3xl">المساحة غير متاحة</h1><p className="mt-3 text-sm leading-7 text-[#6f8178]">هذه المساحة مخصصة للمحررين والمديرين. يمكنك متابعة دوراتك من لوحة الطالب.</p><Link href="/learn" className="mt-7 block rounded-xl bg-[#1d6b5c] px-5 py-3.5 text-sm font-bold text-white">لوحتي التعليمية</Link></div></div>;
  const side = <aside className="flex h-full w-72 flex-col bg-[#123c34] p-4 text-[#eaf2ed]"><Link href="/" className="mb-6 flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-white/5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#d1ad68] text-xl font-bold text-[#143b32]">م</span><span><b className="block font-serif text-xl">مداد</b><small className="text-[10px] text-[#d1ad68]">لوحة التحكم</small></span></Link><nav className="flex flex-1 flex-col gap-1">{links.map(link => { const active = location === link.href; return <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${active ? "bg-[#e7c77d] font-bold text-[#153e35]" : "text-[#cbe0d5] hover:bg-white/10 hover:text-white"}`}><link.icon size={18}/>{link.label}</Link>; })}</nav><div className="border-t border-white/10 pt-4"><div className="mb-3 px-3"><p className="truncate text-sm font-medium">{user.name ?? "عضو فريق مداد"}</p><p className="mt-1 text-xs text-[#b9d0c4]">{user.role === "admin" ? "مدير الموقع" : user.role === "editor" ? "محرر" : "حساب زائر"}</p></div><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#cbe0d5] hover:bg-white/10"><LogOut size={18}/>تسجيل الخروج</button></div></aside>;
  return <div dir="rtl" className="min-h-screen bg-[#f6f7f3] text-[#17352e] dark:bg-[#102720] dark:text-[#f5f1e8]"><div className="hidden min-h-screen lg:fixed lg:inset-y-0 lg:right-0 lg:z-20 lg:block">{side}</div><header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#dde1da] bg-[#f6f7f3]/95 px-4 backdrop-blur dark:border-white/10 dark:bg-[#102720]/95 lg:mr-72"><button onClick={() => setOpen(true)} className="rounded-xl p-2 hover:bg-black/5 lg:hidden" aria-label="فتح القائمة"><Menu/></button><div className="hidden items-center gap-2 text-sm text-[#6d837a] sm:flex"><Link href="/" className="flex items-center gap-1 hover:text-[#1d6b5c]"><Home size={15}/>عرض الموقع</Link><span>—</span><span>إدارة المحتوى</span></div><Link href="/" className="text-sm font-medium text-[#1d6b5c] sm:hidden">عرض الموقع</Link><div className="grid h-9 w-9 place-items-center rounded-full bg-[#dbe8df] text-sm font-bold text-[#1d6b5c]">{user.name?.slice(0, 1) ?? "م"}</div></header>{open && <div className="fixed inset-0 z-50 bg-[#0d2b24]/40 lg:hidden" onClick={() => setOpen(false)}><div className="h-full w-72" onClick={e => e.stopPropagation()}>{side}<button onClick={() => setOpen(false)} className="absolute left-3 top-3 rounded-lg bg-white/10 p-2 text-white"><X size={18}/></button></div></div>}<main className="p-4 sm:p-7 lg:mr-72 lg:p-9">{children}</main></div>;
}
