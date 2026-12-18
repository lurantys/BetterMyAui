from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf
from PIL import Image
root=Path(__file__).resolve().parent
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome')
 p=b.new_page()
 p.goto((root/'report.html').as_uri())
 print(p.evaluate("[...document.querySelectorAll('footer')].map(f=>f.getBoundingClientRect().top-f.previousElementSibling.getBoundingClientRect().bottom)"))
 p.pdf(path=str(root/'Jenzabar-Plus.pdf'),prefer_css_page_size=True,print_background=True)
doc=pdf.open(root/'Jenzabar-Plus.pdf')
print(len(doc),doc[0].rect,[len(p.get_links()) for p in doc],[(f[3],len(doc.extract_font(f[0])[3])) for f in doc[0].get_fonts()])
a=Image.new('RGB',(1000,710),'white')
for i,p in enumerate(doc):
 pix=p.get_pixmap(matrix=pdf.Matrix(.835,.835))
 a.paste(Image.frombytes('RGB',(pix.width,pix.height),pix.samples),(500*i,0))
assert len(doc)==2 and all(len(p.get_links())==2 and p.get_text() for p in doc)
a.save(root/'preview.png')
