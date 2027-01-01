"""What happens when something goes wrong: a save that fails, an entry that can't be read, leaving with unsaved words, an update while the app is open. And whether years of data stay fast."""
import json, os, random, shutil, time
from playwright.sync_api import sync_playwright
from common import ALL, CHROME, D, DIST, OUT, SAMPLE, SLOW, Steps, context, pause, serve
WWW=os.path.join(OUT,'www-stability'); shutil.rmtree(WWW,ignore_errors=True); shutil.copytree(DIST,WWW)
U=serve(WWW,4309); S=Steps('stability')
PUT="""(rows)=>new Promise(r=>{const q=indexedDB.open('yagmi');q.onsuccess=()=>{const t=q.result.transaction(Object.keys(rows),'readwrite');for(const [n,l] of Object.entries(rows))for(const x of l)t.objectStore(n).put(x);t.oncomplete=()=>{q.result.close();r()}}})"""
FULL="""()=>{window.put=IDBObjectStore.prototype.put;window.add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.put=IDBObjectStore.prototype.add=function(){throw new DOMException('full','QuotaExceededError')}}"""
ROOM="()=>{IDBObjectStore.prototype.put=window.put;IDBObjectStore.prototype.add=window.add}"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME); errs=[]
    def page(data=None,offline_ready=False,**how):
        c=context(b,**{'viewport':{'width':1300,'height':1000},'service_workers':'allow' if offline_ready else 'block',**how}); g=c.new_page(); g.set_default_timeout(8000); W=pause(g); g.goto(U); W(900); g.click('text="Later"')
        if data: g.goto(U+'#settings'); W(300); g.set_input_files('.file input',data); g.wait_for_selector('.notice',timeout=60000); W(500)
        return g,W
    # a save that fails
    def f():
        g,W=page(); g.goto(U+'#tasks'); W(300); g.evaluate(FULL); g.fill('[aria-label="New task"]','Buy milk'); g.keyboard.press('Enter'); W(500); r=[g.locator('.notice').inner_text(),g.input_value('[aria-label="New task"]')]
        g.click('.notice button'); W(200); r.append(g.locator('.notice').count()); g.click('text="Add task"'); W(200); g.fill('dialog[open] input >> nth=0','Call the bank'); g.click('dialog[open] .primary'); W(500); r+=[g.locator('dialog[open]').count(),g.input_value('dialog[open] input >> nth=0')]
        g.evaluate(ROOM); g.click('dialog[open] .primary'); W(500); g.press('[aria-label="New task"]','Enter'); W(400); return r+[g.locator('dialog[open]').count(),sorted(g.locator('.task-line .task-title').all_inner_texts())]
    S.run('a failed save says so and keeps the words',f)
    def f():
        g,W=page(); g.goto(U+'#habits'); W(300); g.click('text="Add habit"'); g.fill('dialog[open] .name-row .text','Read'); g.dblclick('dialog[open] .dialog-actions .primary'); W(600); return len(g.evaluate(ALL,'habits')),g.locator('dialog[open]').count()
    S.run('pressing Add twice adds one',f)
    # entries that can't be read
    def f():
        g,W=page(SAMPLE); st=dict(updatedAt=1,deleted=False); goal=next(x for x in g.evaluate(ALL,'goals')); goal.pop('stages'); goal['id']='old'
        g.evaluate(PUT,{'habits':[dict(st,id='x',name='Broken',order=0,createdDay='2026-01-01',rules=[])],'goals':[goal]}); g.on('pageerror',lambda e:errs.append(str(e))); r=[]
        for x in ['today','goals','habits','dashboard','settings']: g.goto(U+'#'+x); g.reload(); W(800); r.append((x,g.locator('nav').count(),len(g.inner_text('main'))>100))
        r+=[g.inner_text('.notice span'),g.locator('.settings .hint:has-text("could not be read")').inner_text()]
        with g.expect_download() as d: g.click('text="Save a backup"')
        d.value.save_as(OUT+'/broken.json'); j=json.load(open(OUT+'/broken.json')); r.append({k:len(v) for k,v in j['unreadable'].items()}); h,_=page(OUT+'/broken.json'); return r+[h.inner_text('.notice'),len(g.evaluate(ALL,'goals'))]
    S.run('entries that cannot be read are left out, not deleted',f)
    def f():
        g,W=page(); g.evaluate("()=>{Object.defineProperty(Date.prototype,'toLocaleDateString',{value(){throw new Error('made to fail')}})}"); g.evaluate("location.hash='calendar'"); W(500); return g.locator('nav').count(),g.inner_text('.broken').replace('\n',' | ')
    S.run('a page that fails leaves the menu',f)
    # leaving with something unsaved
    def f():
        g,W=page(); g.goto(U+'#today'); W(200); g.goto(U+'#tasks'); W(300); g.click('text="Add task"'); W(200); g.go_back(); W(400); r=['nothing typed',g.evaluate('location.hash'),g.locator('dialog[open]').count()]
        g.goto(U+'#tasks'); W(300); g.click('text="Add task"'); g.fill('dialog[open] input >> nth=0','A long thing'); g.go_back(); W(400); r+=['typed',g.evaluate('location.hash'),g.locator('.ask[open]').inner_text().split('\n')[0]]; g.go_back(); W(300); r.append(g.locator('.ask[open]').count())
        g.click('.ask[open] >> text="Cancel"'); W(200); r.append(g.input_value('dialog[open] input >> nth=0')); said=[]; g.once('dialog',lambda x:(said.append(x.type),x.dismiss()))
        try: g.goto('about:blank',timeout=2000)
        except Exception: pass
        W(300); r+=[said,g.locator('dialog[open]').count()]; g.go_back(); W(300); g.click('text="Discard changes"'); W(300); r.append(g.locator('dialog[open]').count()); g.go_back(); W(300); return r+[g.evaluate('location.hash')]
    S.run('Back asks only when something was typed',f)
    # an update while the app is open
    def f():
        g,W=page(offline_ready=True); W(1500); r=[g.locator('.notice').count()]; open(WWW+'/sw.js','a').write('\n// a newer version\n'); t=time.time()+10; os.utime(WWW+'/sw.js',(t,t))
        g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('.notice'); r.append(g.inner_text('.notice').replace('\n',' | ')); g.goto(U+'#tasks'); W(200); g.click('text="Add task"'); W(300); r.append(('with a window open',g.locator('.notice').count())); g.keyboard.press('Escape'); W(200); g.click('.notice >> text="Reload"'); W(1500); return r+[g.locator('.notice').count(),g.locator('nav').count()]
    S.run('an open page hears about an update',f)
    def f():
        g,W=page(); g.evaluate("()=>new Promise(r=>{const q=indexedDB.open('yagmi',990);q.onsuccess=()=>{q.result.close();r()};q.onblocked=()=>r('blocked')})"); W(500); r=[g.inner_text('.notice').replace('\n',' | ')]; g.goto(U+'#tasks'); W(300); g.fill('[aria-label="New task"]','Too late'); g.keyboard.press('Enter'); W(500); return r+[g.inner_text('.notice span'),g.input_value('[aria-label="New task"]')]
    S.run('an old page stops writing once a newer version has changed the data',f)
    # data from the first test versions
    def f():
        c=context(b,service_workers='block'); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); W=pause(g); g.goto(U+'icon.svg')
        g.evaluate("""()=>new Promise(r=>{const q=indexedDB.open('yagmi',10);q.onupgradeneeded=()=>{const d=q.result;d.createObjectStore('habits',{keyPath:'id'}).add({id:'h',name:'Old one',color:2,days:[1],createdDay:'2026-12-01',updatedAt:1,deleted:false});d.createObjectStore('checkins',{keyPath:'id'}).createIndex('habitId','habitId');d.createObjectStore('tasks',{keyPath:'id'})};q.onsuccess=()=>{q.result.close();r()}})""")
        g.goto(U); W(1500); g.click('text="Later"'); g.goto(U+'#tasks'); W(300); g.fill('[aria-label="New task"]','New one'); g.keyboard.press('Enter'); W(400); return len(g.evaluate(ALL,'habits')),len(g.evaluate(ALL,'areas')),g.locator('.task-line .task-title').all_inner_texts(),g.locator('.notice').count()
    S.run('data from the first test versions: a fresh start',f)
    # order on a phone
    def f():
        g,W=page(SAMPLE,viewport={'width':390,'height':844},has_touch=True,is_mobile=True); top=lambda s:g.locator(s).first.bounding_box()['y']; g.goto(U+'#habits'); W(500); r=[top('.habit-table')<top('.overview')]; g.screenshot(path=OUT+'/order-habits.png',full_page=True); g.goto(U+'#calendar'); W(500); r.append(top('.times')<top('.tray')); g.screenshot(path=OUT+'/order-calendar.png',full_page=True); return r+[g.evaluate('document.documentElement.scrollWidth')]
    S.run('on a phone, habits and the day come first',f)
    # five years of data, on a slowed down computer
    st=lambda i:dict(id=i,updatedAt=1,deleted=False); random.seed(1); N=365*5; hs=[]; cs=[]
    for i in range(12):
        hs.append(dict(st(f'h{i}'),name=f'Habit {i}',icon='📖',color='#2f5bea',areaId=['health','work','learning','fun'][i%4],visionId=None,goalId=None,override=False,order=i,moment='any',createdDay=D(-N),endDay=None,feeds=[],rules=[dict({'from':D(-N)},must=i<9,every=[dict(kind='day',days=list(range(7))),dict(kind='week',days=[1,3,5],times=3,anchor=1),dict(kind='every',n=3)][0 if i<8 else 1 if i<10 else 2],measure=None)]))
        cs+=[dict(st(f'h{i}:{D(-d)}'),habitId=f'h{i}',day=D(-d),level=2,amount=None) for d in range(1,N) if random.random()<.75]
    ts=[dict(st(f't{i}'),title=f'Task number {i}',icon='',color='',areaId=None,visionId=None,goalId=None,override=False,priority=i%4,day=D(-(i//3)),span='day',start=None,minutes=60,doneDay=D(-(i//3)) if i>12 or i%2 else None,isProject=False,persistent=False,projectId=None,frog=None,missed=[],createdAt=10**12-i*1000) for i in range(N*3)]
    ns=[dict(st(f'n{i}'),text=f'Note {i}\n'+'word '*150,pinned=False,createdAt=1,editedAt=1,link=None,archived=None,trashed=None) for i in range(750)]
    Q=lambda n,size:[dict(id=f'q{i+1}',text=f'Question {i}?',hint='hint '*40,more='deeper '*size,fields=[dict(id=f'q{i+1}a',kind='text',label='',required=True,min=1,max=10,limit=None)]) for i in range(n)]
    es=[dict(st(f'{k}:{D(-d)}'),templateId=k,day=D(-d),createdAt=10**12-d,name=k,icon='📖',color='#2f5bea',questions=Q(n,size),answers={f'q{i+1}a':'word '*30 for i in range(n)},done=d%9>0) for d in range(1,N) for k,n,size in [('wins',1,0),('scan',7,60)]+([('scis',7,250)] if d%7==0 else [])]
    json.dump(dict(app='yagmi',version=6,templates=[],entries=es,areas=[],habits=hs,checkins=cs,tasks=ts,goals=[],goalLogs=[],visions=[],images=[],profile=[],notes=ns),open(OUT+'/years.json','w'))
    def f():
        g=b.new_context(viewport={'width':1300,'height':1000},service_workers='block').new_page(); g.set_default_timeout(90000); W=pause(g); g.goto(U); W(900); g.click('text="Later"'); g.goto(U+'#settings'); W(300); g.set_input_files('.file input',OUT+'/years.json'); g.wait_for_selector('.notice'); W(2500)
        g.context.new_cdp_session(g).send('Emulation.setCPUThrottlingRate',{'rate':4})
        timed=lambda js,ready:g.evaluate("""async([js,ready])=>{const t=performance.now();(0,eval)(js);const f=(0,eval)(ready);while(!f())await new Promise(r=>requestAnimationFrame(r));await new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));return Math.round(performance.now()-t)}""",[js,ready])
        g.goto(U+'#today'); W(4000); took={'tick':timed("window.L=document.querySelector('.line');window.X=L.dataset.level;L.querySelector('.line-main').click()","()=>L.dataset.level!==X")}; W(2500)
        for x,s in [('tasks','.task-lines'),('habits','.habit-row'),('dashboard','.dashboard'),('calendar','.times'),('notes','.note-list li'),('journal','.entry-line')]: took[x]=timed(f"location.hash='{x}'",f"()=>document.querySelector('{s}')"); W(2000)
        t=time.time(); g.goto(U+'#tasks'); g.reload(); g.wait_for_selector('.task-lines'); took['open']=round((time.time()-t)*1000); print('   five years of data, slowed down 4 times, in ms:',took)
        g.goto(U+'#journal'); W(1500); g.click('.entry-line .task-open >> nth=0',button='right'); W(600); g.keyboard.type('The'); W(3000); took['a letter in an entry']=timed("window.L=0;new MutationObserver(()=>{window.L=1}).observe(document.querySelector('.write-window'),{subtree:true,attributes:true,childList:true,characterData:true});const a=document.querySelector('.write-window textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(a,a.value+'x');a.dispatchEvent(new Event('input',{bubbles:true}))","()=>window.L||1"); print('   ',took); g.keyboard.press('Escape'); W(600); g.goto(U+'#tasks'); g.wait_for_selector('.task-lines')
        W(1500); before=g.locator('.completed .task-line').count(); g.click('.completed summary'); W(800); some=g.locator('.completed .task-line').count(); g.mouse.wheel(0,99999); W(1500); more=g.locator('.completed .task-line').count()
        return {k:v<4000*SLOW for k,v in took.items()},before,0<some<400,more>some
    S.run('five years of data stay fast',f)
    S.check('errors',errs); b.close()
S.done()
