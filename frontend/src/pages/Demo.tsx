import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { demoAPI } from '../api';
import type { DemoResult, DemoSnapshot } from '../api';

type DemoRequest = { result?: DemoResult };

export default function Demo() {
  const [request, setRequest] = useState<DemoRequest>({});
  const [snapshot, setSnapshot] = useState<DemoSnapshot>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const controller = new AbortController();
    const response = request.result
      ? demoAPI.feedback(request.result, controller.signal)
      : demoAPI.load(controller.signal);

    response.then(data => {
      if (controller.signal.aborted) return;
      setSnapshot(data);
      setStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });

    return () => controller.abort();
  }, [request]);

  function submit(next: DemoRequest) {
    setStatus('loading');
    setRequest(next);
  }

  return (
    <main className="min-h-screen bg-[#0d1117] px-4 py-8 text-slate-100 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold text-blue-300">CPCoach · Guest demo</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Practice with CPCoach</h1>
          </div>
          <Link to="/" className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">
            Back to sign in
          </Link>
        </header>

        <p className="mb-5 max-w-2xl text-sm leading-relaxed text-slate-300">
          Sample data. Try the recommendation engine and see how feedback changes the difficulty.
          Your demo activity isn’t saved.
        </p>

        <div aria-live="polite" className="mb-4">
          {status === 'loading' && <p role="status" className="text-sm text-slate-300">Loading demo…</p>}
          {status === 'error' && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
              <span>Couldn’t load the demo update.</span>
              <button type="button" onClick={() => submit({ ...request })} className="glass-button-secondary">
                Retry
              </button>
            </div>
          )}
        </div>

        {snapshot && (
          <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <section aria-labelledby="recommendation-heading" className="glass-card min-w-0 p-5 sm:p-6">
              <p className="text-sm font-semibold text-blue-300">
                {snapshot.outcome ? 'Next sample recommendation' : 'Sample recommendation'}
              </p>
              <h2 id="recommendation-heading" className="mt-2 text-2xl font-bold">{snapshot.recommendation.title}</h2>
              <p className="mt-2 text-sm text-slate-300">{snapshot.recommendation.topic} · Rating {snapshot.recommendation.rating}</p>
              <p className="my-4 text-sm leading-relaxed text-slate-300">{snapshot.recommendation.rationale}</p>

              <div aria-live="polite" className="mb-5 rounded-xl bg-blue-500/10 p-4">
                <p className="text-sm text-blue-200">Target rating</p>
                <p className="mt-1 text-3xl font-bold tabular-nums">
                  {snapshot.outcome ? `${snapshot.baseline} → ` : ''}{snapshot.targetRating}
                </p>
              </div>

              {snapshot.outcome ? (
                <button type="button" disabled={status === 'loading'} onClick={() => submit({})}
                  className="glass-button-secondary disabled:opacity-50">
                  Reset sample
                </button>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" disabled={status === 'loading'} onClick={() => submit({ result: 'pass' })}
                    className="glass-button disabled:opacity-50">Simulate pass</button>
                  <button type="button" disabled={status === 'loading'} onClick={() => submit({ result: 'fail' })}
                    className="glass-button-secondary disabled:opacity-50">Simulate fail</button>
                </div>
              )}
            </section>

            <section aria-labelledby="history-heading" className="glass-card min-w-0 p-5 sm:p-6">
              <h2 id="history-heading" className="text-lg font-semibold">Sample practice history</h2>
              <ul className="mt-2 divide-y divide-slate-700">
                {snapshot.history.map(row => (
                  <li key={row.topic} className="flex flex-wrap items-baseline justify-between gap-1 py-3 text-sm">
                    <span className="font-medium">{row.topic}</span>
                    <span className="text-slate-300">{row.solvedCount} of {row.attemptedCount} solved</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
