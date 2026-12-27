# python naik.py lama baru "Judul" MINOR "ringkas changelog" — dari akar worktree
import datetime, re, sys
a,b,judul,bump,ringkas=sys.argv[1:6]; D = datetime.date.today().isoformat()
# Satu judul yang salah menghentikan pembuatan GitHub Release untuk semua versi
judulnya=open(f'docs/version/release/{b}.md',encoding='utf8').readline().strip()
assert re.fullmatch(rf'# Release v{re.escape(b)} — .+',judulnya),f'Judul catatan rilis harus "# Release v{b} — ...", bukan: {judulnya}'
def ed(p,f):
    s=open(p,encoding='utf8',newline='').read(); c='\r\n' in s; t=f(s.replace('\r\n','\n')); assert t!=s.replace('\r\n','\n'),p
    open(p,'w',encoding='utf8',newline='').write(t.replace('\n','\r\n') if c else t)
ed('docs/version/versions.md',lambda s:s.replace(f'**Current version:** `{a}`',f'**Current version:** `{b}`').replace('| 1 | **Current** |','| 1 |  |',1).replace(f'| [`{a}`]',f'| [`{b}`](./release/{b}.md) | {D} | {judul} | {bump} | 1 | **Current** |\n| [`{a}`]',1))
ed('docs/version/changelogs/CHANGELOG.md',lambda s:s.replace(f'## [{a}]',f'## [{b}] - {D}\n\n{ringkas} Detail: [release/{b}.md](../release/{b}.md).\n\n## [{a}]',1))
for p in('package.json','docs/openapi.json'): ed(p,lambda s:s.replace(f'"version": "{a}"',f'"version": "{b}"',1))
ed('package-lock.json',lambda s:s.replace(f'"version": "{a}"',f'"version": "{b}"',2))
ed('AGENTS.md',lambda s:s.replace(f'`{a}`',f'`{b}`'))
