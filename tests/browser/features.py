"""Starts with an earlier published version, fills it, updates to the current build, then walks through the app.
Prints what it finds next to every step, for a person or an AI to read. A line that starts with !! is a step that failed."""
import os, json, subprocess, time, datetime, traceback
from playwright.sync_api import sync_playwright
from common import CHROME, DIST, OLD, OUT as out, sample
SAMPLE = sample(); WWW = os.path.join(out, 'www')
def link(t):
    if os.path.islink(WWW): os.unlink(WWW)
    os.symlink(t,WWW)
link(os.path.abspath(OLD)); srv=subprocess.Popen(['python3','-m','http.server','4306','--directory',WWW],stdout=-3,stderr=-3); time.sleep(1)
U='http://localhost:4306/'; T=datetime.date.today(); D=lambda n:str(T+datetime.timedelta(n))
ALL="""(t)=>new Promise(r=>{const q=indexedDB.open('yagmi');q.onsuccess=()=>{const a=q.result.transaction(t).objectStore(t).getAll();a.onsuccess=()=>{q.result.close();r(a.result)}}})"""
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME); c=b.new_context(viewport={'width':1360,'height':1500}); g=c.new_page(); errs=[]
    g.set_default_timeout(4000); g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:m.type=='error' and errs.append(m.text)); W=g.wait_for_timeout
    shot=lambda n,**k:g.screenshot(path=f'{out}/{n}.png',**k)
    tab=lambda t:g.evaluate(ALL,t); rec=lambda t,k,v:next((x for x in tab(t) if x[k]==v and not x['deleted']),None)
    go=lambda x:(g.goto(U+'#'+x),W(500))
    def step(name,f):
        try: print(name,'->',f())
        except Exception as e: print('!!',name,str(e).split('\n')[0][:220],'line',traceback.extract_tb(e.__traceback__)[1].lineno); shot('fail-'+name.replace(' ','-')[:30]); [ (g.keyboard.press('Escape'),W(150)) for _ in range(3)]; g.reload(); W(700)
    def drag(A,B,hold=False):
        g.mouse.move(*A); g.mouse.down(); g.mouse.move(A[0]+9,A[1]+3,steps=3); g.mouse.move(*B,steps=12); W(250); 
        if not hold: g.mouse.up(); W(450)
    mid=lambda l,dx=None,dy=None:(lambda r:(r['x']+(dx if dx is not None else r['width']/2),r['y']+(dy if dy is not None else r['height']/2)))(l.bounding_box())
    g.goto(U); W(1200); g.click('text="Later"'); g.goto(U+'#settings'); W(500); g.set_input_files('.file input',SAMPLE); W(800)
    go('goals'); g.fill('[aria-label="Update Grow my newsletter"]','1000'); g.click('text="Update"'); W(500); g.click('text="Go further"'); W(300); g.fill('dialog[open] .level-fields .field:has-text("Target") input','2000'); g.click('dialog[open] .primary'); W(600)
    print('old goals',[ (x['name'],x['from'],x['target'],x['doneDay']) for x in tab('goals')])
    go('habits'); g.click('text="By area"'); W(200); go('today'); before=g.inner_text('.momentum-score strong')
    link(os.path.abspath(DIST)); g.goto(U); W(2500); g.goto(U); W(1500)
    G=[x for x in tab('goals') if not x['deleted']]
    print('UPGRADE momentum',before,'->',g.inner_text('.momentum-score strong'),'| goals',[(x['name'],x['target'],len(x['stages'])) for x in G],'| safety',[x['id'] for x in tab('safety')],'| web goal moved',rec('tasks','id','web')['goalId']==G[0]['id'],'| groups',g.locator('.line-group h3').all_inner_texts())
    print('  areas',[a['icon']+a['name'] for a in sorted(tab('areas'),key=lambda a:a['order'])])
    shot('today',full_page=True)
    L0=g.locator('.task-list >> nth=0'); L1=g.locator('.task-list >> nth=1')
    # frog
    step('frog text',lambda:g.locator('.frog-ask').all_inner_texts())
    def f():
        drag(mid(L0.locator('.frog button')),mid(L0.locator('li:has-text("Client call")'),120),True); shot('frog-drag'); g.mouse.up(); W(500)
        return L0.locator('.task-title').all_inner_texts(),rec('tasks','id','cc')['frog']==D(0),L0.locator('.frog-ask').count(),g.locator('dialog[open]').count()
    step('drag frog to a task',f); shot('frog',full_page=True)
    def f(): drag(mid(L0.locator('.frog button')),mid(L0.locator('li:has-text("Dentist")'),120)); return rec('tasks','id','cc')['frog'],rec('tasks','id','dent')['frog']==D(0),L0.locator('.task-title').all_inner_texts()
    step('drag frog to another',f)
    def f():
        A=mid(L0.locator('.frog button')); drag(A,(A[0]-60,A[1]-60),True); P=mid(L0.locator('.frog-ask.back')); g.mouse.move(*P,steps=6); W(200); shot('frog-back'); g.mouse.up(); W(400); return rec('tasks','id','dent')['frog'],L0.locator('.frog-ask').inner_text()
    step('drag frog back',f)
    def f(): L0.locator('.frog button').click(); W(250); shot('frog-list'); r=g.locator('.frog-pop button').all_inner_texts(); g.click('.frog-pop button:has-text("Renew passport")'); W(400); return r,L0.locator('.task-title').all_inner_texts(),L0.locator('.overdue').count()
    step('click frog, choose',f)
    def f():
        L0.locator('li:has-text("Renew passport") .check').click(); W(700); n=g.locator('.float').count(); shot('frog-rain'); W(2600); return n,L0.locator('.frog-ask').inner_text(),g.locator('.float').count(),L0.locator('.task-title').all_inner_texts()
    step('finish frog',f)
    def f(): L1.locator('.frog button').click(); W(200); g.fill('.frog-pop input','Write chapter one'); g.keyboard.press('Enter'); W(500); return L1.locator('.task-title').all_inner_texts(),L1.locator('.frog-ask').count()
    step('type a frog for tomorrow',f)
    def f(): drag(mid(L1.locator('li:has-text("Write chapter")'),140),mid(L0,150,60)); t=rec('tasks','title','Write chapter one'); return t['day']==D(0),t['frog'],L1.locator('.frog-ask').count()
    step('moving a frog gives it back',f)
    # clicks
    def f(): L0.locator('.task-open:has-text("Dentist")').click(); W(300); r=g.inner_text('.view-title'),g.locator('.view-body > .hint').first.inner_text(); shot('view-task'); g.click('text="Close"'); W(200); L0.locator('.task-open:has-text("Dentist")').click(button='right'); W(400); r+=(g.inner_text('dialog[open] h2'),); shot('edit-task'); return r
    step('left view, right edit',f)
    def f():
        g.click('dialog[open] .choice >> text="High"'); g.click('text="+ Add a note"'); W(200); g.fill('.note-window textarea','Bring the card\n\n- ask about the bill'); shot('note-pop'); g.click('.note-window .primary'); W(200); g.click('dialog[open] >> text="Save changes"'); W(500)
        t=rec('tasks','id','dent'); return t['priority'],t['frog'],[ (n['text'],n['link']) for n in tab('notes')],g.locator('dialog[open]').count()
    step('edit and note',f)
    def f(): L0.locator('li:has-text("Dentist")').hover(); L0.locator('li:has-text("Dentist") .edit').click(); W(300); n=g.inner_text('.note-text'); g.fill('dialog[open] input >> nth=0','Dentist x'); g.keyboard.press('Escape'); W(250); a=g.locator('.ask[open]').count(); g.click('text="Discard changes"'); W(200); return n,a,g.locator('dialog[open]').count()
    step('dots, unsaved prompt',f)
    def f():
        g.click('.line:has-text("Read") .line-main',button='right'); W(300); r=g.inner_text('dialog[open] h2'),g.locator('dialog[open] .icon-button').count(); g.click('dialog[open] summary'); W(200); shot('edit-habit',full_page=True); g.click('text="Cancel"'); W(200); return r
    step('habit form',f)
    # goals
    go('goals'); shot('goals',full_page=True)
    def f():
        g.click('.goal .project-open'); W(400); r=g.locator('.stage-dot').count(),g.locator('.aim').count(),g.locator('.goal-stage').last.inner_text(); s=g.locator('.stage-dot').first; s.hover(force=True); W(150); r+=(g.locator('.goal-chart figcaption').inner_text(),); shot('view-goal',full_page=True); return r
    step('goal view',f)
    def f():
        g.click('dialog[open] >> text="Create a website"'); W(300); r=[g.inner_text('.parents'),g.locator('.children .task-title').all_inner_texts()]; shot('view-project'); g.click('.parents button:has-text("House by")'); W(400); shot('view-vision'); r.append(g.inner_text('dialog[open] h2')); g.click('[aria-label="Back"]'); W(200); r.append(g.inner_text('.view-title')); g.click('[aria-label="Back"]'); W(200); r.append(g.inner_text('.view-title')); return r
    step('go through relations',f)
    def f():
        g.click('text="+ Habit"'); W(300); g.fill('dialog[open] .name-row input','Write a page'); r=g.inner_text('dialog[open] .lock-line') if g.locator('dialog[open] .lock-line').count() else 'closed'; g.click('text="Add habit"'); W(500); return r,rec('habits','name','Write a page')['goalId']==G[0]['id'],g.locator('dialog[open] .child').all_inner_texts()
    step('add from the view',f)
    def f():
        g.fill('dialog[open] [aria-label="Update Grow my newsletter"]','2100'); g.click('dialog[open] >> text="Update"'); W(600); g.click('dialog[open] >> text="Complete"'); W(300); a=g.inner_text('.ask[open]'); shot('guard'); g.click('text="Review them"'); W(400); shot('moving',full_page=True)
        return a.replace('\n',' | '),g.locator('dialog[open]').count(),g.locator('.child-row .pick').count(),g.inner_text('.moving')
    step('guard and review',f)
    def f():
        g.click('.child-row:has-text("Write a page") .pick'); W(200); o=g.locator('.list:popover-open button').all_inner_texts(); g.click('.list:popover-open button >> nth=0'); W(500); h=rec('habits','name','Write a page'); n=g.inner_text('.notice'); shot('moved'); g.click('.notice button'); W(500); return o,h['visionId'],h['goalId'],n,rec('habits','name','Write a page')['goalId']==G[0]['id']
    step('move and undo',f)
    def f():
        g.click('dialog[open] >> text="Complete"'); W(200); g.click('text="Complete anyway"'); W(700); h=rec('habits','name','Write a page'); x=rec('goals','name','Grow my newsletter'); r=[x['doneDay']==D(0),h['goalId'],h['color'],h['areaId'],g.locator('dialog[open]').count(),g.locator('.completed summary').inner_text()]; shot('completed'); g.click('.notice button'); W(500); x=rec('goals','name','Grow my newsletter'); return r,x['doneDay'],rec('habits','name','Write a page')['goalId']==x['id']
    step('complete anyway and undo',f)
    def f(): g.click('text="Go further"'); W(300); shot('further'); g.fill('dialog[open] .field input','5000'); g.click('dialog[open] .primary'); W(500); x=rec('goals','name','Grow my newsletter'); return len(x['stages']),x['from'],x['target'],g.inner_text('.goal-stage'),len([y for y in tab('goals') if not y['deleted']])
    step('go further',f)
    # tasks
    go('tasks'); shot('tasks',full_page=True)
    step('columns',lambda:(g.locator('.task-heads button').all_inner_texts(),g.locator('.group-name').all_inner_texts()))
    def f():
        g.click('.task-heads >> text="Priority"'); W(200); r=[g.locator('.task-heads').inner_text().replace('\n',' | '),g.inner_text('[aria-label="Sort by"]')]; g.click('[aria-label="Filter"]'); W(200); g.click('text="+ Add a rule"'); W(150)
        g.click('.rule [aria-label="Field"]'); W(150); g.click('.list:popover-open button:has-text("Priority")'); W(150); g.click('.rule [aria-label="Priority"]'); W(150); g.click('.list:popover-open button:has-text("High")'); g.click('.list:popover-open button:has-text("Medium")'); W(150); g.keyboard.press('Escape'); W(150)
        g.click('text="+ or where"'); W(150); g.locator('.rule').nth(1).locator('.pick >> nth=1').click(); W(150); g.click('.list:popover-open button:has-text("No date")'); W(150); g.keyboard.press('Escape'); W(150); shot('filter'); g.keyboard.press('Escape'); W(200); r.append(g.locator('.task-line .task-title').all_inner_texts()); return r
    step('sort and filter',f)
    def f():
        g.click('[aria-label="Save as a view"]'); W(200); g.fill('.name-form input','Important'); g.keyboard.press('Enter'); W(300); r=[g.inner_text('.view-pick')]; g.click('.view-pick'); W(200); shot('views'); r.append(g.locator('.view-row').all_inner_texts()); g.click('.view-row button:text-is("All")'); W(300); r+=[g.locator('.task-line .task-title').count()]; g.click('.view-pick'); W(150); g.click('[aria-label="Delete Not linked to a goal"]'); W(300); r.append(g.inner_text('.notice')); return r
    step('views',f)
    def f():
        g.click('[aria-label="Group by"]'); W(150); g.click('.list:popover-open button:has-text("Priority")'); W(300); A=mid(g.locator('.task-line:has-text("Buy a birthday gift")'),200); H=g.locator('.list-group-box:has-text("High")'); drag(A,mid(H,300,20),True); shot('group-drag'); g.mouse.up(); W(400); return rec('tasks','id','in')['priority']
    step('drag to a group',f)
    def f():
        g.click('text="Add task"'); W(300); g.fill('dialog[open] input >> nth=0','Send invoice'); g.click('dialog[open] >> text="Tomorrow"'); g.fill('[aria-label="Time"]','9:15'); W(100); g.click('dialog[open] .primary'); W(500); t=rec('tasks','title','Send invoice'); return t['day']==D(1),t['start']
    step('add task window',f)
    # projects
    go('projects')
    def f():
        g.click('text="Add project"'); W(300); g.fill('dialog[open] .name-row input','Plan the move'); g.fill('[aria-label="Step 1"]','Find boxes'); g.keyboard.press('Enter'); g.keyboard.type('Call movers'); shot('new-project',full_page=True); g.click('dialog[open] .primary'); W(600); x=rec('tasks','title','Plan the move'); return x['isProject'],[t['title'] for t in tab('tasks') if t['projectId']==x['id']]
    step('new project',f); shot('projects',full_page=True)
    def f(): g.click('.project:has-text("Plan the move") .edit'); W(300); g.fill('[aria-label="Step 1"]','Buy boxes'); g.click('[aria-label="Remove step 2"]'); g.click('dialog[open] .choice >> text="Persistent list"'); g.click('dialog[open] .primary'); W(600); x=rec('tasks','title','Plan the move'); return x['persistent'],[(t['title'],t['deleted']) for t in tab('tasks') if t['projectId']==x['id']]
    step('edit project steps',f)
    # habits
    go('habits'); shot('habits',full_page=True)
    def f():
        x=g.locator('.habit-row:has-text("Read") .cell').nth(5); x.click(button='right'); W(400); r=[g.locator('.amount-pop').count()]; shot('amount'); g.fill('.amount-pop input','44'); g.keyboard.press('Enter'); W(400); r.append(rec('checkins','id','read:'+D(-1))['amount']); return r
    step('right-click a day',f)
    def f():
        g.click('.habit-name:has-text("Read")'); W(400); r=[g.inner_text('.view-title')]; shot('view-habit',full_page=True); g.click('dialog[open] >> text="Edit"'); W(300); g.click('text="Cancel"'); W(300); r.append(g.locator('.view-title').count()); g.click('text="Close"'); W(200); return r
    step('habit view and back from edit',f)
    def f():
        ord=lambda:g.locator('.habit-row .line-name').all_inner_texts(); a=ord(); drag(mid(g.locator('.habit-row:has-text("Workout")'),120),mid(g.locator('.line-group:has-text("Learning") .habit-row'),120)); h=rec('habits','id','gym'); return a,ord(),h['areaId']
    step('drag habit to an area',f)
    # calendar
    go('calendar')
    def f():
        d=g.locator(f'.all-day[data-day="{D(0)}"]'); r=[d.locator('.frog-ask').inner_text().replace('\n',' ')]; drag(mid(d.locator('.frog button')),mid(d.locator('.chip:has-text("Write chapter")'),60),True); shot('cal-frog'); g.mouse.up(); W(500); r+=[rec('tasks','title','Write chapter one')['frog']==D(0),d.locator('.frog-ask').count(),d.locator('.chip').first.inner_text().replace('\n',' ')]; return r
    step('frog in the week',f); shot('calendar',full_page=True)
    def f(): x=g.locator(f'.time-col[data-day="{D(0)}"]').bounding_box(); g.mouse.click(x['x']+30,x['y']+48*13+10); W(300); r=g.inner_text('dialog[open] h2'),g.input_value('[aria-label="Time"]'); g.click('text="Cancel"'); W(150); return r
    step('click an hour',f)
    # notes
    go('notes')
    def f():
        g.click('text="New note"'); W(300); g.keyboard.type('Ideas for the book'); g.keyboard.press('Enter'); g.keyboard.type('Start with the sea.'); W(700); g.click('text="New note"'); W(300); g.keyboard.type('Groceries'); W(700); r=[g.locator('.note-list strong').all_inner_texts()]
        g.click('.note-list button:has-text("Ideas")'); W(200); g.click('text="Pin to top"'); W(300); g.click('.note-list button:has-text("Groceries")'); W(200); g.locator('.note-editor textarea').press('End'); g.keyboard.type('\nmilk'); W(700); r.append(g.locator('.note-list strong').all_inner_texts()); g.click('text="Tasks’ notes"'); W(300); r.append(g.locator('.note-list button').all_inner_texts()); shot('notes'); g.fill('[aria-label="Search notes"]','sea'); W(200); r.append(g.locator('.note-list strong').all_inner_texts()); g.fill('[aria-label="Search notes"]','')
        g.click('.note-list button:has-text("Bring the card")'); W(200); g.click('.note-tools .tag'); W(300); r.append(g.inner_text('.view-title')); g.click('dialog[open] >> text="Close"'); W(200); g.click('.note-tools >> text="Delete"'); W(300); r.append((g.inner_text('.notice'),g.locator('.note-list li').count())); g.click('.notice button'); W(300)
        g.click('text="New note"'); W(300); go('today'); W(400); r.append(('blank left',len([n for n in tab('notes') if not n['text'].strip()]))); return r
    step('notes',f)

    go('today')
    def f(): L0.locator('.task-open:has-text("Client call")').click(); W(300); g.click('dialog[open] >> text="Edit"'); W(300); g.click('text="Delete task"'); W(600); r=[g.locator('dialog[open]').count(),g.inner_text('.notice')]; g.click('.notice button'); W(500); return r+[g.locator('dialog[open]').count(),L0.locator('.task-open:has-text("Client call")').count()]
    step('delete from view, undo',f)
    go('vision')
    def f(): g.click('.vision-card'); W(300); g.click('text="I achieved this"'); W(300); a=g.inner_text('.ask[open] h2'); g.click('text="Complete anyway"'); W(600); r=[a,g.locator('.completed summary').inner_text(),rec('goals','name','Grow my newsletter')['visionId']]; g.click('.notice button'); W(400); return r+[bool(rec('goals','name','Grow my newsletter')['visionId'])]
    step('achieve a vision',f)
    go('projects')
    def f(): g.click('.project:has-text("Create a website") .project-open'); W(300); g.locator('dialog[open] .children .check').first.click(); W(500); g.click('dialog[open] >> text="Finish project"'); W(500); r=[g.locator('dialog[open]').count(),rec('tasks','id','web')['doneDay']==D(0),g.locator('.completed summary').inner_text()]; g.click('.completed summary'); W(200); shot('projects-done',full_page=True); return r
    step('finish a project in its window',f)
    go('calendar'); g.click('.plan-tools >> text="Day"'); W(300); shot('cal-day'); g.click('.plan-tools >> text="Month"'); W(300); shot('cal-month',full_page=True)
    # menu
    go('settings')
    def f():
        g.click('text="Edit the menu"'); W(300); shot('menu-editor',full_page=True); row=lambda n:g.locator(f'.menu-row:has(input[placeholder="{n}"])'); A=mid(row('Dashboard').locator('.menu-grip')); B=mid(row('Goals')); drag(A,(B[0],B[1]+24),True); shot('menu-drag'); g.mouse.up(); W(300)
        r=[g.evaluate("JSON.parse(localStorage['yagmi-prefs']).menu.items.map(x=>typeof x=='string'?x:x.name+': '+x.pages.join())")]; g.click('text="Add a group"'); W(200); g.fill('[aria-label="Name of the group"] >> nth=-1','Mind'); g.click('[aria-label="Group of Notes"]'); W(200); g.click('.list:popover-open button:has-text("Mind")'); W(200); row('Goals').locator('.menu-grip').focus(); g.keyboard.press('ArrowUp'); W(200); g.locator('.menu-box >> nth=0').locator('text="Ungroup"').click(); W(200)
        r.append(g.evaluate("JSON.parse(localStorage['yagmi-prefs']).menu.items.map(x=>typeof x=='string'?x:x.name+': '+x.pages.join())")); g.click('dialog[open] >> text="Close"'); W(200); r.append(g.locator('nav > *').all_inner_texts()); g.evaluate("scrollTo(0,0)"); shot('menu-after'); return r
    step('menu editor',f)
    go('dashboard'); shot('dashboard',full_page=True); go('vision'); shot('vision',full_page=True)
    def f():
        with g.expect_download() as d: go('settings'); g.click('text="Save a backup"')
        d.value.save_as(out+'/backup.json'); j=json.load(open(out+'/backup.json')); c2=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); m=c2.new_page(); m.on('pageerror',lambda e:errs.append('phone '+str(e))); m.goto(U); m.wait_for_timeout(900); m.click('text="Later"'); m.goto(U+'#settings'); m.wait_for_timeout(400); m.set_input_files('.file input',out+'/backup.json'); m.wait_for_timeout(1200); r=[j['version'],m.inner_text('.notice'),len(json.dumps([sorted((x['id'] for x in m.evaluate(ALL,'tasks'))),sorted(x['id'] for x in tab('tasks'))]))>0 and len(m.evaluate(ALL,'tasks'))==len(tab('tasks'))]
        wide=[]
        for pg in ['today','dashboard','projects','tasks','calendar','vision','goals','habits','notes','settings']:
            m.goto(U+'#'+pg); m.wait_for_timeout(450); m.screenshot(path=f'{out}/m-{pg}.png'); w=m.evaluate('document.documentElement.scrollWidth'); wide+= [(pg,w)] if w>390 else []
        m.goto(U+'#today'); m.wait_for_timeout(400); cdp=c2.new_cdp_session(m); l=m.locator('.task-open:has-text("Dentist")'); l.scroll_into_view_if_needed(); bx=l.bounding_box(); P=[{'x':bx['x']+60,'y':bx['y']+15}]
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':P}); m.wait_for_timeout(650); cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); m.wait_for_timeout(500); r.append(('hold edits',m.locator('dialog[open] h2').inner_text())); m.screenshot(path=f'{out}/m-edit.png'); m.click('text="Cancel"'); m.wait_for_timeout(300); l.tap(); m.wait_for_timeout(400); r.append(('tap views',m.locator('.view-title').count(),m.locator('dialog[open]').count())); m.screenshot(path=f'{out}/m-view.png'); m.click('text="Close"'); m.wait_for_timeout(200)
        m.locator('.frog button >> nth=0').tap(); m.wait_for_timeout(300); r.append(('tap frog',m.locator('.frog-pop').count())); m.keyboard.press('Escape'); m.goto(U+'#habits'); m.wait_for_timeout(500); x=m.locator('.habit-row:has-text("Read") .cell').nth(4); x.scroll_into_view_if_needed(); bx=x.bounding_box(); P=[{'x':bx['x']+15,'y':bx['y']+15}]; cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':P}); m.wait_for_timeout(650); cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); m.wait_for_timeout(400); r.append(('hold a day',m.locator('.amount-pop').count())); r.append(('too wide',wide)); return r
    step('backup to a phone',f)
    g.evaluate("(()=>{const p=JSON.parse(localStorage['yagmi-prefs']);p.theme='light';localStorage['yagmi-prefs']=JSON.stringify(p)})()"); g.goto(U); g.reload(); W(900); shot('light-today',full_page=True); go('notes'); shot('light-notes'); go('tasks'); shot('light-tasks',full_page=True); go('goals'); g.click('.goal .project-open'); W(400); shot('light-goal',full_page=True)
    c.set_offline(True); g.goto(U+'#today'); g.reload(); W(900); print('offline',g.locator('.line').count())
    print('ERRORS',errs)
finally: srv.kill()
