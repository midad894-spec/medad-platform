from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminControls.tsx')
s=p.read_text()
s=s.replace('export default function FaqManager()', 'function FaqManager()', 1)
s=s.replace('function AdminControls()', 'export default function AdminControls()', 1)
needle='</div><div id="site-menu"><MenuManager/></div><div id="site-pages"><StaticPagesManager/></div><div id="site-faq"><FaqManager/></div></div>; }'
if needle not in s: raise SystemExit('wrapper needle missing')
s=s.replace(needle, '</div></div><div id="site-menu"><MenuManager/></div><div id="site-pages"><StaticPagesManager/></div><div id="site-faq"><FaqManager/></div></div>; }', 1)
p.write_text(s)
print('repaired')
