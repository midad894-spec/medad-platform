from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Admin.tsx')
text = path.read_text()
old = 'useEffect(() => setValues((data ?? []).reduce<Record<string, string>>((all, setting: any) => ({ ...all, [setting.settingKey]: setting.settingValue }), {})), [data]);'
new = 'useEffect(() => { const next: Record<string, string> = {}; (data ?? []).forEach((setting: any) => { next[setting.settingKey] = setting.settingValue; }); setValues(next); }, [data]);'
if old not in text:
    raise SystemExit('target not found')
path.write_text(text.replace(old, new, 1))
