from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminControls.tsx')
s=p.read_text()
old='''const value = rows.find(item => item.settingKey === "books_items")?.settingValue; setCopy({ badge: get("library_books_badge", "مكتبة مداد"), title: get("library_books_title", "كتب وملفات نافعة"), subtitle: get("library_books_subtitle", "مساحة للكتب والملفات المصاحبة للمسارات."), label: get("library_books_label", "إصدار مداد"), download: get("library_books_download", "تحميل الكتاب"), unavailable: get("library_books_unavailable", "سيُضاف الملف قريبًا") }); try { const parsed = value === undefined ? [] : JSON.parse(value); setBooks(Array.isArray(parsed) ? parsed : []); } catch { setBooks([]); }'''
new='''const value = rows.find(item => item.settingKey === "books_items")?.settingValue; const storedCopy = rows.find(item => item.settingKey === "library_books_copy")?.settingValue; const fallbackCopy = { badge: get("library_books_badge", "مكتبة مداد"), title: get("library_books_title", "كتب وملفات نافعة"), subtitle: get("library_books_subtitle", "مساحة للكتب والملفات المصاحبة للمسارات."), label: get("library_books_label", "إصدار مداد"), download: get("library_books_download", "تحميل الكتاب"), unavailable: get("library_books_unavailable", "سيُضاف الملف قريبًا") }; try { const parsed = value === undefined ? [] : JSON.parse(value); const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : []; setBooks(items); if (!Array.isArray(parsed) && parsed?.copy) setCopy({ ...fallbackCopy, ...parsed.copy }); else if (storedCopy) setCopy({ ...fallbackCopy, ...JSON.parse(storedCopy) }); else setCopy(fallbackCopy); } catch { setBooks([]); setCopy(fallbackCopy); }'''
if old not in s: raise SystemExit('books loading block missing')
s=s.replace(old,new,1)
old2='const saveBooks = () => { Object.entries(copy).forEach(([key, value]) => save.mutate({ key: `library_books_${key}`, value })); save.mutate({ key: "books_items", value: JSON.stringify(books) }); toast.success("تم حفظ نصوص وكتب المكتبة"); };'
new2='const saveBooks = () => { save.mutate({ key: "books_items", value: JSON.stringify({ items: books, copy }) }); toast.success("تم حفظ نصوص وكتب المكتبة"); };'
if old2 not in s: raise SystemExit('books save block missing')
s=s.replace(old2,new2,1)
p.write_text(s)

p=Path('/home/ubuntu/medad-platform/client/src/pages/CommunityPages.tsx')
s=p.read_text()
old='''let managedBooks: Array<{ title: string; author: string; description: string; fileUrl?: string }> = []; try { const parsed = settings.books_items ? JSON.parse(settings.books_items) : []; managedBooks = Array.isArray(parsed) ? parsed : []; } catch { managedBooks = []; } const visibleBooks = typeof settings.books_items === "string" ? managedBooks.map((book, index) => ({ ...book, color: ["from-[#153e35] to-[#3b7b69]", "from-[#b18c47] to-[#e6c981]", "from-[#496c87] to-[#a7c2d6]"][index % 3] })) : books;'''
new='''let managedBooks: Array<{ title: string; author: string; description: string; fileUrl?: string }> = []; let managedCopy: Record<string, string> = {}; try { const parsed = settings.books_items ? JSON.parse(settings.books_items) : []; managedBooks = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : []; managedCopy = !Array.isArray(parsed) && parsed?.copy ? parsed.copy : {}; } catch { managedBooks = []; } const visibleBooks = typeof settings.books_items === "string" && managedBooks.length ? managedBooks.map((book, index) => ({ ...book, color: ["from-[#153e35] to-[#3b7b69]", "from-[#b18c47] to-[#e6c981]", "from-[#496c87] to-[#a7c2d6]"][index % 3] })) : books;'''
if old not in s: raise SystemExit('books display block missing')
s=s.replace(old,new,1)
s=s.replace('settings.library_books_badge || "مكتبة مداد"', 'managedCopy.badge || settings.library_books_badge || "مكتبة مداد"', 1)
s=s.replace('settings.library_books_title || "كتب وملفات نافعة"', 'managedCopy.title || settings.library_books_title || "كتب وملفات نافعة"', 1)
s=s.replace('settings.library_books_subtitle || "مساحة للكتب والملفات المصاحبة للمسارات."', 'managedCopy.subtitle || settings.library_books_subtitle || "مساحة للكتب والملفات المصاحبة للمسارات."', 1)
s=s.replace('settings.library_books_label || "إصدار مداد"', 'managedCopy.label || settings.library_books_label || "إصدار مداد"', 1)
s=s.replace('settings.library_books_download || "تحميل الكتاب"', 'managedCopy.download || settings.library_books_download || "تحميل الكتاب"', 1)
s=s.replace('settings.library_books_unavailable || "سيُضاف الملف قريبًا"', 'managedCopy.unavailable || settings.library_books_unavailable || "سيُضاف الملف قريبًا"', 1)
p.write_text(s)
print('save repaired')
