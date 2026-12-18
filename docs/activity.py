"""Regenerate daily activity for the application revision reviewed in the brief."""
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parent
aliases = {'lurantys': ['Aymen', 'Aymen Nhaila', 'Rum'],
           'Nandee44': ['Kawtar', 'Kawtar Ziadi'],
           'youssef-dev-lab': ['Mohammed Youssef Chafiki']}
log = subprocess.check_output(['git','log','fa696af','--format=%an|%as'],cwd=root,text=True)
entries = [(name,date.fromisoformat(day)) for name,day in
           (line.split('|') for line in log.splitlines())]
first,last = min(d for _,d in entries),max(d for _,d in entries)
start = first - timedelta(days=first.weekday())
colors = ['#e4eee8','#93d5ae','#4dad79','#207653','#104835']
for user,names in aliases.items():
    counts = Counter(d for n,d in entries if n in names)
    total = sum(counts.values())
    print(user,total)
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 154 49">',
           f'<title>{user} · {total} authored commits</title>']
    for i in range((last-start).days+1):
        day = start + timedelta(days=i)
        if day < first: continue
        level = sum(counts[day]>=threshold for threshold in (1,2,4,8))
        svg.append(f'<rect x="{i//7*7}" y="{i%7*7}" width="6" height="6" rx="1.3" fill="{colors[level]}"><title>{day}: {counts[day]}</title></rect>')
    (root/'assets'/f'{user}.svg').write_text('\n'.join(svg+['</svg>']),encoding='utf8')
