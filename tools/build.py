#!/usr/bin/env python3
"""สร้างหน้าเว็บทุกหน้าจากโฟลเดอร์ src/ และ data/

วิธีใช้:  python3 tools/build.py
- src/<หน้า>/index.html   = เนื้อหาแดชบอร์ด (คัดลอกมาจาก Claude)
- src/<หน้า>/datasets.json = รายการไฟล์ข้อมูลของหน้านั้น
- data/<หน้า>/...          = ไฟล์ข้อมูล CSV/JSON
ผลลัพธ์: <slug>/index.html ของแต่ละหน้า และหน้าแรก index.html
"""
import html
import json
import os
import re
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ลำดับในเมนู: (โฟลเดอร์ src/data, ที่อยู่หน้าเว็บ, ชื่อหน้า, คำอธิบาย, หมวด)
PAGES = [
    ('gis', 'gis', 'แดชบอร์ด GIS ตันต่อไร่', 'ตันต่อไร่รายแปลงและรายกลุ่ม จากรายงาน GIS 30/11–14/12/2026', 'ฤดูตัด 26/27'),
    ('cut', 'cut', 'ติดตามแปลงตัดอ้อย ฤดู 26/27', 'แผนที่แปลง สถานะการตัด และสรุปรายเขต', 'ฤดูตัด 26/27'),
    ('harvest', 'harvest', 'แดชบอร์ดผลตัดอ้อย 26/27', 'ผลตัดอ้อยรายแปลงและรายเขต ฤดู 26/27', 'ฤดูตัด 26/27'),
    ('remain', 'remain', 'แดชบอร์ดคาดการณ์อ้อยคงเหลือ', 'อ้อยคงเหลือ แผนรับอ้อย กำลังตัด และประมาณการทั้งฤดู', 'ฤดูตัด 26/27'),
    ('plant', 'plant', 'ส่งงานปลูกอ้อย ปี 27/28 (14 ธ.ค. 69)', 'ยอดส่งงานปลูกเทียบเป้า รายเขตและหัวหน้ากลุ่ม (ล่าสุด)', 'ปลูก 27/28'),
    ('plant_all', 'plant-all', 'ติดตามปลูกอ้อยปี 27/28 รวมทุกเขต', 'ภาพรวมการปลูกทุกเขต แปลงค้างส่ง และแปลงไม่พบในระบบ', 'ปลูก 27/28'),
    ('plant_old', 'plant-11dec', 'ส่งงานปลูกอ้อย ปี 27/28 (11 ธ.ค., ฉบับก่อนหน้า)', 'รอบรายงาน 11 ธ.ค. เก็บไว้เทียบย้อนหลัง', 'ปลูก 27/28'),
    ('variety', 'variety', 'แผนการจัดการและสัดส่วนพันธุ์อ้อย 3 ปี', 'สัดส่วนพันธุ์ 26/27, 27/28 และแผน 28/29', 'พันธุ์และที่ดิน'),
    ('lease', 'lease', 'ติดตามสัญญาเช่าที่ดิน มิตรลาว', 'แปลงเช่าและสถานะสัญญาเช่าที่ดิน', 'พันธุ์และที่ดิน'),
    ('export', 'export', 'เทียบพื้นที่ปลูก Export 7 ธ.ค.', 'เทียบพื้นที่ Export กับ Report_Cane_growth', 'พันธุ์และที่ดิน'),
    # เอกสาร: src/reports/<ชื่อ>.html (แปลงมาจาก Claude Docs)
    ('report:harvest-report', 'report-harvest', 'รายงานผลตัดอ้อย ฤดู 26/27 (15 ธ.ค. 2026)', 'สรุปผลตัด ตันเข้าหีบ Yield จริงเทียบประเมิน และแปลงที่ต้องอัปเดต', 'เอกสารและรายงาน'),
    ('report:harvest-steps', 'report-steps', 'ขั้นตอนการทำรายงานผลตัดอ้อย 26/27', 'ไฟล์ที่ใช้ วิธีคำนวณตัน พื้นที่ตัด และ Yield ทีละขั้น', 'เอกสารและรายงาน'),
    ('report:yield-methods', 'report-yield-methods', 'เปรียบเทียบ 8 วิธีประเมินผลผลิตอ้อย ฤดู 2569/70', 'จุดแข็งจุดอ่อนแต่ละวิธี และกรอบรวมผลเป็นตัวเลขเดียว', 'เอกสารและรายงาน'),
    ('report:rainfall', 'report-rainfall', 'รายงานวิเคราะห์ปริมาณน้ำฝนปี 2569', 'ฝนรายเดือน รายปี และรายจุดวัด พร้อมข้อเสนอแนะ', 'เอกสารและรายงาน'),
]

FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&family=Noto+Serif+Thai:wght@400;600&display=swap" rel="stylesheet">')


def nav(current):
    opts = []
    for _, slug, title, _, _ in PAGES:
        sel = ' selected' if slug == current else ''
        opts.append(f'<option value="../{slug}/"{sel}>{html.escape(title)}</option>')
    return (
        '<nav class="site-nav">'
        '<a class="home" href="../">🌱 เมนูหลัก</a>'
        '<select aria-label="เลือกหน้า" onchange="location.href=this.value">' + ''.join(opts) + '</select>'
        '<span class="src">ข้อมูลชุดเดียวกับใน Claude ณ วันที่สร้าง</span>'
        '</nav>'
    )


def build_dash(src, slug, title):
    sdir = os.path.join(ROOT, 'src', src)
    out = os.path.join(ROOT, slug)
    os.makedirs(out, exist_ok=True)
    frag = open(os.path.join(sdir, 'index.html'), encoding='utf-8').read()
    frag = re.sub(r'<meta[^>]*>\s*', '', frag)  # meta ของ Claude ไม่ใช้ในหน้านี้
    ds = json.load(open(os.path.join(sdir, 'datasets.json'), encoding='utf-8'))
    params = {}
    pfile = os.path.join(sdir, 'params.json')
    if os.path.exists(pfile):
        params = json.load(open(pfile, encoding='utf-8'))
    conf = {
        'datasets': {k: {'url': f'../data/{src}/{v["file"]}', 'format': v['format']} for k, v in ds.items()},
        'params': params,
    }
    # ไฟล์สคริปต์เพิ่มเติมของหน้า (เช่น calcs.js, draw.js)
    for f in os.listdir(sdir):
        if f.endswith('.js'):
            shutil.copy(os.path.join(sdir, f), os.path.join(out, f))
    page = f'''<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
{FONTS}
<link rel="stylesheet" href="../assets/dash.css">
<script src="../assets/d3.v7.min.js"></script>
<script>window.DASH_CONFIG = {json.dumps(conf, ensure_ascii=False)};</script>
<script src="../assets/dash.js"></script>
</head>
<body>
{nav(slug)}
<main id="dash-root">
{frag}
</main>
<script>dash._start();</script>
</body>
</html>
'''
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(page)


def build_report(name, slug, title):
    """หน้าเอกสาร: ห่อเนื้อหา src/reports/<name>.html ด้วยแถบเมนูและรูปแบบตัวอักษร"""
    body = open(os.path.join(ROOT, 'src', 'reports', name + '.html'), encoding='utf-8').read()
    out = os.path.join(ROOT, slug)
    os.makedirs(out, exist_ok=True)
    page = f'''<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
{FONTS}
<link rel="stylesheet" href="../assets/dash.css">
<link rel="stylesheet" href="../assets/report.css">
</head>
<body>
{nav(slug)}
<main class="report">
{body}
</main>
</body>
</html>
'''
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(page)


def build_cut(slug):
    """หน้าแผนที่ติดตามแปลงตัด เป็นหน้าเว็บเต็มอยู่แล้ว: ใส่แถบเมนูไว้ด้านบนอย่างเดียว"""
    src = os.path.join(ROOT, 'src', 'cut', 'index.html')
    page = open(src, encoding='utf-8').read()
    style = '<link rel="stylesheet" href="../assets/nav.css">'
    page = page.replace('</head>', style + '\n</head>', 1)
    page = page.replace('<body>', '<body>\n' + nav(slug), 1)
    open(os.path.join(ROOT, slug, 'index.html'), 'w', encoding='utf-8').write(page)


def build_home():
    groups = {}
    for src, slug, title, desc, grp in PAGES:
        groups.setdefault(grp, []).append((slug, title, desc))
    panels, menus = [], []
    for grp, items in groups.items():
        links = ''.join(
            f'<a href="{slug}/"><span>{html.escape(t)}<span class="d">{html.escape(d)}</span></span></a>'
            for slug, t, d in items)
        panels.append(f'<section class="panel"><h2>{html.escape(grp)}</h2>{links}</section>')
        dd = ''.join(f'<a href="{slug}/">{html.escape(t)}</a>' for slug, t, d in items)
        menus.append(f'<details><summary>{html.escape(grp)}</summary><div class="dd">{dd}</div></details>')
    page = f'''<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ระบบติดตามอ้อย GIS – มิตรลาว</title>
{FONTS}
<link rel="stylesheet" href="assets/home.css">
</head>
<body>
<div class="wrap">
<div class="banner"><h1>ระบบติดตามอ้อย GIS</h1></div>
<nav class="topnav">
  <a class="home" href="./">🏠 Home</a>
  {''.join(menus)}
  <a href="gis/">แผนที่ ตันต่อไร่</a>
</nav>
<main>
{''.join(panels)}
</main>
<footer>ข้อมูลในเว็บนี้คัดลอกมาจากแดชบอร์ดใน Claude ณ วันที่สร้าง หากต้องการอัปเดตข้อมูล ให้แทนที่ไฟล์ในโฟลเดอร์ <code>data/</code></footer>
</div>
<script>
// เปิดเมนูได้ทีละอัน และปิดเมื่อกดที่อื่น
document.addEventListener('click', e => {{
  document.querySelectorAll('.topnav details[open]').forEach(d => {{ if (!d.contains(e.target)) d.open = false; }});
}});
</script>
</body>
</html>
'''
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(page)


if __name__ == '__main__':
    for src, slug, title, _, _ in PAGES:
        if src == 'cut':
            build_cut(slug)
        elif src.startswith('report:'):
            build_report(src[7:], slug, title)
        else:
            build_dash(src, slug, title)
        print('built', slug)
    build_home()
    print('built home')
