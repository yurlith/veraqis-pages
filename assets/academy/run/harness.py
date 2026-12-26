# VERAQIS Code — runs one program of the learner inside the Python worker: a clean __main__ every time, a traceback trimmed to the
# learner's own lines, and the checks of a task. py-worker.js calls prepare() once after loading and run() for every program.
import asyncio, asyncio.base_events, asyncio.events, builtins, decimal, io, json, linecache, os, random, shutil, sys, time, traceback, types, warnings

FILE, HOME = 'main.py', '/home/user'
_loads, _dumps, _sleep = json.loads, json.dumps, time.sleep
CLOSED = {'js', 'pyodide_js', 'pyodide', '_pyodide', '_pyodide_core', 'micropip'}       # the bridge to the browser


def _eq(a, b):      # the same rule, word for word, as in tools/check_code_tasks.py
    if isinstance(a, (tuple, list)) and isinstance(b, (tuple, list)): return len(a) == len(b) and all(_eq(x, y) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool): return abs(a - b) <= 1e-9 * max(1, abs(a), abs(b))
    return a == b


class _Closed:      # first on sys.meta_path: these names do not exist here
    @staticmethod
    def find_spec(name, path=None, target=None):
        if name.partition('.')[0] in CLOSED: raise ModuleNotFoundError(f'No module named {name!r}', name=name)


class _Loop(asyncio.base_events.BaseEventLoop):      # asyncio.run() without sockets or threads: when nothing is ready, sleep until the next timer
    def __init__(self):
        super().__init__(); self._selector = self

    def select(self, timeout=None):
        if timeout is None: raise RuntimeError('this program waits for something that can never happen')
        if timeout > 0: time.sleep(timeout)
        return []

    def _process_events(self, events): pass
    def _write_to_self(self): pass


class _Policy(asyncio.events._BaseDefaultEventLoopPolicy):
    _loop_factory = _Loop


def _pause(seconds):      # time.sleep: shows what has been printed so far, then really sleeps (the built-in one keeps the processor busy)
    try:
        if 0 < seconds < 1e6:
            if _device is None: raise OSError
            sys.stdout.flush(); os.write(_device, repr(float(seconds)).encode()); return
    except (OSError, ValueError, TypeError, AttributeError): pass
    _sleep(seconds)


_pause.__name__ = _pause.__qualname__ = 'sleep'
_known, _names, _lists, _device = set(), {}, [], None


def prepare():
    """Cuts the ties to JavaScript and remembers what a fresh interpreter looks like."""
    global _sleep, _device
    if os.path.exists('/dev/pause'): _device = os.open('/dev/pause', os.O_WRONLY)      # made by py-worker.js: it sleeps for as long as is written to it
    web = sys.modules.get('pyodide.webloop')
    if web:      # back to CPython's own functions
        asyncio.run, _sleep = web._orig_run, web._orig_sleep
        hook = sys.modules['_pyodide._importhook']; hook.jsfinder.jsproxies.clear()
        sys.meta_path[:] = [f for f in sys.meta_path if not type(f).__module__.startswith('_pyodide') and not getattr(f, '__module__', '').startswith('_pyodide')]
        asyncio._set_running_loop(None)
    time.sleep = _pause
    asyncio.events._event_loop_policy = _Policy()
    for name in [n for n in sys.modules if n.partition('.')[0] in CLOSED]: del sys.modules[name]
    sys.meta_path.insert(0, _Closed)
    getattr(builtins, '__dict__', {}).pop('___EvalCodeResultException', None)
    _known.update(sys.modules)
    for name, mod in list(sys.modules.items()):
        if name != '__main__' and mod is not None and hasattr(mod, '__dict__') and mod.__dict__ is not globals(): _names[name] = (mod, dict(mod.__dict__))
    for box in (sys.meta_path, sys.path, sys.path_hooks, sys.warnoptions): _lists.append((box, list(box)))      # programs change these in place
    _lists.append((os.environ, dict(os.environ)))


def _fresh(src):
    """As if Python had just been started: whatever the previous program changed is put back."""
    for name in set(sys.modules) - _known: del sys.modules[name]
    for name, (mod, saved) in _names.items():
        sys.modules[name] = mod; now = mod.__dict__
        for k in [k for k in now if k not in saved]: del now[k]
        for k, v in saved.items():
            if now.get(k) is not v: now[k] = v
    for box, saved in _lists:
        if isinstance(box, list): box[:] = saved
        else: box.clear(); box.update(saved)
    asyncio._set_running_loop(None); asyncio.events._event_loop_policy = _Policy()
    sys.setrecursionlimit(1000); sys.settrace(None); sys.setprofile(None); sys.argv = [FILE]
    warnings.resetwarnings(); warnings.filterwarnings('default', category=DeprecationWarning, module='__main__', append=True)      # CPython's own five defaults
    for c in (DeprecationWarning, PendingDeprecationWarning, ImportWarning, ResourceWarning): warnings.simplefilter('ignore', c, append=True)
    decimal.setcontext(decimal.Context()); random.seed(); linecache.clearcache()
    os.makedirs(HOME, exist_ok=True); os.chdir(HOME)
    for e in list(os.scandir(HOME)): shutil.rmtree(e.path) if e.is_dir(follow_symlinks=False) else os.unlink(e.path)
    with open(FILE, 'w', encoding='utf-8', errors='surrogatepass') as f: f.write(src)
    sys.stdin = sys.__stdin__ = open(0, encoding='utf-8', closefd=False)
    sys.stdout = sys.__stdout__ = open(1, 'w', encoding='utf-8', buffering=1, closefd=False)
    sys.stderr = sys.__stderr__ = open(2, 'w', encoding='utf-8', errors='backslashreplace', buffering=1, closefd=False)
    main = types.ModuleType('__main__'); main.__file__ = FILE; main.__builtins__ = builtins; sys.modules['__main__'] = main
    linecache.cache[FILE] = (len(src), None, [l + '\n' for l in src.split('\n')], FILE)
    return main.__dict__


def _trim(te, seen=()):
    if te is None or id(te) in seen: return
    seen = {*seen, id(te)}
    if te.stack: te.stack[:] = [f for f in te.stack if f.filename == FILE]
    notes = getattr(te, '__notes__', None)
    if notes: te.__notes__ = [n for n in notes if 'pyodide' not in str(n).lower()]
    _trim(te.__cause__, seen); _trim(te.__context__, seen)
    for x in te.exceptions or (): _trim(x, seen)


def _text(x, limit=600):
    try: s = repr(x)
    except Exception: s = f'<{type(x).__name__}>'
    return s if len(s) <= limit else s[:limit] + '…'


def describe(e):
    """An exception as plain data: Python's own report without the frames that are not the learner's, and the line to mark."""
    te = traceback.TracebackException.from_exception(e); _trim(te)
    line = col = 0; tb = e.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == FILE: line = tb.tb_lineno
        tb = tb.tb_next
    if isinstance(e, SyntaxError) and e.filename == FILE: line, col = e.lineno or 0, e.offset or 0
    try: message = e.msg if isinstance(e, SyntaxError) and e.msg else str(e)
    except Exception: message = ''
    extra = getattr(e, 'name', None)
    return {'name': type(e).__name__, 'kinds': [c.__name__ for c in type(e).__mro__ if c not in (object, BaseException, Exception)], 'message': message[:2000],
            'subject': extra if isinstance(extra, str) else '', 'trace': ''.join(te.format()).rstrip('\n')[-8000:], 'line': line, 'col': col}


class _Enough(BaseException): pass      # ends a program that is only watched, once enough steps are written down


def _show(x, deep=0):
    """A value for the picture: [kind, text] or [kind, text, items]. Only plain, short things are taken apart."""
    if x is None: return ['none', 'None']
    if isinstance(x, bool): return ['bool', repr(x)]
    if type(x) in (int, float): return ['num', _text(x, 40)]
    if type(x) is str: return ['str', _text(x, 80)]
    if type(x) in (bytes, bytearray): return ['row', _text(x, 80), [['num', str(v)] for v in x[:16]], len(x)]
    if type(x) in (list, tuple, set, frozenset) and not deep: return ['row', type(x).__name__, [_show(v, 1) for v in list(x)[:16]], len(x)]
    if type(x) is dict and not deep: return ['map', 'dict', [[_text(k, 24), _show(v, 1)] for k, v in list(x.items())[:12]], len(x)]
    return ['other', _text(x, 60)]


class _Watch:
    """Writes down every line of the learner's program before it runs: line, function, depth, variables, and how much was printed."""
    LIMIT = 400

    def __init__(self, out): self.steps, self.more, self.out = [], False, out

    def names(self, f):
        out = []
        for k, v in list(f.f_locals.items()):
            if k.startswith('__') or isinstance(v, (types.ModuleType, types.FunctionType, type, types.BuiltinFunctionType)): continue
            out.append([k[:30], _show(v)])
            if len(out) >= 14: break
        return out

    def note(self, f, kind, extra=None):
        if len(self.steps) >= self.LIMIT: self.more = True; raise _Enough
        d, g = 0, f.f_back
        while g and g.f_code.co_filename == FILE: d, g = d + 1, g.f_back
        name = f.f_code.co_name; self.steps.append([kind, f.f_lineno, '' if name == '<module>' else name[:40], d, self.names(f), self.out.n, extra])

    def __call__(self, f, event, arg):
        if f.f_code.co_filename != FILE or f.f_code.co_name.startswith('<') and f.f_code.co_name != '<module>': return None
        if event == 'line': self.note(f, 'line')
        elif event == 'return' and f.f_code.co_name != '<module>': self.note(f, 'return', _show(arg))
        elif event == 'exception': self.note(f, 'error', ['other', _text(arg[1], 120)])
        return self


class _Count:      # stands in for sys.stdout and counts the characters, so that every step knows how much had been printed
    def __init__(self, f): self._f, self.n = f, 0
    def write(self, s): self.n += len(s); return self._f.write(s)
    def __getattr__(self, k): return getattr(self._f, k)


def watch(src, check=None, case=0):
    """Runs the program under observation. A task is watched in one of its checks, a free program from its first line."""
    src = src.replace('\r\n', '\n').replace('\r', '\n'); ns = _fresh(src); chk = _loads(check) if check else None; sys.stdout = _Count(sys.stdout); w = _Watch(sys.stdout)
    out = {'error': None, 'exit': None, 'missing': False, 'cases': [], 'call': ''}
    try:
        code = compile(src, FILE, 'exec', dont_inherit=True)
        if chk is not None: ns['json'], ns['sys'] = json, sys
        if chk and 'fn' in chk:
            exec(code, ns); sys.stdout.n = 0; out['skip'] = True
            if chk['fn'] not in ns: out['missing'] = True
            else:
                args = _loads(_dumps(chk['cases'][max(0, min(int(case), len(chk['cases']) - 1))][0])); out['call'] = f"{chk['fn']}({', '.join(_text(a, 80) for a in args)})"
                sys.settrace(w)
                try: ns[chk['fn']](*args)
                finally: sys.settrace(None)
        else:
            sys.settrace(w)
            try: exec(code, ns)
            finally: sys.settrace(None)
    except _Enough: pass
    except SystemExit: pass
    except BaseException as e: out['error'] = describe(e)
    for f in (sys.stdout, sys.stderr):
        try: f.flush()
        except Exception: pass
    out['steps'], out['more'] = w.steps, w.more
    return _dumps(out)


def run(src, check=None):
    """Runs the program and, for a task, its checks. Returns JSON: error, exit (text or code), missing, cases."""
    src = src.replace('\r\n', '\n').replace('\r', '\n')
    ns = _fresh(src); chk = _loads(check) if check else None; out = {'error': None, 'exit': None, 'missing': False, 'cases': []}
    if chk is not None: ns['json'], ns['sys'] = json, sys      # the checker puts the program into a file that has already imported these two
    try: exec(compile(src, FILE, 'exec', dont_inherit=True), ns)
    except SystemExit as e:
        if e.code not in (None, 0, False):
            out['exit'] = _text(e.code) if not isinstance(e.code, str) else e.code[:600]
            if not isinstance(e.code, int): print(e.code, file=sys.stderr)
    except BaseException as e: out['error'] = describe(e)
    if chk and 'fn' in chk and not out['error'] and out['exit'] is None:
        for args, want in chk['cases']:
            if chk['fn'] not in ns: out['missing'] = True; break
            row = {'call': f"{chk['fn']}({', '.join(_text(a) for a in args)})", 'want': _text(want), 'ok': False}
            try: got = ns[chk['fn']](*_loads(_dumps(args))); row['got'] = _text(got); row['ok'] = bool(_eq(got, want))
            except BaseException as e: row['error'] = describe(e)
            out['cases'].append(row)
    for f in (sys.stdout, sys.stderr, sys.__stdout__, sys.__stderr__):
        try: f.flush()
        except Exception: pass
    return _dumps(out)
