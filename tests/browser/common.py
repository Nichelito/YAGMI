import datetime, json, os, re, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('YAGMI_TEST_OUT') or tempfile.mkdtemp(prefix='yagmi-')
DIST = os.path.join(HERE, '..', '..', 'dist')
OLD = os.environ.get('YAGMI_OLD_DIST', '')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
os.makedirs(OUT, exist_ok=True)
# The sample was written for this day. Its dates move along, so that it always ends yesterday.
MADE = datetime.date(2026, 12, 31)
def sample():
    shift = datetime.date.today() - MADE
    text = re.sub(r'\d{4}-\d\d-\d\d', lambda m: str(datetime.date.fromisoformat(m[0]) + shift), open(os.path.join(HERE, 'sample-v3.json')).read())
    path = os.path.join(OUT, 'sample.json')
    open(path, 'w').write(text)
    return path
