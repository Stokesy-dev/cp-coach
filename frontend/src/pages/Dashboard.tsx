import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { endpoint } from '../api';
import {
  defaults,
  parseProfile,
  summarize,
  type Profile,
  type History,
  type Outcome,
} from '../profile';
import PracticeReview from '../components/PracticeReview';
import PracticeHints from '../components/PracticeHints';

interface Pick {
  problemId: string;
  title: string;
  url: string;
  tags: string[];
  topic: string;
  rating?: number;
  rationale: string;
}
export default function Dashboard({
  handle,
  history,
  busy,
}: {
  handle: string;
  history: History;
  busy: boolean;
}) {
  const key = 'cpcoach-profile:' + handle;
  const topics = history.progress.map((row) => row.topic);
  const [profile, setProfile] = useState<Profile>(() => {
    const saved = localStorage.getItem(key);
    if (saved)
      try {
        return parseProfile(saved, handle, topics);
      } catch {}
    return { handle, filters: defaults, reports: [] };
  });
  const { filters, reports } = profile;
  const [manual, setManual] = useState(filters.topics.length > 0);
  const [seen, setSeen] = useState<string[]>(() =>
    sessionStorage.getItem(key)?.split(',').filter(Boolean) ?? [],
  );
  const [pick, setPick] = useState<Pick>();
  const [help, setHelp] = useState<Outcome>('independent');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [empty, setEmpty] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const { targets, roadmap, review } = summarize(history, reports);
  useEffect(() => {
    controller.current?.abort();
    setLoading(false);
    setPick((old) =>
      old && history.solved.includes(old.problemId) ? undefined : old,
    );
    return () => controller.current?.abort();
  }, [history]);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key && event.newValue) {
        try {
          const next = parseProfile(event.newValue, handle, topics);
          setProfile(next);
          setManual(!!next.filters.topics.length);
        } catch {}
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [history]);
  function save(next: Profile) {
    setProfile(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setNotice('Storage is full. Export your profile before leaving.');
    }
  }
  function change(update: Partial<typeof defaults>) {
    const next = { ...filters, ...update };
    setNotice('');
    setEmpty(false);
    setPick(undefined);
    setProfile({ ...profile, filters: next });
    if (
      next.min >= 800 &&
      next.max <= 4000 &&
      next.min <= next.max &&
      (!manual || next.topics.length)
    )
      save({ ...profile, filters: next });
  }
  async function find() {
    setLoading(true);
    setNotice('');
    setEmpty(false);
    const request = new AbortController();
    controller.current = request;
    try {
      const { data } = await axios.post<Pick>(
        endpoint(handle),
        {
          ...filters,
          targets,
          seen,
          reported: reports.map((r) => r.problemId),
        },
        { signal: request.signal, timeout: 90000 },
      );
      if (request.signal.aborted) return;
      const updated = [...seen, data.problemId];
      setSeen(updated);
      try {
        sessionStorage.setItem(key, updated.join(','));
      } catch {
        setNotice('Skipped problems will reset on reload.');
      }
      setPick(data);
      setHelp('independent');
    } catch (error) {
      if (request.signal.aborted) return;
      setEmpty(axios.isAxiosError(error) && error.response?.status === 404);
      setNotice(
        (axios.isAxiosError(error) && error.response?.data?.error) ||
          'Could not find a problem. Please retry.',
      );
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }
  function report(outcome: Outcome) {
    if (!pick) return;
    const { problemId, title, topic } = pick;
    if (reports.some((r) => r.problemId === problemId))
      setNotice('Already recorded. Difficulty was counted once.');
    else {
      setNotice(
        outcome === 'fail'
          ? 'Saved for revision.'
          : 'Saved. Refresh Codeforces to verify your solve.',
      );
      save({
        ...profile,
        reports: [...reports, { problemId, title, topic, outcome }],
      });
    }
    setPick(undefined);
  }
  const all = filters.match === 'all';
  const custom = filters.difficulty === 'custom';
  return (
    <main className="coach-wrap coach-main">
      <div className="coach-intro">
        <div>
          <h1>
            Your next <mark>practice</mark>
          </h1>
          <p className="coach-muted">@{handle} · Codeforces history</p>
        </div>
        <details className="profile-tools">
          <summary>Practice profile</summary>
          <p>
            Saved in this browser. Import replaces this handle’s practice notes
            and filters.
          </p>
          <a
            className="coach-button"
            download={handle + '.json'}
            href={
              'data:application/json;charset=utf-8,' +
              encodeURIComponent(JSON.stringify(profile))
            }
          >
            Export JSON
          </a>
          <label>
            Import JSON
            <input
              type="file"
              accept=".json"
              disabled={loading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  if (file.size > 2000000) throw Error();
                  const next = parseProfile(await file.text(), handle, topics);
                  if (
                    !window.confirm(
                      'Replace this profile with the imported practice data?',
                    )
                  )
                    return;
                  setNotice('Profile imported.');
                  save(next);
                  setManual(!!next.filters.topics.length);
                  setPick(undefined);
                } catch {
                  setNotice(
                    'Select a valid CPCoach profile for @' + handle + '.',
                  );
                }
              }}
            />
          </label>
        </details>
      </div>
      <div className="coach-layout">
        <section className="coach-card coach-practice">
          <fieldset disabled={loading || busy} className="filters">
            <div className="coach-pills">
              {['Coach picks', 'Choose a topic'].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={manual === Boolean(i)}
                  className="coach-button"
                  onClick={() => {
                    if (manual === Boolean(i)) return;
                    setManual(Boolean(i));
                    setPick(undefined);
                    setEmpty(false);
                    setNotice('');
                    if (!i)
                      save({
                        ...profile,
                        filters: { ...filters, topics: [], match: 'any' },
                      });
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            {manual && (
              <>
                <label>
                  Match
                  <select
                    value={filters.match}
                    onChange={(e) => change({ match: e.target.value })}
                  >
                    <option value="any">Any selected topic</option>
                    <option value="all" disabled={filters.topics.length > 3}>
                      All selected topics (up to 3)
                    </option>
                  </select>
                </label>
                <div className="topic-options">
                  {topics.map((topic) => {
                    const checked = filters.topics.includes(topic);
                    return (
                      <label key={topic}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={
                            !checked && all && filters.topics.length >= 3
                          }
                          onChange={() =>
                            change({
                              topics: checked
                                ? filters.topics.filter((t) => t !== topic)
                                : [...filters.topics, topic],
                            })
                          }
                        />
                        {topic}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
            <details open={custom || undefined}>
              <summary>Practice filters · {filters.difficulty}</summary>
              <div className="topic-options">
                <label>
                  Difficulty
                  <select
                    value={filters.difficulty}
                    onChange={(e) => change({ difficulty: e.target.value })}
                  >
                    <option value="recommended">Recommended</option>
                    <option value="easy">Easy (−200)</option>
                    <option value="challenge">Challenge (+200)</option>
                    <option value="custom">Custom range</option>
                  </select>
                </label>
                <label>
                  Attempts
                  <select
                    value={filters.attempt}
                    onChange={(e) => change({ attempt: e.target.value })}
                  >
                    <option value="any">All unsolved</option>
                    <option value="new">Unattempted</option>
                    <option value="retry">Previously attempted</option>
                  </select>
                </label>
                {custom &&
                  (['min', 'max'] as const).map((bound) => (
                    <label key={bound}>
                      {bound === 'min' ? 'Minimum' : 'Maximum'} rating
                      <input
                        type="number"
                        min={800}
                        max={4000}
                        step={100}
                        value={filters[bound] || ''}
                        onChange={(e) =>
                          change({ [bound]: Number(e.target.value) })
                        }
                      />
                    </label>
                  ))}
              </div>
            </details>
            {custom &&
              (filters.min < 800 ||
                filters.max > 4000 ||
                filters.min > filters.max) && (
                <p role="alert">Choose an ordered range from 800 to 4000.</p>
              )}
            <button
              className="coach-button coach-button--primary"
              disabled={
                (manual && !filters.topics.length) ||
                (custom &&
                  (filters.min < 800 ||
                    filters.max > 4000 ||
                    filters.min > filters.max))
              }
              onClick={find}
            >
              {loading
                ? 'Finding a problem…'
                : pick
                  ? 'Give me another'
                  : 'Get Recommendation'}
            </button>
            {empty && custom && (
              <button
                className="coach-button"
                onClick={() =>
                  change({
                    min: Math.max(800, filters.min - 100),
                    max: Math.min(4000, filters.max + 100),
                  })
                }
              >
                Widen range by 100
              </button>
            )}
          </fieldset>
          <div role="status">
            {notice && <p className="coach-notice">{notice}</p>}
          </div>
          {pick && (
            <section className="coach-section">
              <h2>{pick.title}</h2>
              <div className="coach-pills">
                <span className="coach-badge">{pick.topic}</span>
                <span className="coach-badge coach-badge--rating">
                  {pick.rating ?? 'Unrated'}
                </span>
              </div>
              <p className="coach-rationale">{pick.rationale}</p>
              <a
                className="coach-button"
                href={pick.url}
                target="_blank"
                rel="noreferrer"
              >
                Open problem on Codeforces ↗
              </a>
              <PracticeHints key={pick.problemId} tags={pick.tags} />
              <section className="coach-section">
                <h3>Report your practice</h3>
                <label className="coach-assistance">
                  Help used
                  <select
                    value={help}
                    onChange={(e) => setHelp(e.target.value as Outcome)}
                  >
                    <option value="independent">Solved independently</option>
                    <option value="hint">Used a hint</option>
                    <option value="editorial">Read an editorial</option>
                  </select>
                </label>
                <div className="coach-pills">
                  <button
                    disabled={loading || busy}
                    className="coach-button coach-button--primary"
                    onClick={() => report(help)}
                  >
                    Solved
                  </button>
                  <button
                    disabled={loading || busy}
                    className="coach-button"
                    onClick={() => report('fail')}
                  >
                    Save for revision
                  </button>
                </div>
              </section>
            </section>
          )}
        </section>
        <PracticeReview
          roadmap={roadmap}
          review={review}
          preferredTopic={pick?.topic}
        />
      </div>
    </main>
  );
}
