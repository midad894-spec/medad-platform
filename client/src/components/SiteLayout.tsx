import { Link, useLocation } from "wouter";
import { Download, Menu, Moon, Search, Sun, X } from "lucide-react";
import { CSSProperties, ReactNode, useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/_core/hooks/useAuth";

export function settingsMap(settings: Array<{ settingKey: string; settingValue: string }> | undefined) {
  return (settings ?? []).reduce<Record<string, string>>((map, item) => { map[item.settingKey] = item.settingValue; return map; }, {});
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  const { data } = trpc.site.config.useQuery();
  const settings = useMemo(() => settingsMap(data?.settings), [data?.settings]);
  const menu = (data?.menu ?? []).filter(item => item.visible);
  const [, setLocation] = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "editor";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true;
    setIsInstalled(standalone);
    const capture = (event: Event) => { event.preventDefault(); setInstallEvent(event); };
    const installed = () => { setIsInstalled(true); setInstallEvent(null); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("beforeinstallprompt", capture); window.removeEventListener("appinstalled", installed); };
  }, []);
  const installApp = async () => {
    if (isInstalled) return;
    if (installEvent?.prompt) {
      await installEvent.prompt();
      setInstallEvent(null);
      return;
    }
    window.alert("لتثبيت مداد: افتح قائمة المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».");
  };
  const runSearch = () => { if (term.trim()) setLocation(`/search?q=${encodeURIComponent(term.trim())}`); setSearchOpen(false); };

  return (
    <div dir="rtl" style={{ "--brand": settings.primaryColor ?? "#1d6b5c", "--accent-brand": settings.accentColor ?? "#caa663" } as CSSProperties} className="min-h-screen bg-[#faf8f3] text-[#17352e] transition-colors dark:bg-[#0e211e] dark:text-[#f5f1e8]">
      <header className="sticky top-0 z-40 border-b border-[#d9d3c6]/70 bg-[#faf8f3]/90 backdrop-blur-lg dark:border-white/10 dark:bg-[#0e211e]/90">
        <div className="container flex h-20 items-center justify-between gap-3">
          <Link href="/" className="group flex items-center gap-3 no-underline">
            <span className="brand-bg grid h-11 w-11 place-items-center rounded-2xl text-2xl font-bold text-white shadow-lg shadow-[#1d6b5c]/20 transition-transform duration-200 group-hover:-rotate-6">م</span>
            <span className="leading-tight"><b className="block font-serif text-xl tracking-tight">{settings.siteName ?? "مداد"}</b><small className="text-[10px] tracking-[0.16em] text-[#b18c47]">{settings.siteTagline ?? "يسري بنور اليقين"}</small></span>
          </Link>
          <nav className="hidden items-center gap-5 lg:flex">
            {menu.map(item => <Link key={item.id} href={item.href} className="text-sm font-medium text-[#456158] transition-colors hover:text-[#c0954c] dark:text-[#dce8e2]">{item.label}</Link>)}
          </nav>
          <div className="flex items-center gap-1">
            {!isInstalled && <button onClick={() => void installApp()} className="hidden items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-[#1d6b5c] hover:bg-[#e8f0ea] sm:inline-flex"><Download size={15}/> تثبيت التطبيق</button>}
            {canManage && <Link href="/admin" className="hidden rounded-xl px-3 py-2 text-xs font-bold text-[#9a753b] hover:bg-[#f4eedf] sm:inline-flex">الإدارة</Link>}
            {user ? <><Link href="/learn" className="hidden rounded-xl px-3 py-2 text-xs font-bold text-[#1d6b5c] hover:bg-[#e8f0ea] sm:inline-flex">لوحتي التعليمية</Link><button onClick={() => void logout()} className="hidden rounded-xl px-3 py-2 text-xs font-bold text-[#a14c40] hover:bg-[#f8e9e6] sm:inline-flex">تسجيل الخروج</button></> : <Link href="/account" className="hidden rounded-xl px-3 py-2 text-xs font-bold text-[#1d6b5c] hover:bg-[#e8f0ea] sm:inline-flex">دخول الطالب</Link>}
            <button onClick={() => setSearchOpen(true)} aria-label="فتح البحث" className="grid h-10 w-10 place-items-center rounded-xl transition hover:bg-[#e8e3d8] dark:hover:bg-white/10"><Search size={19} /></button>
            <button onClick={toggleTheme} aria-label="تبديل المظهر" className="grid h-10 w-10 place-items-center rounded-xl transition hover:bg-[#e8e3d8] dark:hover:bg-white/10">{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button onClick={() => setDrawerOpen(true)} aria-label="فتح القائمة" className="grid h-10 w-10 place-items-center rounded-xl lg:hidden transition hover:bg-[#e8e3d8] dark:hover:bg-white/10"><Menu size={21} /></button>
          </div>
        </div>
      </header>
      {searchOpen && <div className="fixed inset-0 z-50 grid place-items-start bg-[#112720]/55 p-5 pt-28 backdrop-blur-sm" onClick={() => setSearchOpen(false)}>
        <div className="w-full max-w-xl rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#15312b]" onClick={e => e.stopPropagation()}>
          <form onSubmit={e => { e.preventDefault(); runSearch(); }} className="flex items-center gap-2">
            <Search className="text-[#b18c47]" size={20} /><input autoFocus value={term} onChange={e => setTerm(e.target.value)} placeholder="ابحث في مداد..." className="min-w-0 flex-1 bg-transparent px-2 py-3 text-right outline-none placeholder:text-[#83978f]" />
            <button type="button" onClick={() => setSearchOpen(false)} className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"><X size={19} /></button>
          </form>
        </div>
      </div>}
      {drawerOpen && <div className="fixed inset-0 z-50 bg-[#0e211e]/45 lg:hidden" onClick={() => setDrawerOpen(false)}>
        <aside className="mr-auto h-full w-[min(85vw,360px)] bg-[#fbfaf6] p-6 shadow-2xl dark:bg-[#15312b]" onClick={e => e.stopPropagation()}>
          <div className="mb-10 flex items-center justify-between"><b className="font-serif text-2xl">{settings.siteName ?? "مداد"}</b><button onClick={() => setDrawerOpen(false)} className="rounded-xl p-2 hover:bg-black/5"><X /></button></div>
          <div className="flex flex-col gap-2">{menu.map(item => <Link key={item.id} href={item.href} onClick={() => setDrawerOpen(false)} className="rounded-xl px-4 py-3 text-base font-medium hover:bg-[#e7eee9] dark:hover:bg-white/10">{item.label}</Link>)}</div>
          {!isInstalled && <button onClick={() => void installApp()} className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-[#e8f0ea] px-4 py-3 text-center text-sm font-bold text-[#1d6b5c]"><Download size={17}/> تثبيت مداد كتطبيق</button>}
          {canManage && <Link href="/admin" onClick={() => setDrawerOpen(false)} className="mt-3 block rounded-xl border border-[#caa663]/50 px-4 py-3 text-center text-sm font-bold text-[#9a753b]">لوحة الإدارة</Link>}
          {user ? <><Link href="/learn" onClick={() => setDrawerOpen(false)} className="mt-3 block rounded-xl border border-[#caa663]/50 px-4 py-3 text-center text-sm text-[#9a753b]">لوحتي التعليمية</Link><button onClick={() => { setDrawerOpen(false); void logout(); }} className="mt-3 block w-full rounded-xl border border-[#e4b8af] px-4 py-3 text-center text-sm text-[#a14c40]">تسجيل الخروج</button></> : <Link href="/account" onClick={() => setDrawerOpen(false)} className="mt-10 block w-full rounded-xl border border-[#caa663]/50 px-4 py-3 text-center text-sm text-[#9a753b]">دخول الطالب</Link>}
        </aside>
      </div>}
      <main>{children}</main>
      <footer className="mt-20 overflow-hidden bg-[#123c34] text-[#eef4ee]">
        <div className="container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#caa663] text-xl font-bold text-[#17352e]">م</span><b className="font-serif text-2xl">{settings.siteName ?? "مداد"}</b></div><p className="max-w-sm text-sm leading-7 text-[#c8d8d0]">{settings.siteDescription ?? "منصة علمية هادئة تُعين على طلب العلم النافع وبناء اليقين."}</p></div>
          <div><h3 className="mb-4 font-serif text-lg text-[#e8c988]">روابط المنصة</h3><div className="grid gap-2">{menu.slice(0, 5).map(item => <Link key={item.id} href={item.href} className="text-sm text-[#c8d8d0] hover:text-white">{item.label}</Link>)}</div></div>
          <div><h3 className="mb-4 font-serif text-lg text-[#e8c988]">{settings.footerFollowTitle ?? "تابع مداد"}</h3><p className="mb-4 text-sm leading-6 text-[#c8d8d0]">{settings.footerFollowText ?? "كن قريبًا من جديد المحاضرات والدورات والمقالات."}</p><div className="flex flex-wrap gap-2">{(data?.links ?? []).map(link => <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="rounded-lg bg-white/10 px-3 py-2 text-xs hover:bg-white/20">{link.label}</a>)}</div></div>
        </div>
        <div className="border-t border-white/10"><div className="container flex flex-col gap-3 py-5 text-xs text-[#a9beb5] sm:flex-row sm:items-center sm:justify-between"><span>{settings.copyright ?? "© مداد — جميع الحقوق محفوظة"}</span><span><Link href="/privacy">الخصوصية</Link> · <Link href="/terms">الشروط</Link></span></div></div>
      </footer>
    </div>
  );
}
