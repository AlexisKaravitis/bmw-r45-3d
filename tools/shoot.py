"""Pictures of the page, to look at your own changes.
  python3 tools/shoot.py 1300x800 light  home=""  engine="r45.view.go('engine',0)"  garage="document.querySelector('#t-garage').click()"
Each name=script runs the script in the page, then saves shots/<name>.png. Add STILL=1 in front to let the picture refine fully first
(slow without a graphics card), or CLEAN=1 to hide the panels."""
import asyncio, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'tests'))
from playwright.async_api import async_playwright
from browser import launch, open_page, server
async def main():
    size, look, *shots = sys.argv[1:]; out = pathlib.Path('shots'); out.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await launch(p)
        with server() as url:
            g = await open_page(b, url, size=tuple(map(int, size.split('x'))), dark=look == 'dark')
            if os.environ.get('CLEAN'): await g.evaluate('document.querySelectorAll(".pane").forEach(e=>e.style.visibility="hidden");Object.assign(r45.view.inset,{l:0,r:0,t:0,b:0});r45.view.shift()')
            for a in shots:
                name, js = a.split('=', 1); v = await g.evaluate(js) if js else None
                if v is not None: print(name, v)
                await g.evaluate('stepFrames(70);r45.view.touch();stepFrames(1)')
                if os.environ.get('STILL'):
                    for _ in range(14): await g.evaluate('realFrames(9)')
                await g.screenshot(path=out / f'{name}.png', timeout=120000); print('shots/' + name + '.png')
            for t in g.trouble: print('trouble:', t)
        await b.close()
asyncio.run(main())
