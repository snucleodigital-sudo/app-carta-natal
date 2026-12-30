# Genera og.html, la imagen al compartir el enlace (1200x630). Se captura con Chromium y se guarda en icons/compartir-vN.jpg.
# Al cambiarla, usa otro nombre (compartir-v2.jpg): WhatsApp y Facebook guardan la anterior.
import math
G="♈♉♊♋♌♍♎♏♐♑♒♓"; cx,cy=600,315
s=''
def c(r,o,d='',w=1.5): return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#F2C97E" stroke-width="{w}" opacity="{o}" {f"stroke-dasharray={chr(34)}{d}{chr(34)}" if d else ""}/>'
s+=c(560,.5)+c(468,.5)+c(452,.3,'3 9')
for i in range(72):
    a=math.radians(i*5); r2=560; r1=468 if i%6==0 else 548
    s+=f'<line x1="{cx+r1*math.cos(a):.1f}" y1="{cy+r1*math.sin(a):.1f}" x2="{cx+r2*math.cos(a):.1f}" y2="{cy+r2*math.sin(a):.1f}" stroke="#F2C97E" opacity=".45" stroke-width="1.5"/>'
for i,g in enumerate(G):
    a=math.radians(180-i*30-15); x=cx+512*math.cos(a); y=cy+512*math.sin(a)
    s+=f'<text x="{x:.1f}" y="{y:.1f}" font-size="46" fill="#F2C97E" opacity=".9" text-anchor="middle" dominant-baseline="central" font-family="Noto Sans Symbols">{g}&#xFE0E;</text>'
sym='<svg viewBox="0 0 120 120" width="104"><circle cx="60" cy="60" r="56" fill="none" stroke="#F2C97E" stroke-width="1.8"/><circle cx="60" cy="60" r="40" fill="none" stroke="#F2C97E" stroke-width="1.3" stroke-dasharray="3 5"/><path d="M60 20 C62.5 48 72 57.5 100 60 C72 62.5 62.5 72 60 100 C57.5 72 48 62.5 20 60 C48 57.5 57.5 48 60 20 Z" fill="#F2C97E"/><circle cx="60" cy="60" r="5" fill="#120A09"/></svg>'
open('og.html','w').write(f'''<!doctype html><meta charset=utf-8><link rel=stylesheet href="../fonts/fuentes.css"><link rel=stylesheet href="../tema.v50.css"><style>
html,body{{margin:0;padding:0}}body{{width:1200px;height:630px;overflow:hidden;position:relative;background:radial-gradient(circle at 50% 42%,#5a2a18 0,#33170f 32%,#120A09 68%)!important}}body::before,body::after{{display:none!important}}
.w{{position:absolute;inset:0}}.t{{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#F9F9F1}}
.a{{font:400 108px/1 "Instrument Serif";letter-spacing:-.01em;margin-top:22px;white-space:nowrap}}.b{{font:400 84px/1.1 "Pinyon Script";color:#F6CF83;margin-top:2px}}.n{{font:600 30px/1 "Nunito Sans";margin-top:34px;letter-spacing:.02em}}</style>
<svg class=w width=1200 height=630>{s}</svg><div class=t>{sym}<div class=a>TU CARTA NATAL</div><div class=b>bella y sencilla</div><div class=n>cielo.nucleodigital.studio</div></div>''')
