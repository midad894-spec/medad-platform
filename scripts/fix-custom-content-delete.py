from pathlib import Path

# Stop deleted menu entries from being recreated on every public site read.
p = Path('/home/ubuntu/medad-platform/server/db.ts')
s = p.read_text()
old = '''  if (!menuSeedPromise) menuSeedPromise = (async () => { const extended = [{ label: "الكتب", href: "/books", sortOrder: 7 }, { label: "دراسة تفاعلية", href: "/study", sortOrder: 8 }, { label: "آراء المستفيدين", href: "/reviews", sortOrder: 9 }, { label: "الأسئلة", href: "/questions", sortOrder: 10 }]; for (const item of extended) { const existing = await db.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.href, item.href)).limit(1); if (!existing.length) await db.insert(menuItems).values({ ...item, visible: true }); } })();
  await menuSeedPromise;
'''
if old not in s:
    raise SystemExit('menu reseed block not found')
s = s.replace(old, '''  // Menu items are seeded only during the first database seed above. Do not
  // recreate deleted items here: deletion is an intentional admin choice.
''', 1)
p.write_text(s)

# Preserve an intentionally empty FAQ list in both admin and public UI.
for filename in ['client/src/pages/AdminControls.tsx', 'client/src/pages/CommunityPages.tsx']:
    p = Path('/home/ubuntu/medad-platform') / filename
    s = p.read_text()
    if filename.endswith('AdminControls.tsx'):
        old = 'useEffect(() => setRows(data?.length ? data : [{ question: "كيف أبدأ في مداد؟", answer: "ابدأ من المحاضرات أو اختر دورة وأنشئ حسابًا لحفظ تقدمك." }]), [data]);'
        new = 'useEffect(() => { if (data !== undefined) setRows(data); }, [data]);'
    else:
        old = 'const visibleQuestions = data?.length ? data : questions.map(([question, answer]) => ({ question, answer }));'
        new = 'const visibleQuestions = data === undefined ? questions.map(([question, answer]) => ({ question, answer })) : data;'
    if old not in s:
        raise SystemExit(f'FAQ fallback block not found in {filename}')
    p.write_text(s.replace(old, new, 1))
print('custom content deletion fixed')
