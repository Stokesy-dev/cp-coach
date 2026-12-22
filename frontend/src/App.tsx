import { useState, useEffect, useRef } from 'react';
import { Code2, Moon, Sun } from 'lucide-react';
import axios from 'axios';
import Dashboard from './pages/Dashboard';
import type { History } from './profile';
import { endpoint } from './api';
import { readPreference, writePreference } from './browserPreferences';
import './pages/Dashboard.css';

export default function App() {
  const [dark, setDark] = useState(
    () => readPreference('localStorage', 'cpcoach-practice-theme') === 'dark',
  );
  const [recent, setRecent] = useState(
    () =>
      readPreference('localStorage', 'cpcoach-recent')
        ?.split(',').filter(Boolean) ?? [],
  );
  const [handle, setHandle] = useState('');
  const [current, setCurrent] = useState('');
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  async function open(name: string, fresh = false) {
    const key = name.trim().toLowerCase();
    if (!/^[\w.-]{1,24}$/.test(key)) {
      setError('Enter a valid Codeforces handle.');
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await axios.get<History>(endpoint(key), {
        signal: controller.signal,
        timeout: 90000,
        params: fresh ? { refresh: 1 } : {},
      });
      if (controller.signal.aborted) return;
      setHistory(response.data);
      setCurrent(key);
      const next = [key, ...recent.filter((item) => item !== key)].slice(0, 5);
      setRecent(next);
      writePreference('localStorage', 'cpcoach-recent', next.join(','));
      writePreference('localStorage', 'cpcoach-current', key);
      window.history.replaceState(null, '', '/dashboard');
    } catch {
      if (!controller.signal.aborted)
        setError(
          'Could not load Codeforces history. Check the handle or try again shortly.',
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const previous = readPreference('localStorage', 'cpcoach-current');
    if (previous) void open(previous);
    else window.history.replaceState(null, '', '/');
    return () => request.current?.abort();
  }, []);
  function switchHandle() {
    writePreference('localStorage', 'cpcoach-current', null);
    setHistory(undefined);
    setCurrent('');
    setHandle('');
    setError('');
    window.history.replaceState(null, '', '/');
  }
  return (
    <div className="coach-dashboard" data-theme={dark ? 'dark' : 'light'}>
      <header className="coach-top">
        <div className="coach-wrap coach-top__inner">
          <div className="coach-brand">
            <span className="coach-logo">
              <Code2 size={19} />
            </span>
            CPCoach
          </div>
          <div className="coach-top__actions">
            {current && (
              <>
                <button
                  className="coach-button"
                  disabled={busy}
                  onClick={() => open(current, true)}
                >
                  {busy ? 'Refreshing…' : 'Refresh Codeforces'}
                </button>
                <button
                  className="coach-button"
                  disabled={busy}
                  onClick={switchHandle}
                >
                  Switch handle
                </button>
              </>
            )}
            <button
              className="coach-button coach-icon"
              aria-label="Dark theme"
              aria-pressed={dark}
              onClick={() => {
                writePreference(
                  'localStorage',
                  'cpcoach-practice-theme',
                  dark ? 'light' : 'dark',
                );
                setDark(!dark);
              }}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>
      </header>
      {error && (
        <p role="alert" className="coach-wrap coach-alert">
          {error}
        </p>
      )}
      {history ? (
        <Dashboard
          key={current}
          handle={current}
          history={history}
          busy={busy}
        />
      ) : (
        <main className="coach-wrap welcome">
          <div className="coach-intro">
            <div>
              <h1>
                What should I <mark>practise next?</mark>
              </h1>
              <p className="coach-muted">
                Get an unsolved problem matched to your Codeforces history, or
                choose a topic yourself.
              </p>
            </div>
          </div>
          <form
            className="coach-card"
            onSubmit={(e) => {
              e.preventDefault();
              void open(handle);
            }}
          >
            <label>
              Codeforces handle
              <input
                required
                autoComplete="off"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="e.g. tourist"
                maxLength={24}
              />
            </label>
            <button
              disabled={busy}
              className="coach-button coach-button--primary"
            >
              {busy ? 'Loading history…' : 'Start practising'}
            </button>
            {recent.length > 0 && (
              <div className="coach-pills">
                <span>Recent</span>
                {recent.map((name) => (
                  <button
                    className="coach-button"
                    type="button"
                    disabled={busy}
                    key={name}
                    onClick={() => open(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <p className="coach-muted">
              Uses public submissions. Practice notes stay in this browser.
            </p>
          </form>
        </main>
      )}
    </div>
  );
}
