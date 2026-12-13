#!/usr/bin/env python3
"""Resync a trip page with the latest outside data, then rebuild it.

    uv run --project pipeline pipeline/resync.py --trip trips/<slug>            # dry run: print what would change
    uv run --project pipeline pipeline/resync.py --trip trips/<slug> --write    # apply to the trip's files, rebuild
                                                       (with ~/.config/relaxjer/google.json and sync/<slug>.json when present)
    options: --fresh (ask Google again for everything)  --fresh-drives (ask again only the drives still ahead, for newer
             traffic predictions)  --yes (the planner agrees to pay)  --no-google  --no-weather  --no-links  --no-build
             (--reuse: the default now; still accepted)

Google bills every call (ADR-20261001-resync-cost-guard). A dry run (no --write) asks Google nothing: it answers from
the cache and says what a --write run would ask and what that costs at list price. A --write run answers from the cache
and asks only what the cache lacks or what failed last time, and each step stops after 200 new calls unless the
planner said --yes. --fresh, or a trip with no cache yet, prints how many calls that is and what they cost at list
price, and a --write run goes ahead only on a yes: typed at the prompt, or --yes. An agent never says yes for the planner (.claude/hooks/guard-bash.mjs).
--fresh-drives asks again only each traffic-aware drive whose departure is still ahead (two calls a drive), so it stays
under the 200-call stop. Every Google step prints how many new calls it made and their list price, and the run ends
with the total.
Never refresh to test a key: guides/google-maps.md has a check that makes one call per API.

Steps (the trip's pipeline.json "steps"; each is found in the trip's own pipeline/ folder, then its region pack, then its
country pack, then here; a trip's own step is how a private source stays out of the repo):
  Google first (the user's own key, ~/.config/relaxjer/google-places.key; OpenStreetMap only as backup):
    pins     planned-place pins + place ids from Google (old pins kept as backup)
    fetch    place details, hours, ratings, the trip's chains, nearest metro + walking time, each day's route legs
    apply    write them into geo.json, extra.json, wish-a/b.json
    drinks   drink stands + sit-down rest spots near every stop (destinations/tw)
    toilets  public ones, which places have their own, shops that lend theirs
    metro    the city's metro network for the offline hint (destinations/tw/regions/taipei)
    transit  bike-share and bus stops (destinations/tw/regions/taipei)
    shops    the trip's shopping list for the free day
    drive-stops  rest stops along each long drive (service areas, roadside stations, petrol), for reference; a trip
             opts in by naming it after apply (destinations/jp has the searches)
  Free (no Google call; a trip opts in by naming it):
    refill   free water refill points: OpenStreetMap, plus the trip's own refill-*.json files
  Weather: Open-Meteo daily forecast (free, no key) for pipeline.json "forecast_spots" on trip days within 16 days.
  Links: every website link in the data is fetched; broken ones are listed (not changed).
After --write: run the tests, check the page, then republish (the publish-htmlapp skill, .agents/skills/publish-htmlapp/)."""
import datetime, json, os, re, subprocess, sys, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(HERE)
argv = sys.argv[1:]
if '--trip' not in argv: sys.exit(__doc__)
os.environ['RELAXJER_TRIP'] = os.path.abspath(argv[argv.index('--trip') + 1])
sys.path.insert(0, HERE)
from lib.trip import S, TRIP, DAYS, CACHE_DIR, cfg
args = set(argv); WRITE = '--write' in args; PY = sys.executable
def step(t): print(f'\n── {t} ' + '─' * max(4, 60 - len(t)))
DEFAULT_STEPS = ['pins', 'fetch', 'apply', 'drinks', 'toilets', 'metro', 'transit', 'shops']
TITLE = {'pins': 'Google: planned-place pins + ids', 'fetch': 'Google: fetch', 'apply': 'Google: apply', 'drinks': 'Google: drink shops near every stop',
         'toilets': 'Google: toilets (public, own restroom, borrowable)', 'metro': 'Metro network (Google stations + ride times; stop order from OpenStreetMap)',
         'transit': 'Transport pins: bike share + bus stops', 'shops': 'Shopping places for the free day (Google)',
         'refill': "Free water refill points (OpenStreetMap + the trip's own refill-*.json)",
         'drive-stops': 'Google: rest stops along each long drive (for reference)'}
TAIL = {'pins': 6, 'drinks': 4, 'toilets': 4, 'metro': 4, 'transit': 3, 'shops': 3, 'refill': 8, 'drive-stops': 8}
def script(name):
    """a step's file: the trip's own <trip>/pipeline/<name>.py first (gitignored with the trip, for a source the public
    repo must not carry), then the region pack, the country pack, and pipeline/steps"""
    if not re.fullmatch(r'[a-z][a-z0-9_-]*', name): sys.exit(f'pipeline.json step "{name}": lower-case letters, digits, - and _ only')
    own = os.path.join(S, 'pipeline', name + '.py')
    if os.path.exists(own): return own
    cc, region = TRIP.get('destination'), TRIP.get('region')
    for d in ([f'destinations/{cc}/regions/{region}/pipeline'] if cc and region else []) + ([f'destinations/{cc}/pipeline'] if cc else []) + ['pipeline/steps']:
        p = os.path.join(REPO, d, name + '.py')
        if os.path.exists(p): return p
    sys.exit(f'no pipeline step "{name}" for this trip (looked in its own pipeline/ folder, its region and country packs, then pipeline/steps)')
REPORT = 'RESYNC_GOOGLE_NEW_CALLS'  # the line lib/google.py prints on stderr as a step exits (google.REPORT)
def new_calls(stderr):
    """a step's (Google calls, US$ at list price) from its stderr, or None if it never asked Google; and the rest of stderr.
    On a dry run they are the calls a --write run would make (google.py ends that line with ' dry'); none was made"""
    lines = stderr.splitlines()
    rep = [l.split() for l in lines if l.startswith(REPORT + ' ')]
    return (int(rep[-1][1]), float(rep[-1][2])) if rep else None, '\n'.join(l for l in lines if not l.startswith(REPORT + ' '))
if '--no-google' not in args:
    FRESH, PAID, DRIVES = '--fresh' in args, '--yes' in args, '--fresh-drives' in args and '--fresh' not in args
    CF = CACHE_DIR + 'google-cache.json'
    cached = json.load(open(CF)) if os.path.exists(CF) else {}
    if FRESH or not cached:
        from lib.google import estimate
        n, usd = estimate(cached)
        print(f'--fresh asks Google again for all {n:,} calls in the cache: about US${usd:,.0f} at list price, before the free '
              'monthly amounts.' if cached else 'This trip has no Google cache yet, so every call is new: a week-long trip makes a '
              'few thousand, about US$130 at list price, before the free monthly amounts.')
        if not PAID and WRITE:  # a dry run asks Google nothing, so it needs no yes
            PAID = sys.stdin.isatty() and input('Pay Google for that? Type yes to go ahead: ').strip().lower() == 'yes'
            if not PAID: sys.exit('stopped before asking Google anything. To go ahead, the planner types yes here, or adds --yes.')
    if DRIVES: print('--fresh-drives: each drive still ahead is asked again for its traffic prediction (two calls a drive, '
                     'US$10 per 1,000 at list price); everything else comes from the cache.')
    if not WRITE: print('Dry run: Google is asked nothing. Each Google step says what a --write run would ask and its list price.')
    env = dict(os.environ, RESYNC_FRESH='1' if FRESH else '0', RESYNC_PAID='1' if PAID else '0',
               RESYNC_FRESH_DRIVES='1' if DRIVES else '0', RESYNC_REPORT='1', RESYNC_DRY='0' if WRITE else '1',
               PYTHONPATH=os.pathsep.join(filter(None, [HERE, os.environ.get('PYTHONPATH')])))  # a trip's own step imports lib/ too
    total = [0, 0.0]
    for name in cfg('steps', DEFAULT_STEPS):
        dry = '' if WRITE or name == 'fetch' else ' (dry run)'
        how = ' (fresh)' if FRESH else ' (from the cache; drives still ahead asked again)' if DRIVES else ' (from the cache)'
        step(TITLE.get(name, name) + (how if name == 'fetch' else dry))
        r = subprocess.run([PY, script(name)] + (['--write'] if WRITE and name != 'fetch' else []), env=env, capture_output=True, text=True)
        report, err = new_calls(r.stderr)
        out = r.stdout.strip().splitlines()
        if name == 'apply':
            keep = ('  drive ', '  untimed ')  # every drive's roads and every leg with no Google time, always shown: the planner's to see
            drives = [l for l in out if l.startswith(keep[0])]; untimed = [l for l in out if l.startswith(keep[1])]
            out = [l for l in out if not l.startswith(keep)]
            print('\n'.join(out[:3])); print(f'  … {max(0, len(out) - 6)} more change lines …' if len(out) > 6 else ''); print('\n'.join(out[-3:]))
            if drives: print('drives and their roads:'); print('\n'.join(drives))
            if untimed: print('legs Google gave no time:'); print('\n'.join(untimed))
        elif name == 'fetch': print(r.stdout.strip() or err[-800:])
        else: print('\n'.join(out[-TAIL.get(name, 4):]) or err[-800:])
        if report:  # a step that never asked Google (apply) has no report
            n, usd = report
            total[0] += n; total[1] += usd
            if WRITE: print(f'new Google calls: {n:,}' + (f' (about US${usd:,.2f} at list price)' if n else ' (all from the cache)'))
            else: print(f'a --write run would ask Google: {n:,}' + (f' (about US${usd:,.2f} at list price)' if n else ' (all from the cache)'))
        if r.returncode: print(err[-1200:]); sys.exit(f'{name} failed')
    step('Google: this run')
    if WRITE: print(f'new Google calls: {total[0]:,}' + (f', about US${total[1]:,.2f} at list price, before the free monthly amounts' if total[0] else ': everything came from the cache'))
    else: print('dry run, nothing asked: a --write run would ask Google ' + (f'about {total[0]:,} calls, about US${total[1]:,.2f} at list '
                'price, before the free monthly amounts (a little more where their answers lead to further calls)' if total[0] else 'nothing new: everything is in the cache'))
if '--no-weather' not in args:
    step('Weather (Open-Meteo)')
    SPOTS = cfg('forecast_spots', {})
    DATES = [d['date'] for d in DAYS]
    fc = {'checked': None, 'days': {}, 'source': 'open-meteo'}; d = {'time': ['']}
    for k, (la, ln) in SPOTS.items():
        model = cfg('forecast_model', None)  # e.g. jma_seamless: Japan's own model (ADR-20261129-autopilot)
        u = f'https://api.open-meteo.com/v1/forecast?latitude={la}&longitude={ln}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,weather_code&wind_speed_unit=ms&timezone={urllib.parse.quote(TRIP["tz"], safe="")}&forecast_days=16' + (f'&models={urllib.parse.quote(model)}' if model else '')
        for attempt in range(4):  # the free API answers 503 now and then
            try: d = json.loads(urllib.request.urlopen(u, timeout=30).read())['daily']; break
            except (urllib.error.URLError, TimeoutError) as err:
                if attempt == 3: sys.exit(f'weather: Open-Meteo failed ({err}); rerun, or add --no-weather')
                import time; time.sleep(5 * (attempt + 1))
        for i, day in enumerate(d['time']):
            if day in DATES and d['temperature_2m_max'][i] is not None:
                v = {'tmax': round(d['temperature_2m_max'][i]), 'tmin': round(d['temperature_2m_min'][i]), 'rain': d['precipitation_probability_max'][i], 'mm': d['precipitation_sum'][i], 'code': d['weather_code'][i]}
                if (d.get('snowfall_sum') or [None] * (i + 1))[i] is not None: v['snow'] = round(d['snowfall_sum'][i])
                if (d.get('wind_speed_10m_max') or [None] * (i + 1))[i] is not None: v['wind'] = round(d['wind_speed_10m_max'][i])
                fc['days'].setdefault(day, {})[k] = v
        fc['checked'] = d['time'][0]
        fc['at'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')  # the page says how old it is
    print(f"forecast reaches {d['time'][-1]}; trip days covered: {sorted(fc['days']) or 'none yet (forecasts cover 16 days)'}")
    if WRITE and SPOTS: json.dump(fc, open(S + 'forecast.json', 'w'), ensure_ascii=False, indent=1)
if '--no-links' not in args:
    step('Official links')
    urls = set(re.findall(r"https?://[^\s'\"<>）)]+", open(S + 'data.js').read()))
    for fn in ['extra.json', 'wish-a.json', 'wish-b.json']:
        if os.path.exists(S + fn): urls |= set(re.findall(r'"(?:site|url|source_url)": "(https?://[^"]+)"', open(S + fn).read()))
    urls = {u.rstrip('.,;') for u in urls if 'google.com/maps' not in u and 'googleapis' not in u}
    import ssl
    LAX = ssl.create_default_context(); LAX.check_hostname = False; LAX.verify_mode = ssl.CERT_NONE  # reachability only: some government sites use a CA Python lacks
    def check(u):
        try:
            q = urllib.parse.quote(u, safe=':/?&=%#+~@!$,;')
            req = urllib.request.Request(q, headers={'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15', 'Accept-Language': 'zh-TW,en'})
            code = urllib.request.urlopen(req, timeout=25, context=LAX).status
        except urllib.error.HTTPError as e: code = e.code
        except Exception as e: code = type(e).__name__
        return u, code
    with ThreadPoolExecutor(8) as ex: res = list(ex.map(check, sorted(urls)))
    bad = [(u, c) for u, c in res if c not in (200, 301, 302, 403, 405, 406, 429)]  # 403/405/406/429: bot blocks, fine in a browser
    print(f'{len(res)} links checked, {len(bad)} look broken')
    for u, c in bad: print(f'  {c}  {u}')
if WRITE and '--no-build' not in args:
    step('Build')
    keys = os.path.expanduser('~/.config/relaxjer/google.json')
    # a trip with group sync keeps it: a rebuild without its sync file would turn sync off on the next publish
    sync = os.path.expanduser(f'~/.config/relaxjer/sync/{os.path.basename(os.path.abspath(S))}.json')
    build = ['node', 'engine/build.mjs', '--trip', S, '--keys', keys if os.path.exists(keys) else 'none'] + (['--sync', sync] if os.path.exists(sync) else [])
    r = subprocess.run(build, cwd=REPO, capture_output=True, text=True)
    print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else r.stderr[-400:])
    print('\nNext: run the tests (pnpm test:all, pnpm parity), check the page, then republish to the same link.')
