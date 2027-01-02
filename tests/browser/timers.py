"""Timers, routines, logs, pending tasks and holiday mode, used like a person would. Every day is December 31, 2026."""
import io, math, os, re, struct, wave
from playwright.sync_api import sync_playwright
from common import ALL, CHROME, D, DIST, OUT as out, SAMPLE, Steps, context, pause, serve
def near(texts, seconds, within=12):
    """A clock goes on while a test clicks, and a slow machine needs longer for it. A time that is almost the expected one reads as '~'."""
    def one(m):
        total = 0
        for n in re.findall(r'\d+', m[0]): total = total * 60 + int(n)
        return '~' if abs(total - seconds) <= within else m[0]
    return [re.sub(r'(?:\d+:)?\d+:\d\d|(?:\d+ ?h ?)?(?:\d+ ?m(?:in)? ?)?\d+ ?s\b', one, t) for t in texts]
U = serve(DIST, 4312); S = Steps('timers')
# Counts what is played: every sound starts at least one of these.
LISTEN = "window.played=0;for(const k of ['createOscillator','createBufferSource']){const f=AudioContext.prototype[k];AudioContext.prototype[k]=function(){window.played++;return f.call(this)}}"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required']); c = context(b, viewport={'width': 1280, 'height': 1100}); c.add_init_script(LISTEN); g = c.new_page(); errs = []
    g.set_default_timeout(4000); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and errs.append(m.text)); W = pause(g); key = g.keyboard.press
    tab = lambda t: [x for x in g.evaluate(ALL, t) if not x['deleted']]; hid = lambda name: next(h['id'] for h in tab('habits') if h['name'] == name)
    go = lambda x: (g.goto(U + '#' + x), W(450)); see = lambda s: g.locator(s).all_inner_texts(); box = lambda s: g.locator(s).count(); top = lambda s: g.click(f'dialog[open] >> text="{s}"'); pick = lambda s: g.click(f'.timer-tabs button:text-is("{s}")')
    amount = lambda name: next((x['amount'] for x in tab('checkins') if x['id'] == f'{hid(name)}:{D(0)}'), None); clock = lambda: (tab('clock') or [None])[0]
    def later(seconds): g.clock.fast_forward(int(seconds * 1000)); W(600)
    def fresh(): [(key('Escape'), W(150)) for _ in range(3)]; g.evaluate("()=>new Promise(r=>{const q=indexedDB.open('yagmi');q.onsuccess=()=>{const t=q.result.transaction('clock','readwrite');t.objectStore('clock').clear();t.oncomplete=()=>{q.result.close();r()}}})"); g.reload(); W(700)
    def step(name, f):
        if S.run(name, f): return
        g.screenshot(path=f'{out}/fail-timers-{name.replace(" ", "-")[:30]}.png'); fresh()
    def link(name): g.fill('.link-pop input', name); W(150); g.click('.link-pop button:has(small) >> nth=0'); W(250)
    g.goto(U); W(900); g.click('text="Later"'); go('settings'); g.set_input_files('.file input', SAMPLE); W(7500)

    # ---- Stopwatch ----
    def f():
        go('today'); g.hover('.line:has-text("Deep work")'); g.click('.line:has-text("Deep work") .hover-sign button'); W(300); r = see('.notice span'), near(see('.mini-clock'), 0); later(3900)
        g.click('.mini-clock'); W(300); pick('Timer'); W(200); r += (near(see('dialog[open] p, dialog[open] button'), 3900),); top('OK'); pick('Logs'); W(200); r += (see('.timer-tabs [aria-pressed=true]'),); pick('Stopwatch'); W(200); return r
    step('start from a habit, one clock at a time', f)
    def f():
        g.click('text="Lap"'); W(100); r = see('.controls .side'); g.click('.round'); W(200); r += see('.controls .side'); g.click('text="Finish"'); W(300); g.click('text="+ Link something else"'); link('read'); return r, see('.adds-name'), g.locator('.adds-field input').evaluate_all('a=>a.map(x=>x.value)')
    step('finish asks, with everything filled in that is known', f)
    def f(): g.fill('[aria-label^="Add to Read"]', '12'); W(100); r = see('.adds-name small'); top('Save'); W(700); l = tab('timeLogs')[0]; return r, amount('Deep work'), amount('Read'), [(x['name'], x['amount'], round(x['seconds'] / 60)) for x in l['links']], l['start'], clock(), see('.notice span')
    step('save adds to both habits and leaves one log', f)
    def f():
        g.click('.round'); W(400); g.click('.round'); W(150); g.click('text="Finish"'); W(250); r = g.locator('dialog[open] .primary').is_disabled(), see('dialog[open] .hint'); top('Cancel'); W(200); g.click('text="Reset"'); W(200); r += (see('dialog[open] h2'),); top('Cancel'); r += (box('.round'),); g.click('text="Reset"'); W(200); g.click('dialog[open] .destroy'); W(300); return r, clock(), len(tab('timeLogs'))
    step('without a link it can’t be saved, and reset asks', f)
    def f():
        g.click('.bell'); W(200); g.click('text="Ring again and again"'); W(150); g.fill('[aria-label="How often"]', '10'); g.click('.ring-every >> text="seconds"'); W(200); key('Escape'); W(200); g.click('.round'); W(300); n = g.evaluate('played'); later(10); m = g.evaluate('played'); later(4); k = g.evaluate('played'); fresh(); g.click('.bell'); W(200); g.click('text="Ring again and again"'); key('Escape'); return m > n, k == m
    step('a stopwatch can ring every so often', f)

    # ---- Timer ----
    def f():
        pick('Timer'); W(200); [key(k) for k in '8000']; W(100); r = [g.get_attribute('.digits.set', 'aria-label')]; g.click('[aria-label="Take back the last digit"]'); W(80); r.append(g.get_attribute('.digits.set', 'aria-label')); g.click('[aria-label="Clear"]'); W(80); r.append(g.locator('.round').is_disabled())
        g.click('.pad [data-key="1"]'); g.click('.pad [data-key="00"]'); W(100); key('Enter'); W(400); r.append(near(see('.digits'), 60)); g.click('.longer'); W(200); r.append(near(see('.digits'), 120)); return r
    step('type a time and start it', f)
    def f():
        n = g.evaluate('played'); later(119); W(900); r = [see('.end-window h2'), see('.end-window button'), g.evaluate('played') > n, g.evaluate('document.activeElement.tagName')]; n = g.evaluate('played'); later(7); r.append(g.evaluate('played') > n); g.click('.end-window h2'); W(200); n = g.evaluate('played'); later(14); r.append(g.evaluate('played') == n); top('+1:00'); W(300); r.append(near(see('.digits'), 60)); return r
    step('it rings again and again until something is pressed', f)
    def f():
        later(61); top('Link it'); W(200); r = [see('.end-window .dialog-actions button')]; top('Later'); W(250); g.click('a[href="#today"]'); W(300); r += [see('.mini-clock')]; g.click('.mini-clock'); W(250); top('Stop'); W(300); return r, clock(), len(tab('timeLogs'))
    step('the question can wait, and stop logs nothing', f)
    def f():
        go('timers'); pick('Timer'); key('5'); key('0'); key('0'); W(80); g.click('.link-chips button'); W(200); link('deep work'); key('Enter'); W(300); r = [see('.clock-icon')]; g.goto('about:blank'); g.clock.fast_forward(60_000); g.goto(U + '#today'); W(700); r += [near(see('dialog[open] h2, dialog[open] p'), 240), see('dialog[open] button')]; top('Stay here'); W(200)
        g.goto('about:blank'); g.clock.fast_forward(600_000); g.goto(U + '#today'); W(700); r += [see('dialog[open] h2'), see('.adds-name small')]; n = amount('Deep work'); top('Save'); W(600); return r, n, amount('Deep work')
    step('closing the app and coming back', f)
    def f():
        go('timers'); pick('Timer'); key('3'); key('Enter'); W(300); later(4); top('Link it'); W(200); top('Link it to…'); W(200); g.fill('.link-pop input', 'Sing in the rain'); W(150); g.click('.link-pop >> text="+ Habit"'); W(400); r = [g.input_value('dialog[open] .name-row input')]; top('Add habit'); W(600); r += [see('.adds-name')]; top('Discard'); W(300); r += [see('.notice span')]; g.click('.notice >> text="Undo"'); W(400); r += [see('.end-window h2')]; top('Discard'); W(300); return r, clock()
    step('link to something that doesn’t exist yet, and undo a discard', f)

    # ---- Routines ----
    def f(): pick('Routines'); W(300); return see('.type-open'), box('.type-line')
    step('the routines that come with the app', f)
    def f():
        g.click('.type-card:has-text("Pomodoro round") .type-icon'); W(250); r = [see('.overview-steps > li')]; top('Start'); W(300); r += [see('.clock-step'), see('.controls .side')]; later(600); g.click('text="Skip"'); W(250); r += [see('.clock-step')]; later(300); r += [see('.end-window h2, .end-window .hint'), g.input_value('.rounds input'), g.locator('.end-window .primary').is_disabled()]; top('Discard'); W(300); return r, clock()
    step('a skipped round is no round, and its rest isn’t counted', f)
    def f():
        r = []; g.click('.type-card:has-text("Full Pomodoro") .type-icon'); W(250); top('Start'); W(300)
        for i in range(3): r += [see('.clock-of')]; later(1500); r += see('.clock-step'); n = g.evaluate('played'); later(300); r += [see('.clock-step'), g.evaluate('played') > n, see('.go-on')]; g.click('.go-on'); W(200)
        later(1500); later(900); g.fill('.rounds input', '3'); W(100); r += [see('.end-window h2')]; top('Save'); W(500); l = tab('timeLogs')[-1]; return r, [x['rounds'] for x in tab('timeLogs') if x['rounds']], [x['seconds'] for x in tab('timeLogs') if x['rounds']]
    step('a full Pomodoro waits after every break, and its rounds can be corrected', f)
    def f(): go('dashboard'); return see('.scores:has(h2:text-is("Pomodoro")) .hint, .scores:has(h2:text-is("Pomodoro")) figcaption')
    step('the dashboard counts the rounds', f)
    def f():
        go('timers'); pick('Routines'); W(200); g.click('text="+ New routine"'); W(300); top('Create routine'); W(100); r = [see('dialog[open] .problem')]; g.fill('dialog[open] .name-row input', 'Morning'); g.fill('[aria-label="Name of the step"]', 'Shower'); g.click('.step-part >> text="Until I continue"'); W(100)
        g.click('dialog[open] >> text="+ Repeat"'); W(150); names = g.locator('[aria-label="Name of the step"]'); names.nth(1).fill('Stretch'); g.locator('.repeat-part [aria-label$="seconds"]').first.fill('5'); g.locator('.repeat-part [aria-label$="minutes"]').first.fill('0'); g.click('.repeat-part >> text="Rest between"'); W(100); g.locator('.repeat-part [aria-label="Rest between: minutes"]').fill('0'); g.locator('.repeat-part [aria-label="Rest between: seconds"]').fill('2')
        g.click('.part-list >> nth=0 >> .adds-part >> nth=-1 >> text="+ Step"'); W(150); g.locator('[aria-label="Name of the step"]').last.fill('Read'); g.locator('.step-part').last.locator('text="Colour, sound, link…"').click(); W(100); g.locator('.step-part').last.locator('.link-chips button').click(); W(200); link('deep work')
        top('Create routine'); W(500); return r, next([(x['kind'], x.get('name'), x.get('seconds'), x.get('times'), x.get('rest'), len(x.get('links', []))) for x in y['items']] for y in tab('routines') if y['name'] == 'Morning')
    step('make a routine with a step without a time and a box', f)
    def f():
        g.click('.type-card:has-text("Morning") .type-icon'); W(250); r = [see('dialog[open] > .hint')]; top('Start'); W(200); later(90); r += [near(see('.digits'), 90), see('.go-on')]; g.click('.go-on'); W(200); r += [see('.clock-step'), see('.coming li')]; later(3 * 5 + 2 * 2); r += [see('.clock-step')]; n = amount('Deep work'); later(60); r += [near(see('.end-window h2'), 170), see('.adds-name')]; top('Save'); W(500); return r, n, amount('Deep work')
    step('a step gives its own time to its own link', f)
    def f():
        g.click('.type-card:has-text("Morning") .type-icon', button='right'); W(300); up = lambda n: g.locator(f'[aria-label="Move {n} up"]').click(); up('Read'); W(100); r = [see('.repeat-part .step-part input[aria-label="Name of the step"]') and g.locator('.repeat-part [aria-label="Name of the step"]').evaluate_all('a=>a.map(x=>x.value)')]; up('Read'); up('Read'); W(100); r += [g.locator('[aria-label="Name of the step"]').evaluate_all('a=>a.map(x=>x.value)')]; top('Cancel'); W(250); return r
    step('a step goes into a box and out of it', f)
    def f():
        g.click('text="+ New group"'); W(300); g.fill('.group-title', 'Early'); key('Enter'); W(300); a = g.locator('.type-card:has-text("Morning") .type-icon').bounding_box(); z = g.locator('.drop-here').bounding_box(); g.mouse.move(a['x'] + 5, a['y'] + 5); g.mouse.down(); g.mouse.move(a['x'] + 20, a['y'] + 15, steps=4); g.mouse.move(z['x'] + 60, z['y'] + 20, steps=12); W(250); g.mouse.up(); W(500)
        r = [see('.routine-group:has(.group-title) .type-card strong')]; g.hover('.routine-group'); g.click('[aria-label^="Delete the group"]'); W(400); return r, see('.routine-group'), see('.type-card strong')
    step('a group takes a routine, and gives it back', f)
    def f():
        card = '.type-card:has-text("Pomodoro round")'; g.hover(card); r = [g.locator(f'{card} [data-sign=trash]').is_disabled()]; g.click(f'{card} [data-sign=hide]'); W(300); r += [see('.type-card strong')]; g.click('[aria-label="Hidden routines"]'); W(200); g.click('.list:popover-open button'); W(300); g.hover('.type-card:has-text("Tabata")'); g.click('.type-card:has-text("Tabata") [data-sign=trash]'); W(200); g.click('dialog[open] .destroy'); W(300); return r, see('.type-card strong')
    step('hide a Pomodoro, delete Tabata', f)

    # ---- Sounds ----
    def sound(seconds):
        f = io.BytesIO(); w = wave.open(f, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(22050); w.writeframes(b''.join(struct.pack('<hh', *(2 * [int(9000 * math.sin(i / 8))])) for i in range(int(22050 * seconds)))); return f.getvalue()
    def f():
        pick('Timer'); g.click('.bell'); W(200); g.click('.bell-pop .pick'); W(200); r = [box('.sound-pop > div button')]; g.set_input_files('.add-sound input', {'name': 'My song.wav', 'mimeType': 'audio/wav', 'buffer': sound(45)}); W(900); r += [g.input_value('[aria-label="Name of the sound"]'), box('.cut-from')]; g.fill('.cut-from', '10'); W(100); g.click('text="Keep it"'); W(1500); s = tab('sounds')[0]
        back = g.evaluate("async d=>{const r=await fetch(d),b=await new OfflineAudioContext(1,1,48000).decodeAudioData(await r.arrayBuffer());let m=0;for(const v of b.getChannelData(0))m=Math.max(m,Math.abs(v));return [Math.round(b.duration),b.numberOfChannels,m>.5]}", s['data']); r += [s['name'], s['data'][:15], len(s['data']) < 400_000, back]; key('Escape'); W(150); key('Escape'); W(150); return r
    step('a sound of one’s own is cut and made small', f)
    def f():
        g.click('.bell'); W(200); r = [see('.bell-pop .pick')]; g.click('.bell-pop .pick'); W(250); r += [see('.own-sound')]; g.click('.own-sound .sign'); W(250); g.click('dialog[open] .destroy'); W(400); r += [len(tab('sounds'))]; key('Escape'); W(150); g.click('.bell'); W(200); r += [see('.bell-pop .pick')]; key('Escape'); return r
    step('and can be deleted, also while it is used', f)

    # ---- Logs ----
    def f(): pick('Logs'); W(300); return see('.entry-line .task-title'), near(see('.log-time'), 170), see('.log-sum')
    step('the logs', f)
    def f():
        n = amount('Deep work'); g.click('text="Add a log"'); W(200); g.fill('[aria-label="How long: minutes"]', '20'); top('Link it to…'); W(200); link('deep work'); top('Add log'); W(250); r = [see('dialog[open] .ask-lines li'), see('dialog[open] .ask-three button')]; g.click('dialog[open].ask >> text="Save the log only"'); W(400); a = amount('Deep work') - n
        g.click('.entry-line:has-text("By hand") .task-open'); W(300); g.fill('[aria-label^="Add to Deep work"]', '15'); top('Save changes'); W(250); r += [see('dialog[open] .ask-three button')]; g.click('dialog[open] .ask-three .primary'); W(400); return r, a, amount('Deep work') - n
    step('a log by hand, without and then with the habit', f)
    def f():
        n = amount('Deep work'); row = '.entry-line:has-text("By hand")'; g.hover(row); g.click(f'{row} [data-sign=trash]'); W(250); r = [see('dialog[open] .ask-lines li'), see('dialog[open] .ask-three button')]; g.click('dialog[open] .destroy'); W(400); return r, amount('Deep work') - n, box(row)
    step('deleting it takes off what it added', f)
    def f(): g.click('[aria-label="Group by"]'); W(200); g.click('.list:popover-open button:text-is("Linked to")'); W(250); r = see('.group-name'); g.click('[aria-label="Group by"]'); W(200); g.click('.list:popover-open button >> nth=0'); W(200); g.fill('[aria-label="Search the logs"]', 'read'); W(200); r += see('.log-time'); g.fill('[aria-label="Search the logs"]', ''); return r
    step('group and search', f)
    def f(): go('habits'); g.click('.habit-name:has-text("Deep work")'); W(400); r = see('.time-spent .hint'), box('.time-spent .column'); key('Escape'); W(150); return r
    step('the time shows on the habit', f)

    # ---- Pending ----
    bar = lambda: g.get_attribute('.bar-track', 'aria-valuenow'); task = lambda title: next(t for t in tab('tasks') if t['title'] == title)
    def f():
        go('dashboard'); n = see('.columns .hint:has-text("done")'); go('today'); g.hover('.task:has-text("Dentist")'); g.click('.task:has-text("Dentist") .pending-sign button'); W(300); g.fill('.pending-what input', 'the insurance'); g.click('.pending-pop >> text="Done"'); W(300); r = [see('.task:has-text("Dentist") .task-facts')]; go('dashboard'); return n, see('.columns .hint:has-text("done")'), r, task('Dentist')['pending']['text']
    step('a pending task rests', f)
    def f():
        go('today'); g.click('.frog button >> nth=0'); W(200); g.click('.frog-pop button:has-text("Dentist")'); W(250); r = [see('dialog[open] h2, dialog[open] button')]; top('Make it active and choose it'); W(400); t = task('Dentist'); r += [t['pending'], t['frog'] == D(0)]; g.hover('.task:has-text("Dentist")'); g.click('.task:has-text("Dentist") .pending-sign button'); W(300); g.click('.pending-pop >> text="Done"'); W(200); r += [see('.notice span'), task('Dentist')['frog']]; return r
    step('it can’t be the frog', f)
    def f():
        g.hover('.task:has-text("Client call")'); g.click('.task:has-text("Client call") .pending-sign button'); W(250); g.click('.pending-pop >> text="or an item"'); W(200); link('renew'); key('Escape'); W(200); r = [see('.task:has-text("Client call") .task-facts')]; g.click('.task:has-text("Renew passport") .check'); W(900); r += [see('.notice span'), task('Client call')['pending']]; g.click('.task:has-text("Renew passport") .check'); W(700); r += [see('.task:has-text("Client call") .task-facts')]; g.click('.task:has-text("Renew passport") .check'); W(700); return r
    step('it opens when what it waits for is done, and waits again when that was a mistake', f)
    def f():
        go('tasks'); g.click('[aria-label="Saved views"], .filter-bar .pick >> nth=0'); W(200); g.click('.list:popover-open button:has-text("Pending"), .pop:popover-open button:has-text("Pending")'); W(300); r = see('.task-line:not(.task-heads) .task-title'); g.click('.filter-bar .pick >> nth=0'); W(200); g.click('.pop:popover-open button:text-is("All")'); W(200)
        g.click('.task-open:has-text("Dentist")', button='right'); W(300); g.click('dialog[open] >> text="Active"'); top('Save changes'); W(400); return r, task('Dentist')['pending'], len(task('Dentist')['waited'])
    step('a view for it, and back to active in the form', f)

    # ---- Holiday ----
    def f():
        go('today'); m = see('.momentum-score strong'); g.click('.holiday'); W(200); r = [see('dialog[open] h2, dialog[open] li')]; top('Cancel'); W(100); g.click('.holiday'); W(200); top('Confirm'); W(400); r += [box('.bars'), see('.on-holiday'), box('.week-columns b'), see('.momentum-score strong') == m, [(h['from'], h['to']) for h in tab('holidays')]]
        g.clock.fast_forward(5 * 86_400_000); g.reload(); W(700); r += [see('.momentum-score strong') == m, box('.week-columns b'), see('.overdue')]; g.click('.holiday'); W(200); r += [see('dialog[open] h2')]; top('Switch it off'); W(400); r += [[(h['from'], h['to']) for h in tab('holidays')], box('.on-holiday')]; return r
    step('holiday mode keeps momentum for five days', f)
    S.check('no errors', errs)
    b.close()
S.done()
