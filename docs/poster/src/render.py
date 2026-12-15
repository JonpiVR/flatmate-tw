import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={'width':2245,'height':3179})
    p.goto('file:///w/poster.html', wait_until='load', timeout=120000); p.wait_for_load_state('load'); p.evaluate('async()=>{await document.fonts.ready; return [...document.fonts].filter(f=>f.status=="loaded").length}'); p.wait_for_timeout(1500)
    # overflow report
    print(p.evaluate("""()=>{const out=[];document.querySelectorAll('.feat,.cbox,.fbox,.txt,main,footer').forEach(e=>{if(e.scrollHeight>e.clientHeight+2) out.push(e.className+' '+e.scrollHeight+'>'+e.clientHeight)});
      const m=document.querySelector('main').getBoundingClientRect(), f=document.querySelector('footer').getBoundingClientRect(); out.push('main bottom '+Math.round(m.bottom)+' footer top '+Math.round(f.top)); return out}"""))
    p.pdf(path='/w/Team08_Poster.pdf', width='594mm', height='841mm', print_background=True, prefer_css_page_size=True)
    p.screenshot(path='/w/preview.png')
    print("header/qr bottom mm", p.evaluate("[...document.querySelectorAll(\"header,.qr\")].map(e=>Math.round(e.getBoundingClientRect().bottom/3.7795))"))
    b.close()
