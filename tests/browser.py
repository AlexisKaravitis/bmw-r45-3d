"""Shared by page.py and tools/shoot.py: serves site/ and opens it in a headless Chrome with a clock that only moves when told to.
Needs: pip install playwright, then: playwright install chromium (or set CHROME to a browser you already have)."""
import contextlib, functools, http.server, os, pathlib, threading
SITE = pathlib.Path(__file__).resolve().parent.parent / 'site'
# requestAnimationFrame is queued. stepFrames(n) runs n frames but draws only the last, realFrames(n) draws them all.
CLOCK = """(()=>{let q=[],t=0;window.requestAnimationFrame=f=>q.push(f);const run=dt=>{t+=dt;const l=q;q=[];l.forEach(f=>f(t))};
window.realFrames=(n,dt=30)=>{for(let i=0;i<n;i++)run(dt)};
window.stepFrames=(n,dt=30)=>{for(let i=0;i<n;i++){if(i<n-1&&window.r45){const g=r45.view.renderer,o=g.render;g.render=()=>{};run(dt);g.render=o}else run(dt)}}})()"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

@contextlib.contextmanager
def server():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    try: yield f'http://127.0.0.1:{s.server_port}/'
    finally: s.shutdown()

async def launch(p):
    exe = os.environ.get('CHROME') or next((x for x in ('/usr/bin/google-chrome', '/usr/bin/chromium') if os.path.exists(x)), None)
    return await p.chromium.launch(executable_path=exe, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])

async def open_page(browser, url, clock=True, size=(1300, 800), dark=False, before=None):
    ctx = await browser.new_context(viewport=dict(width=size[0], height=size[1]), color_scheme='dark' if dark else 'light', accept_downloads=True)
    page = await ctx.new_page(); page.trouble = []
    page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: page.trouble.append(str(e)))
    page.on('requestfailed', lambda r: page.trouble.append('failed ' + r.url)); page.on('request', lambda r: page.trouble.append('outside request ' + r.url) if not r.url.startswith((url, 'data:', 'blob:')) else None)
    if clock: await page.add_init_script(CLOCK)
    if before: await page.add_init_script(before)
    await page.goto(url if '?' not in url else url); await page.wait_for_function('window.r45 && (!document.getElementById("wait") || document.getElementById("wait").style.opacity === "0")', timeout=180000, polling=300)
    return page
