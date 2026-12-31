"""What the browser tests share: a small server, a fixed moment in time, and a memory of what every step should give."""
import atexit, datetime, json, os, subprocess, sys, tempfile, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('YAGMI_TEST_OUT') or tempfile.mkdtemp(prefix='yagmi-')
DIST = os.path.abspath(os.path.join(HERE, '..', '..', 'dist'))
OLD = os.environ.get('YAGMI_OLD_DIST', '')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
# On a slow machine, every pause in the tests takes this many times longer.
SLOW = float(os.environ.get('YAGMI_TEST_SLOW', '1'))
SAMPLE = os.path.join(HERE, 'sample.json')
os.makedirs(OUT, exist_ok=True)
# The sample was written for this day, and every test takes place on it, whatever the day really is.
T = datetime.date(2026, 12, 31)
D = lambda n: str(T + datetime.timedelta(n))
ALL = """(t)=>new Promise(r=>{const q=indexedDB.open('yagmi');q.onsuccess=()=>{const a=q.result.transaction(t).objectStore(t).getAll();a.onsuccess=()=>{q.result.close();r(a.result)}}})"""

def serve(folder, port):
    server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--directory', folder], stdout=-3, stderr=-3)
    atexit.register(server.kill)
    time.sleep(1)
    return f'http://localhost:{port}/'
def context(browser, **how):
    c = browser.new_context(timezone_id='UTC', locale='en-US', **how)
    c.clock.install(time=datetime.datetime(T.year, T.month, T.day, 10, tzinfo=datetime.timezone.utc))
    return c
def pause(page):
    return lambda ms: page.wait_for_timeout(ms * SLOW)

class Steps:
    """Compares what each step gives with what is written in expected/. With YAGMI_TEST_RECORD=1 it writes it down instead."""
    def __init__(self, name):
        self.path = os.path.join(HERE, 'expected', f'{name}.json')
        self.record = bool(os.environ.get('YAGMI_TEST_RECORD'))
        self.expected = {} if self.record or not os.path.exists(self.path) else json.load(open(self.path))
        self.got, self.failed = {}, []
    def check(self, name, value):
        value = json.loads(json.dumps(value))
        self.got[name] = value
        if self.record: return print('  ', name, '->', value)
        if name in self.expected and self.expected[name] == value: return print('ok', name)
        self.failed.append(name)
        print('!!', name, '\n   expected', self.expected.get(name, 'nothing: it is new'), '\n   got     ', value)
    def broke(self, name, error):
        self.failed.append(name)
        print('!!', name, 'could not be done:', str(error).split('\n')[0][:220], 'line', traceback.extract_tb(error.__traceback__)[1].lineno)
    def run(self, name, f):
        try: self.check(name, f())
        except Exception as e: self.broke(name, e); return False
        return True
    def done(self):
        for name in self.expected.keys() - self.got.keys() - set(self.failed):
            self.failed.append(name); print('!!', name, 'was never reached')
        if self.record and not self.failed:
            os.makedirs(os.path.dirname(self.path), exist_ok=True)
            open(self.path, 'w').write(json.dumps(self.got, ensure_ascii=False, indent=1) + '\n')
        print(f'{len(self.failed)} of {len(self.got)} steps failed' if self.failed else f'All {len(self.got)} steps passed')
        sys.exit(1 if self.failed else 0)
