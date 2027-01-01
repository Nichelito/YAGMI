"""Notes, the journal and the evening: written, changed, put away, brought back and looked at, the way a person would."""
import datetime, json, os
from playwright.sync_api import sync_playwright
from common import ALL, CHROME, D, DIST, OLD, OUT as out, SAMPLE, T, Steps, context, pause, serve
U = serve(DIST, 4311); S = Steps('journal')
# Counts the notes that are played, without needing a speaker.
EARS = """(()=>{window.heard=0;const real=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){window.heard++;return real.call(this)}})()"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required']); c = context(b, viewport={'width': 1360, 'height': 1100}); c.add_init_script(EARS); g = c.new_page(); errs = []
    g.set_default_timeout(4000); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and errs.append(m.text)); W = pause(g)
    shot = lambda n, **k: g.screenshot(path=f'{out}/{n}.png', **k)
    tab = lambda t: [x for x in g.evaluate(ALL, t) if not x['deleted']]
    go = lambda x: (g.goto(U + '#' + x), W(500)); texts = lambda q: g.locator(q).all_inner_texts(); typed = g.keyboard.type; key = g.keyboard.press
    note = lambda title: next((n for n in tab('notes') if n['text'].split('\n')[0] == title), None)
    entry = lambda t, n=0: next((e for e in tab('entries') if e['templateId'] == t and e['day'] == D(n)), None)
    titles = lambda: texts('.note-list strong'); windows = lambda: g.locator('dialog[open]').count()
    def step(name, f):
        if S.run(name, f): return
        shot('fail-' + name.replace(' ', '-')[:30]); [(key('Escape'), W(150)) for _ in range(3)]; g.reload(); W(700)
    def place(name): g.click(f'.places >> text="{name}"'); W(300)
    def sure(yes=True): r = g.inner_text('.ask.sure p'); g.click('.ask.sure >> text="Delete for good"' if yes else '.ask.sure >> text="Cancel"'); W(400); return r
    def heard(f): g.evaluate('window.heard=0'); f(); W(400); return g.evaluate('window.heard')
    g.goto(U); W(1000); g.click('text="Later"'); go('settings'); g.fill('input[placeholder="Bruce"]', 'Ann'); key('Enter'); W(200); g.set_input_files('.file input', SAMPLE); W(800)

    # notes
    def f():
        go('notes'); g.click('text="New note"'); W(700); typed('Trip'); key('Enter'); typed('Pack '); g.click('[aria-label="Bold (Ctrl+B)"]'); typed('light'); g.click('[aria-label="Bold (Ctrl+B)"]'); typed(' & fast, 2 < 3'); key('Enter')
        g.click('[aria-label="Checklist"]'); typed('Tickets'); key('Enter'); typed('Passport'); key('Enter'); key('Enter'); g.click('[aria-label="Title"] >> nth=0'); typed('Later'); key('Enter'); typed('- one'); key('Enter'); typed('two'); W(600)
        g.locator('.note-body input').first.check(); W(600); shot('note-rich'); r = [note('Trip')['text'], texts('.note-list button:first-child span')]; g.reload(); W(1000); g.click('.note-list button:has-text("Trip")'); W(600); return r + [g.inner_html('.note-body').count('<li'), g.locator('.note-body strong').inner_text(), g.locator('.note-body h2').inner_text(), g.locator('.note-body input').first.is_checked()]
    step('formatting is kept', f)
    def f():
        g.click('.note-body h2'); key('End'); key('Enter'); typed('site'); key('Shift+Home'); g.click('[aria-label="Link"]'); W(200); typed('example.org/a'); key('Enter'); W(600); r = ['[site](https://example.org/a)' in note('Trip')['text']]
        g.click('.note-tools [aria-label="Hide the list"]'); W(200); r += [g.locator('.note-list').is_visible()]; shot('note-wide'); g.click('[aria-label="Show the list"]'); W(200); return r + [g.locator('.note-list').is_visible()]
    step('a link, and more room', f)
    def f():
        go('today'); g.click('.task-open:has-text("Dentist")'); W(300)
        for t in ['Card', 'Bill']: g.locator('dialog[open] .note-block .add').click(); W(500); typed(t); key('Enter'); typed('about it'); g.click('.note-window .primary'); W(500)
        r = [texts('.note-card strong')]; g.click('.note-card:has-text("Card")'); W(500); typed(' now'); key('Control+Enter'); W(500); r += [sorted(n['text'] for n in tab('notes') if n['link'])]; shot('item-notes')
        g.click('dialog[open] .check >> nth=0'); W(600); key('Escape'); W(300); go('notes'); g.click('[aria-label="Filter"]'); g.click('text="On tasks"'); key('Escape'); W(300); r += [titles()]
        place('Archive'); r += [titles(), g.inner_text('h1')]; g.click('.note-list button:has-text("Bill")'); W(500); shot('note-archive'); r += [g.inner_text('.note-owner')]; g.click('.note-tools >> text="Put back"'); W(400); place('Notes'); return r + [titles()]
    step('notes follow a finished task', f)
    def f():
        r = []; go('today'); g.click('.task-open:has-text("Dentist")'); W(300); g.click('dialog[open] .check >> nth=0'); W(400); key('Escape'); W(200); go('notes'); r += [sorted(titles())]
        g.click('.note-list button:has-text("Trip")'); W(500); g.click('.note-tools >> text="Delete"'); W(400); r += [g.inner_text('.notice span'), 'Trip' in titles()]; place('Trash'); r += [titles(), texts('.note-list small')]
        g.click('.note-list button:has-text("Trip")'); W(500); r += [g.locator('.note-body').get_attribute('contenteditable'), g.locator('.writing-tools').count()]; shot('note-trash'); g.click('text="Restore"'); W(400); r += [titles()]; place('Notes'); r += ['Trip' in titles()]
        go('today'); g.click('.task-open:has-text("Dentist")', button='right'); W(300); g.click('text="Delete task"'); W(500); go('notes'); r += [titles()]; place('Trash'); r += [sorted(titles())]; g.click('text="Empty the trash"'); W(200); shot('notes-sure'); r += [sure(False), len(titles())]; g.click('text="Empty the trash"'); W(200); sure(); return r + [titles(), len(tab('notes'))]
    step('the trash', f)

    # the journal
    def f():
        go('journal'); shot('journal-empty'); g.click('text="Add Entry"'); W(300); r = [texts('.type-open strong'), g.locator('.type-more button').all_inner_texts()]; g.click('.type-open:has-text("3-FR")'); W(300); r += [texts('dialog[open] .start-day')]; g.click('dialog[open] >> text="Cancel"'); W(200); r += [g.inner_text('dialog[open] h2')]
        g.click('.type-open:has-text("3-FR")'); W(300); g.click('text="Change"'); W(200); g.click('.month button[aria-label="Dec 20, 2026"], .month button:not([data-out="true"]):text-is("20")'); W(200); r += [g.locator('.month').count(), texts('dialog[open] .start-day')]; g.click('text="Start"'); W(300)
        r += [texts('.stepper button'), g.locator('text="Previous"').count()]; typed('Woke up, worked'); g.click('text="Next"'); W(200); g.click('text="Next"'); W(200); typed('Calm'); W(200); shot('journal-steps'); r += [g.locator('.write-window .primary').is_disabled(), g.inner_text('.write-missing')]; g.click('text="Save for later"'); W(400)
        return r + [windows(), texts('.entry-line strong'), texts('.entry-line .incomplete'), entry('3-fr', -11)['answers'], entry('3-fr', -11)['done']]
    step('an entry in steps, left for later', f)
    def f():
        g.click('.entry-line .task-open'); W(300); r = [windows(), g.locator('.read-part').count(), texts('.given')]; shot('journal-read'); g.click('.given.nothing'); W(300); r += [g.inner_text('.write-window .asked')]; typed('Mostly'); g.click('.stepper button >> nth=2'); W(200); r += [heard(lambda: g.click('text="Complete"')) > 3]; W(300)
        return r + [windows(), texts('.entry-line .incomplete'), entry('3-fr', -11)['done'], g.inner_text('.notice span'), texts('.journal-counts b'), (key('Escape'), W(200), windows())[2]]
    step('completed later', f)
    def f():
        r = []; start = lambda t: (g.click('text="Add Entry"'), W(200), g.click(f'.type-open:has-text("{t}")'), W(200), g.click('dialog[open] >> text="Start"'), W(300))
        start('Free'); g.click('text="Save for later"'); W(400); r += [windows(), len(tab('entries'))]; start('Analog'); r += [g.locator('.write-window .primary').is_disabled()]; g.click('text="Complete"'); W(400); r += [entry('analog')['answers'], texts('.entry-line strong'), g.locator('.incomplete').count()]
        start('Analog'); r += [g.inner_text('dialog[open] h2')]; g.click('dialog[open] >> text="Cancel"'); W(200); r += [g.locator('.start-day').count()]; g.click('dialog[open] >> text="Start"'); W(200); g.click('text="Open it"'); W(300); r += [g.locator('.given.nothing').count(), windows()]; key('Escape'); W(200); return r + [windows()]
    step('nothing written, and one a day', f)
    def f():
        g.click('.entry-line:has-text("Analog") .task-open', button='right'); W(300); r = [g.inner_text('.write-window h2')]; typed('Blue notebook, page 12'); W(600); r += [g.locator('.write-window .primary').inner_text()]; key('Escape'); W(300); r += [texts('.entry-text')]
        g.click('.entry-line:has-text("Analog") .task-open', button='right'); W(300); g.click('dialog[open] .danger'); W(400); r += [len(tab('entries')), g.inner_text('.notice span'), entry('analog')['trashed'] is not None, texts('.entry-line strong')]; g.click('.notice button'); W(400); return r + [entry('analog')['answers'], entry('analog')['trashed']]
    step('right-click edits, delete can be undone', f)
    def f():
        r = [texts('.journal-counts span')]; cells = g.locator('.journal .cells span'); day = cells.nth(7 * 15 + 6); day.hover(); r += [g.inner_text('.journal figcaption')]; day.click(); W(300); r += [texts('.entry-line strong'), g.locator('.filter-bar .pick.on').inner_text()]; shot('journal-day'); g.click('.journal-counts button >> nth=0'); W(300); r += [len(texts('.entry-line strong'))]
        g.fill('[aria-label="Search the journal"]', 'notebook'); W(200); r += [texts('.entry-line strong')]; g.fill('[aria-label="Search the journal"]', ''); g.click('[aria-label="Group by"]'); W(200); g.click('.list:popover-open button:has-text("Month")'); W(300); r += [texts('.group-name')]; g.click('[aria-label="Group by"]'); W(200); g.click('.list:popover-open button:has-text("Nothing")'); W(200); return r
    step('squares, counts, search and groups', f)
    def f():
        g.click('text="Create new Template"'); W(300); g.click('.offer:has-text("From scratch")'); W(300); g.click('dialog[open] .primary'); W(200); r = [g.inner_text('.problem')]; g.fill('[placeholder="Morning pages"]', 'scan'); g.fill('[aria-label="Question 1"]', 'How did you sleep?'); g.click('dialog[open] .primary'); W(200); r += [g.inner_text('.problem')]
        g.fill('[placeholder="Morning pages"]', 'Sleep'); g.click('text="+ Add a field"'); W(100); g.locator('.field-row').nth(1).locator('text="Number"').click(); g.locator('.field-row').nth(1).locator('.switch').click(); g.click('text="+ Add a question"'); W(100); g.fill('[aria-label="Question 2"]', 'What did you dream?'); shot('template-new'); g.click('dialog[open] .primary'); W(400)
        g.click('text="Add Entry"'); W(200); g.click('.type-open:has-text("Sleep")'); W(200); g.click('text="Start"'); W(200); r += [texts('.stepper button'), texts('.scale button')]; typed('Well'); g.click('.scale button:text-is("8")'); g.click('text="Next"'); W(100); typed('Nothing'); g.click('text="Complete"'); W(400); mine = next(e for e in tab('entries') if e['name'] == 'Sleep'); r += [sorted(map(str, mine['answers'].values()))]
        g.click('text="Add Entry"'); W(200); g.click('.type-open:has-text("Sleep")', button='right'); W(300); g.fill('[aria-label="Question 1"]', 'Changed?'); g.click('[aria-label="Emoji"]'); W(900); g.locator('.emoji-grid button').nth(3).click(); W(200); new = g.locator('[aria-label="Emoji"]').inner_text(); g.click('dialog[open] .primary'); W(400); key('Escape'); W(200)
        g.click('.entry-line:has-text("Sleep") .task-open'); W(300); r += [texts('dialog[open] .asked span >> nth=1'), g.inner_text('dialog[open] h2') == f'{new} Sleep']; key('Escape'); W(200); return r
    step('a template of one’s own', f)
    def f():
        edit = lambda t: (g.click(f'[aria-label="Edit {t}"]'), W(300)); names = lambda: texts('.type-open strong'); hover = lambda t: (g.hover(f'.type-card:has-text("{t}")'), W(150)); g.click('text="Add Entry"'); W(300); r = [g.locator('.type-card .signs').first.evaluate('e=>getComputedStyle(e).opacity')]; hover('Wins'); edit('Wins'); r += [g.locator('dialog[open] textarea').count(), g.locator('dialog[open] .danger').count()]; shot('template-fixed'); key('Escape'); W(200)
        hover('SCIS'); shot('type-signs'); g.click('[aria-label="Hide SCIS"]'); W(300); hover('Analog'); g.click('[aria-label="Hide Analog"]'); W(300); r += [names(), g.locator('[aria-label="Wins can only be hidden"]').is_disabled()]; g.click('.type-more .quiet'); W(200); r += [texts('.list:popover-open button')]; g.click('.list:popover-open button:has-text("Analog")'); W(300); r += ['Analog' in names(), g.inner_text('.type-more .quiet')]; g.click('.type-more .quiet'); W(200); g.click('.list:popover-open button'); W(300)
        hover('Sleep'); g.click('[aria-label="Delete Sleep"]'); W(300); shot('type-sure'); r += [sure(False), 'Sleep' in names()]; hover('Sleep'); g.click('[aria-label="Delete Sleep"]'); W(300); sure(); hover('Free'); g.click('[aria-label="Delete Free"]'); W(300); sure(); r += [names(), g.locator('.type-more .quiet').count()]; key('Escape'); W(200); r += [texts('.entry-line strong')]; g.reload(); W(800); g.click('text="Add Entry"'); W(300); r += [names()]; key('Escape'); W(200); g.click('.entry-line:has-text("Sleep") .task-open'); W(300); r += [texts('.given')]; key('Escape'); W(200); return r
    step('hiding and deleting types', f)
    def f():
        names = lambda: texts('.type-open strong'); g.click('text="Add Entry"'); W(300); at = lambda t: (lambda b: (b['x'] + 60, b['y'] + b['height'] / 2))(g.locator(f'.type-card:has-text("{t}")').bounding_box())
        def drag(a, b): A, B = at(a), at(b); g.mouse.move(*A); g.mouse.down(); g.mouse.move(A[0] + 9, A[1] + 2, steps=3); g.mouse.move(*B, steps=12); W(200); shot('type-drag'); g.mouse.up(); W(400)
        drag('SCIS', 'Dream'); r = [names()]; drag('Analog', 'Day Score'); r += [names()]; drag('Wins', 'SCAN'); r += [names()[:4], windows()]; g.reload(); W(800); g.click('text="Add Entry"'); W(300); r += [names(), g.locator('.type-line').count()]; key('Escape'); W(200); return r
    step('types in an order of one’s own', f)
    def f():
        g.click('text="Add Entry"'); W(300); g.hover('.type-card:has-text("SCAN")'); g.click('[aria-label="Duplicate SCAN"]'); W(300); r = [g.inner_text('dialog[open] h2'), g.input_value('[placeholder="Morning pages"]'), g.locator('.question-part').count(), g.locator('[aria-label="Emoji"]').inner_text()]; g.fill('[placeholder="Morning pages"]', 'Mini scan'); g.click('dialog[open] .primary'); W(400); r += [texts('.type-open strong')[-1]]
        g.click('text="+ Create new Template"'); W(200); g.click('.offer:has-text("Duplicate")'); W(200); r += [len(texts('.copy-list button'))]; g.click('.copy-list button:has-text("Wins")'); W(300); r += [g.inner_text('dialog[open] h2'), g.locator('.question-part').count()]; key('Escape'); W(300); r += [g.locator('.ask[open]').count(), windows()]; key('Escape'); W(200); return r
    step('duplicating a type', f)
    def f():
        line = lambda t: f'.entry-line:has-text("{t}")'; n = len(texts('.entry-line')); g.hover(line('Analog')); W(150); shot('entry-signs'); g.click('[aria-label^="Archive Analog"]'); W(400); r = [n - len(texts('.entry-line')), g.inner_text('.notice span'), texts('.journal-counts b')]; place('Archive'); r += [texts('.entry-line strong')]; g.locator('.journal .cells span').nth(7 * 17 + 3).click(); W(300); r += [texts('.entry-line strong'), texts('.put-away')]; g.click('[aria-label="Show every day again"]'); W(200)
        place('Archive'); g.hover(line('Analog')); g.click('[aria-label^="Delete Analog"]'); W(300); r += [texts('.entry-line strong')]; place('Trash'); r += [texts('.entry-line strong'), texts('.entry-day')]; place('Entries')
        g.click('text="Add Entry"'); W(200); g.click('.type-open:has-text("Analog")'); W(200); g.click('text="Start"'); W(300); typed('A second one'); g.click('text="Complete"'); W(400); r += [len([e for e in tab('entries') if e['templateId'] == 'analog'])]; place('Trash'); g.hover(line('Analog')); g.click('[aria-label^="Restore Analog"]'); W(400); r += [g.inner_text('.notice span'), len(texts('.entry-line'))]; g.click('.notice button'); g.click(line('Analog') + ' .task-open'); W(300); shot('entry-trash'); r += [g.inner_text('.given'), texts('dialog[open] .dialog-actions button')]
        g.click('dialog[open] >> text="Delete for good"'); W(200); r += [sure(False)]; key('Escape'); W(200); g.click('text="Empty the trash"'); W(200); r += [sure(), texts('.entry-line')]; place('Entries'); return r + [texts('.entry-text')]
    step('archive and trash of the journal', f)

    # the evening
    def f():
        go('today'); r = ['Ann' in g.inner_text('h1'), texts('.day-score')]; g.click('.day-score button'); W(300); r += [texts('.scale button'), g.locator('.write-window .primary').is_disabled()]; key('Escape'); W(300); r += [entry('day-score')]; g.click('[aria-label="Previous day"]'); W(200); r += [g.inner_text('h1'), texts('.day-score')]; g.click('[aria-label="Next day"]'); g.click('[aria-label="Next day"]'); W(200); return r + [g.inner_text('h1'), g.locator('.day-score').count()]
    step('the day before five', f)
    def f():
        g.clock.set_system_time(datetime.datetime(T.year, T.month, T.day, 17, 1, tzinfo=datetime.timezone.utc)); go('tasks'); go('today'); r = [texts('.day-score button')]; shot('evening'); g.click('.day-score button >> nth=3'); W(500); r += [entry('day-score')['answers'], g.locator('.scale [aria-pressed="true"]').inner_text(), g.locator('.must').count()]; typed('Good walk'); W(100)
        n1 = heard(lambda: g.click('text="Complete"')); r += [texts('.offer')]; shot('evening-offer'); g.click('.offer >> nth=0'); W(400); typed('I am so proud of myself today because I walked'); n2 = heard(lambda: g.click('text="Complete"')); r += [texts('.offer'), g.locator('.party').count()]; g.click('.offer'); W(400); typed('I am so happy and grateful that it was sunny'); n3 = heard(lambda: g.click('text="Complete"')); shot('evening-party')
        r += [windows(), 0 < n1 < n2 < n3, texts('.day-score button')]; W(6500); r += [g.locator('.party').count()]; g.click('.day-score button'); W(300); r += [texts('.given')]; key('Escape'); W(200); return r
    step('the evening: score, wins, gratitude', f)
    def f():
        go('journal'); r = [g.locator('.quotes').count()]; g.click('text="Add Entry"'); W(200); g.click('.type-open:has-text("Wins")'); W(200); g.click('text="Change"'); W(200); g.click('.month button:not([data-out="true"]):text-is("28")'); W(100); g.click('text="Start"'); W(300); typed('I am so proud of myself today because I called'); g.click('text="Complete"'); W(500)
        r += [texts('.quotes figure')]; shot('journal', full_page=True); go('dashboard'); r += [g.locator('.score-dot').count(), g.inner_text('.score-chart figcaption')]; shot('dashboard-score', full_page=True); return r
    step('a quote comes back, and the score is on the dashboard', f)

    def f():
        left = lambda: (g.locator('dialog[open] .left').all_inner_texts(), [round(float(x.replace('%', ''))) for x in g.eval_on_selector_all('dialog[open] .left', 'l=>l.map(e=>e.style.getPropertyValue("--red"))')]); go('journal'); g.click('text="Add Entry"'); W(200); g.click('.type-open:has-text("Gratitude")'); W(200); g.click('text="Change"'); W(200); g.click('.month button:not([data-out="true"]):text-is("27")'); g.click('text="Start"'); W(300); r = [left()]
        typed('x' * 60); r += [left()]; typed('y' * 90); W(200); r += [left(), len(g.input_value('dialog[open] textarea >> nth=0')), g.locator('dialog[open] .left').first.evaluate('e=>getComputedStyle(e).fontWeight')]; key('Escape'); W(300)
        go('tasks'); g.click('text="Add task"'); W(200); g.fill('dialog[open] .field input >> nth=0', 'x' * 179); W(100); r += [left()]; typed('y'); W(100); r += [left()]; typed('z' * 30); W(100); r += [left()]; key('Escape'); W(200); g.click('text="Discard changes"'); W(200); go('journal'); g.hover('.entry-line:has-text("Gratitude"):has-text("Sunday")'); g.click('.entry-line:has-text("Gratitude"):has-text("Sunday") [aria-label^="Delete"]'); W(200); return r
    step('what is left to write', f)
    def f():
        go('settings'); g.click('.switch:has-text("Day Score")'); g.click('.switch:has-text("Gratitude")'); W(200); go('today'); g.click('[aria-label="Previous day"]'); W(200); r = [texts('.day-score')]; g.click('[aria-label="Next day"]'); W(200); r += [texts('.day-score')]
        go('journal'); g.hover('.entry-line:has-text("Wins")'); g.click('[aria-label="Delete Wins, today"]'); W(300); g.hover('.entry-line:has-text("Day Score")'); g.click('[aria-label="Delete Day Score, today"]'); W(300); go('today'); r += [texts('.day-score button')]; g.click('.day-score button'); W(300); typed('Again'); g.click('text="Complete"'); W(500); r += [windows(), texts('.day-score')]; go('settings'); g.click('.switch:has-text("Day Score")'); g.click('.switch:has-text("Gratitude")'); W(200); return r
    step('what the evening asks can be chosen', f)

    # sounds and examples
    def f():
        r = [heard(lambda: g.click('nav >> text="Today"')) > 0]
        for how in ['Minimalist', 'None']:
            go('settings'); g.click(f'text="{how}"'); W(300); go('today'); r += [how, heard(lambda: (g.click('[aria-label="Previous day"]'), W(100), g.click('[aria-label="Next day"]'))), heard(lambda: g.click('.task-lists .check >> nth=0')) > 0]
        go('settings'); g.click('text="Full"'); W(200); return r
    step('sounds', f)
    def f():
        go('goals'); seen = []
        for _ in range(16): g.click('.page-head .primary'); W(120); seen.append(tuple(g.locator('dialog[open] input[placeholder]').nth(i).get_attribute('placeholder') for i in (0, 1, 2))); g.click('dialog[open] >> text="Cancel"'); W(60)
        return len(set(seen)), all(all(x) for x in seen)
    step('sixteen different examples', f)
    def f():
        go('settings')
        with g.expect_download() as d: g.click('text="Save a backup"')
        d.value.save_as(f'{out}/journal.json'); m = json.load(open(f'{out}/journal.json')); n = {t: len([x for x in m[t] if not x['deleted']]) for t in ['entries', 'templates', 'notes']}; c2 = context(b, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); g2 = c2.new_page(); g2.set_default_timeout(4000); g2.on('pageerror', lambda e: errs.append(str(e))); g2.goto(U); W(1000); g2.click('text="Later"'); g2.goto(U + '#settings'); W(400); g2.set_input_files('.file input', f'{out}/journal.json'); W(800); r = [n]
        for pg in ['journal', 'notes', 'today', 'dashboard']: g2.goto(U + '#' + pg); W(500); g2.screenshot(path=f'{out}/phone-{pg}.png', full_page=True); r += [(pg, g2.evaluate('document.documentElement.scrollWidth') <= 390)]
        g2.goto(U + '#journal'); W(400); g2.tap('text="Add Entry"'); W(300); g2.screenshot(path=f'{out}/phone-pick.png'); g2.tap('.type-open:has-text("SCAN")'); W(300); g2.tap('text="Start"'); W(300); g2.screenshot(path=f'{out}/phone-write.png'); return r + [g2.evaluate('document.documentElement.scrollWidth') <= 390]
    step('a backup on a phone', f)
    S.check('errors', errs); b.close()
S.done()
