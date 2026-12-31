"""Data from the very first version, dates and intervals of habits, pictures, and holding a finger on a day."""
import subprocess,time,datetime,traceback
from playwright.sync_api import sync_playwright
from common import CHROME, DIST, OUT, sample
SAMPLE = sample()
srv=subprocess.Popen(['python3','-m','http.server','4303','--directory',DIST],stdout=-3,stderr=-3); time.sleep(1); U='http://localhost:4303/'; T=datetime.date.today()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME); errs=[]
    c=b.new_context(viewport={'width':1200,'height':1300}); g=c.new_page(); g.set_default_timeout(5000); g.on('pageerror',lambda e:errs.append(str(e))); W=g.wait_for_timeout
    g.goto(U+'icon.svg')
    g.evaluate("""day=>new Promise((r,x)=>{const q=indexedDB.open('yagmi',10);q.onupgradeneeded=()=>{const d=q.result;d.createObjectStore('habits',{keyPath:'id'}).add({id:'h',name:'Old one',color:2,days:[0,1,2,3,4,5,6],createdDay:day,dreamId:null,updatedAt:1,deleted:false});const c=d.createObjectStore('checkins',{keyPath:'id'});c.createIndex('habitId','habitId');c.add({id:'h:'+day,habitId:'h',day,updatedAt:1,deleted:false});d.createObjectStore('tasks',{keyPath:'id'}).add({id:'t',title:'Old task',createdAt:1,day,doneDay:null,projectId:null,updatedAt:1,deleted:false})};q.onsuccess=()=>{q.result.close();r()};q.onerror=()=>x(q.error)})""",str(T-datetime.timedelta(3)))
    g.goto(U); W(1500); g.click('text="Later"'); print('from the first version:',g.locator('.line').count(),g.locator('.task').count(),g.inner_text('.overdue'),g.inner_text('.momentum-score strong'))
    g.goto(U+'#habits'); W(500)
    g.click('text="Add habit"'); g.fill('dialog[open] .name-row .text','Pay rent'); g.click('dialog[open] >> text="Monthly"'); g.click('dialog[open] >> text="Dates"'); g.click('dialog[open] [aria-label="Dates"] >> text="31"'); g.screenshot(path=OUT+'/monthly.png'); g.click('dialog[open] .dialog-actions .primary'); W(400)
    g.click('text="Add habit"'); g.fill('dialog[open] .name-row .text','Water plants'); g.click('dialog[open] >> text="Every few days"'); g.fill('dialog[open] .times-field input','3'); g.click('dialog[open] .dialog-actions .primary'); W(400)
    print('how:',g.locator('.habit-row .line-facts').all_inner_texts())
    g.goto(U+'#today'); W(400); print('today shows',g.locator('.line-name').all_inner_texts()); g.click('.line:has-text("Water") .line-main'); W(300)
    r=[]
    for i in range(4): r.append('Water plants' in g.locator('.line-name').all_inner_texts()); g.click('[aria-label="Next day"]'); W(150)
    print('water plants today and the next days',r)
    g.goto(U+'#vision'); W(400); g.click('text="Add vision"'); g.fill('dialog[open] .field input','X'); g.route('https://blocked.example/**',lambda x:x.abort()); g.fill('[aria-label="Web address of a picture"]','https://blocked.example/a.png'); g.press('[aria-label="Web address of a picture"]','Enter'); W(800); print('blocked:',g.inner_text('dialog[open] [role=status]')[:90])
    g.unroute('https://blocked.example/**'); g.route('https://open.example/**',lambda x:x.fulfill(status=200,content_type='image/png',headers={'Access-Control-Allow-Origin':'*'},body=open(DIST+'/icon-192.png','rb').read())); g.fill('[aria-label="Web address of a picture"]','https://open.example/a.png'); g.press('[aria-label="Web address of a picture"]','Enter'); W(800); print('allowed:',g.locator('.image-now').count())
    g.click('dialog[open] >> text=Remove'); g.evaluate("""async()=>{const b=await (await fetch('icon-192.png')).blob();const d=new DataTransfer();d.items.add(new File([b],'x.png',{type:'image/png'}));document.querySelector('.image-field input.text').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}"""); W(700); print('pasted:',g.locator('.image-now').count())
    # phone: hold a day
    st=dict(updatedAt=1,deleted=False)
    m=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True).new_page(); m.on('pageerror',lambda e:errs.append(str(e))); m.goto(U+'#settings'); m.wait_for_timeout(900); m.click('text="Later"'); m.set_input_files('.file input',SAMPLE); m.wait_for_timeout(700); m.goto(U+'#habits'); m.wait_for_timeout(600)
    cell=m.locator('.habit-row:has-text("Read") .cell').nth(4); cell.scroll_into_view_if_needed(); B=cell.bounding_box(); s=m.context.new_cdp_session(m); before=cell.get_attribute('aria-label')
    s.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':B['x']+15,'y':B['y']+15}]}); m.wait_for_timeout(700); s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); m.wait_for_timeout(400); print('hold opens amount:',m.locator('.amount-pop').count()); m.fill('.amount-pop .text','25'); m.click('.amount-pop >> text=Save'); m.wait_for_timeout(300); print(before,'->',cell.get_attribute('aria-label')); cell.tap(); m.wait_for_timeout(300); print('tap ->',cell.get_attribute('aria-label')); print('errors',errs); b.close()
except Exception: traceback.print_exc()
finally: srv.kill()
