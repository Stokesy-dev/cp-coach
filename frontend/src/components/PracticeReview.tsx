import { useId, useState } from 'react';

export interface PracticeReviewTopic {
  topic: string;
  attemptedCount: number;
  solvedCount: number;
  targetRating: number;
}

interface AssistanceCounts {
  independent: number;
  assisted: number;
  unspecified: number;
}

export interface PracticeReviewData {
  codeforcesHandle?: string | null;
  assistanceByTopic: Record<string, AssistanceCounts>;
  revision: Array<{ problemId: string; topic: string; title: string; url: string }>;
  recentContest: { contestId: number; url: string; solvedCount: number; attemptedCount: number } | null;
  codeforcesStatus: 'available' | 'unavailable' | 'unlinked';
}

interface PracticeReviewProps {
  roadmap: readonly PracticeReviewTopic[];
  review?: PracticeReviewData | null;
  preferredTopic?: string;
  verified?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function PracticeReview({
  roadmap, review, preferredTopic, verified = true, loading = false, error, onRetry,
}: PracticeReviewProps) {
  const baseId = useId();
  const [selectedTopic, setSelectedTopic] = useState('');
  const selected = roadmap.find(row => row.topic === selectedTopic)
    ?? roadmap.find(row => row.topic === preferredTopic)
    ?? roadmap[0];
  const notes = selected ? review?.assistanceByTopic[selected.topic] : undefined;
  const contest = review?.recentContest;

  return (
    <aside className="practice-review" aria-label="Learning review">
      <section className="coach-card practice-review-card" aria-labelledby={`${baseId}-mastery`}>
        <p className="coach-eyebrow">Codeforces history</p>
        <h2 id={`${baseId}-mastery`}>Topic mastery</h2>
        {selected && (
          <label className="practice-review-topic">
            <span>Topic</span>
            <select value={selected.topic} onChange={event => setSelectedTopic(event.target.value)}>
              {roadmap.map(row => <option key={row.topic}>{row.topic}</option>)}
            </select>
          </label>
        )}
        <div aria-live="polite">
          {verified && selected ? (
            <>
              <p className="coach-muted practice-review-summary">
                {selected.attemptedCount
                  ? <>{selected.solvedCount} of {selected.attemptedCount} attempted problems solved in {selected.topic}.</>
                  : <>No verified attempts in {selected.topic} yet.</>}
                {' '}Target rating {selected.targetRating}.
              </p>
              {selected.attemptedCount > 0 && (
                <progress className="practice-review-meter"
                  value={selected.solvedCount} max={selected.attemptedCount}
                  aria-label={`Verified solves in ${selected.topic}`} />
              )}
            </>
          ) : (
            <p className="coach-muted">No verified history yet. Refresh Codeforces to load your attempts.</p>
          )}
        </div>
        <div className="practice-review-section">
          <h3>Practice notes</h3>
          <p className="coach-muted">
            {selected ? `Help you reported for ${selected.topic}.` : 'Optional help reports from your practice.'}
          </p>
          {review && selected && (
            <dl className="practice-review-notes">
              <div><dt>Independent</dt><dd>{notes?.independent ?? 0}</dd></div>
              <div><dt>Used help</dt><dd>{notes?.assisted ?? 0}</dd></div>
              <div><dt>Unspecified</dt><dd>{notes?.unspecified ?? 0}</dd></div>
            </dl>
          )}
          <p className="coach-muted">These reports are separate from verified solves.</p>
        </div>
      </section>

      <section className="coach-card practice-review-card" aria-labelledby={`${baseId}-revision`}>
        <p className="coach-eyebrow">Review</p>
        <h2 id={`${baseId}-revision`}>Contest and revision</h2>
        {loading && <p className="coach-muted" role="status">Loading practice review…</p>}
        {error && (
          <div className="practice-review-error">
            <p className="coach-muted" role="status">{error}</p>
            {onRetry && <button type="button" className="coach-button" onClick={onRetry}>Retry review</button>}
          </div>
        )}
        {review && (
          <>
            {contest ? (
              <p className="practice-review-summary">
                <a href={contest.url} target="_blank" rel="noopener noreferrer">Contest {contest.contestId}</a>
                {' · '}{contest.solvedCount} of {contest.attemptedCount} attempted problems accepted during the contest.
              </p>
            ) : (
              <p className="coach-muted">
                {review.codeforcesStatus === 'unavailable'
                  ? 'Contest history is temporarily unavailable. Recent solves could not be checked for revision.'
                  : review.codeforcesStatus === 'unlinked'
                    ? 'Link a Codeforces handle to see contest history.'
                    : 'No contest attempts found in your Codeforces history.'}
              </p>
            )}
            <div className="practice-review-section">
              <h3>Revision queue</h3>
              {review.revision.length > 0 ? (
                <ul className="practice-review-queue">
                  {review.revision.map(item => (
                    <li key={`${item.problemId}:${item.topic}`}>
                      <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                      <span className="coach-muted">{item.topic}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="coach-muted">No problems to revisit yet.</p>}
            </div>
          </>
        )}
      </section>
    </aside>
  );
}

export default PracticeReview;
