"""Opens the page and uses it the way a person would.   npm run test:page      about two minutes without a graphics card"""
import asyncio, json, pathlib, re, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from playwright.async_api import async_playwright
from browser import SITE, launch, open_page, server
PARTS = len(json.loads((SITE / 'model.json').read_text())['parts'])
fails = 0
def check(name, ok, seen=''):
    global fails; fails += not ok; print(('ok    ' if ok else 'FAIL  ') + name + (f'   {seen}' if seen != '' else ''), flush=True)

async def main():
    async with async_playwright() as p:
        b = await launch(p)
        with server() as url:
            g = await open_page(b, url); ev = g.evaluate
            click = lambda s: ev(f'document.querySelector({json.dumps(s)}).click()')
            check('every part loads', await ev('r45.view.parts.length') == PARTS)
            for t in ['garage', 'ride', 'run', 'apart', 'cut', 'sizes', 'shop', 'look']:
                await click('#t-' + t); await ev('stepFrames(20)'); check('tab ' + t, await ev('document.getElementById("app").dataset.mode') == t)
            await ev('document.querySelector("[data-do=tour]").click()'); seen = []
            for _ in range(12):
                if await ev('document.getElementById("tour").hidden'): break
                await ev('stepFrames(6)'); seen.append(await ev('document.querySelector("#tour h2").textContent')); await click('#tour .go')
            check('the tour runs to its end', len(seen) == 8 and await ev('document.getElementById("tour").hidden'), len(seen))
            await ev('stepFrames(40)'); await ev('realFrames(30)'); n = await ev('r45.view.settle.n'); check('the picture refines while the bike stands still', n > 8, n)
            i = await ev('(()=>{const r=document.getElementById("view").getBoundingClientRect();const p=r45.view.pick(r.width*.45,r.height*.42);return p&&p.title})()'); check('pointing at the tank finds it', i == 'Fuel tank', i)
            await click('#t-garage'); await click('[data-paint=i0]'); await g.wait_for_timeout(80); await ev('stepFrames(3)'); check('a colour can be chosen', await ev('r45.S.garage.paint') == '#0f3a26')
            await g.evaluate('(()=>{const e=document.getElementById("g-line2");e.value="4578";e.dispatchEvent(new Event("input",{bubbles:true}))})()'); await g.wait_for_timeout(120); check('the plate can be changed', await ev('r45.S.garage.line2') == '4578')
            await click('#t-ride'); await click('[data-do=sprint]')
            t = await ev('(()=>{for(let i=0;i<60;i++){stepFrames(10,30);const s=document.getElementById("spSay").textContent;if(/road test/.test(s))return s}return "no result"})()'); check('0 to 100 km/h run', bool(re.match(r'9\.\d s with 35 hp', t)), t[:20])
            check('nothing failed and nothing came from outside', not g.trouble, g.trouble[:3]); await g.context.close()

            # sound, on the real clock
            tap = "const C=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d){if(d===this.context.destination&&!window.an){window.an=this.context.createAnalyser();C.call(this,an)}return C.apply(this,arguments)}"
            g = await open_page(b, url, clock=False, before=tap); level = '(()=>{const x=new Float32Array(2048);an.getFloatTimeDomainData(x);return Math.max(...x.map(Math.abs))})()'
            await g.click('#start'); await g.wait_for_timeout(4500); v = await g.evaluate(level); check('the engine can be heard', v > .01, round(v, 3))
            await g.click('#start'); await g.wait_for_timeout(5000); v = await g.evaluate(level); check('and falls silent when it stops', v < .001, round(v, 4)); await g.context.close()

            # writing a dedication, and opening the page with one
            g = await open_page(b, url + '?gift'); await g.evaluate('document.querySelector("#t-garage").click()')
            await g.evaluate('''(()=>{for(const [k,v] of [["to","<b>Name</b>"],["since","1981"],["words","Words"]]){const e=document.getElementById("w-"+k);e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))}})()''')
            async with g.expect_download() as d: await g.evaluate('document.querySelector("[data-do=giftsave]").click()')
            f = pathlib.Path(tempfile.mkdtemp()) / 'gift.js'; await (await d.value).save_as(f); text = f.read_text(); check('the form writes gift.js', 'export const GIFT = {' in text and '"since": "1981"' in text); await g.context.close()
            ctx = await b.new_context(viewport=dict(width=1300, height=800)); g = await ctx.new_page(); await g.route('**/gift.js', lambda r: r.fulfill(body=text, content_type='text/javascript'))
            await g.route(re.compile(r'gift-view'), lambda r: r.continue_()); host = url.replace('127.0.0.1', 'r45.localhost'); await g.goto(host); await g.wait_for_function('window.r45 && document.querySelector("#card h2")', timeout=180000)
            check('the dedication opens first, as plain text', await g.inner_text('#card h2') == '<b>Name</b>' and not await g.evaluate('document.querySelectorAll("#card b").length')); await ctx.close()

            # a file that goes missing on the way
            hits = []
            async def lose(r):
                hits.append(1); await (r.fulfill(status=404, body='') if len(hits) == 1 else r.continue_())
            ctx = await b.new_context(viewport=dict(width=1000, height=700)); g = await ctx.new_page(); await g.route('**/scene.js', lose); await g.goto(url)
            try: await g.wait_for_function('window.r45', timeout=120000); back = True
            except Exception: back = False
            check('it recovers by itself when a file goes missing', back and len(hits) > 1, len(hits)); await ctx.close()
            ctx = await b.new_context(viewport=dict(width=1000, height=700)); g = await ctx.new_page(); await g.route('**/scene.js', lambda r: r.fulfill(status=404, body='')); await g.goto(url)
            try: await g.wait_for_selector('#wait button', timeout=60000); said = await g.inner_text('#waitText')
            except Exception: said = ''
            check('and says so when it can\'t', 'arrive' in said, said); await ctx.close()

            g = await open_page(b, url, size=(390, 844)); check('it fits a phone', await g.evaluate('document.documentElement.scrollWidth') <= 390); await g.context.close()
        await b.close()
    print('\nall well' if not fails else f'\n{fails} failed'); sys.exit(bool(fails))
asyncio.run(main())
