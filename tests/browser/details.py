"""Dates and intervals of habits, pictures, and holding a finger on a day."""
from playwright.sync_api import sync_playwright
from common import CHROME, DIST, OUT, SAMPLE, Steps, context, pause, serve
U=serve(DIST,4303); S=Steps('details')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME); errs=[]
    g=context(b,viewport={'width':1200,'height':1300}).new_page(); g.set_default_timeout(5000); g.on('pageerror',lambda e:errs.append(str(e))); W=pause(g)
    g.goto(U); W(1200); g.click('text="Later"')
    g.goto(U+'#habits'); W(500)
    g.click('text="Add habit"'); g.fill('dialog[open] .name-row .text','Pay rent'); g.click('dialog[open] >> text="Monthly"'); g.click('dialog[open] >> text="Dates"'); g.click('dialog[open] [aria-label="Dates"] >> text="31"'); g.screenshot(path=OUT+'/monthly.png'); g.click('dialog[open] .dialog-actions .primary'); W(400)
    g.click('text="Add habit"'); g.fill('dialog[open] .name-row .text','Water plants'); g.click('dialog[open] >> text="Every few days"'); g.fill('dialog[open] .times-field input','3'); g.click('dialog[open] .dialog-actions .primary'); W(400)
    S.check('how often',g.locator('.habit-row .line-facts').all_inner_texts())
    g.goto(U+'#today'); W(400); S.check('today shows',g.locator('.line-name').all_inner_texts()); g.click('.line:has-text("Water") .line-main'); W(300)
    r=[]
    for i in range(4): r.append('Water plants' in g.locator('.line-name').all_inner_texts()); g.click('[aria-label="Next day"]'); W(150)
    S.check('water plants, today and the next days',r)
    g.goto(U+'#vision'); W(400); g.click('text="Add vision"'); g.fill('dialog[open] .field input','X'); g.route('https://blocked.example/**',lambda x:x.abort()); g.fill('[aria-label="Web address of a picture"]','https://blocked.example/a.png'); g.press('[aria-label="Web address of a picture"]','Enter'); W(800); S.check('blocked picture',g.inner_text('dialog[open] [role=status]')[:90])
    g.unroute('https://blocked.example/**'); g.route('https://open.example/**',lambda x:x.fulfill(status=200,content_type='image/png',headers={'Access-Control-Allow-Origin':'*'},body=open(DIST+'/icon-192.png','rb').read())); g.fill('[aria-label="Web address of a picture"]','https://open.example/a.png'); g.press('[aria-label="Web address of a picture"]','Enter'); W(800); S.check('allowed picture',g.locator('.image-now').count())
    g.click('dialog[open] >> text=Remove'); g.evaluate("""async()=>{const b=await (await fetch('icon-192.png')).blob();const d=new DataTransfer();d.items.add(new File([b],'x.png',{type:'image/png'}));document.querySelector('.image-field input.text').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}"""); W(700); S.check('pasted picture',g.locator('.image-now').count())
    # phone: hold a day
    m=context(b,viewport={'width':390,'height':844},has_touch=True,is_mobile=True).new_page(); MW=pause(m); m.on('pageerror',lambda e:errs.append(str(e))); m.goto(U+'#settings'); MW(900); m.click('text="Later"'); m.set_input_files('.file input',SAMPLE); MW(700); m.goto(U+'#habits'); MW(600)
    cell=m.locator('.habit-row:has-text("Read") .cell').nth(4); cell.scroll_into_view_if_needed(); B=cell.bounding_box(); s=m.context.new_cdp_session(m); before=cell.get_attribute('aria-label')
    s.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':B['x']+15,'y':B['y']+15}]}); MW(700); s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); MW(400); S.check('hold opens the amount',m.locator('.amount-pop').count()); m.fill('.amount-pop .text','25'); m.click('.amount-pop >> text=Save'); MW(300); S.check('typed amount',[before,cell.get_attribute('aria-label')]); cell.tap(); MW(300); S.check('tap',cell.get_attribute('aria-label')); S.check('errors',errs); b.close()
S.done()
