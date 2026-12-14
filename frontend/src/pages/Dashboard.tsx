import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowUpRight,
  Code2,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { roadmapAPI, type Assistance, type Recommendation } from '../api';
import PracticeHints from '../components/PracticeHints';
import PracticeReview, {
  type PracticeReviewData,
} from '../components/PracticeReview';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToRoadmap, type RoadmapConnection } from '../roadmapLive';
import './Dashboard.css';

interface RoadmapItem {
  topic: string;
  attemptedCount: number;
  solvedCount: number;
  targetRating: number;
  progressSyncedAt?: string | null;
  codeforcesHandle?: string | null;
}

function messageFor(error: unknown, fallback: string) {
  const message = (
    error as { response?: { data?: { error?: unknown } } } | null
  )?.response?.data?.error;
  return typeof message === 'string' && message ? message : fallback;
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('cpcoach-practice-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [roadmap, setRoadmap] = useState<RoadmapItem[]>([]);
  const [review, setReview] = useState<PracticeReviewData>();
  const [reviewLoading, setReviewLoading] = useState(true);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState('');
  const [assistance, setAssistance] = useState<Assistance | ''>('');
  const [recommendation, setRecommendation] = useState<Recommendation | null>(
    null,
  );
  const [loadingRec, setLoadingRec] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveConnection, setLiveConnection] =
    useState<RoadmapConnection>('connecting');
  const latestRoadmapRequest = useRef(0);
  const latestReviewRequest = useRef(0);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const moveFocusToPractice = useRef(false);

  useEffect(() => {
    if (!moveFocusToPractice.current) return;
    moveFocusToPractice.current = false;
    practiceHeading.current?.focus();
  }, [recommendation]);

  const fetchRoadmap = useCallback(async () => {
    const request = ++latestRoadmapRequest.current;
    try {
      const data = await roadmapAPI.getRoadmap();
      if (request === latestRoadmapRequest.current) setRoadmap(data);
    } catch (error) {
      if (request === latestRoadmapRequest.current) {
        setError(messageFor(error, 'Could not load your roadmap.'));
      }
    }
  }, []);

  const fetchReview = useCallback(async () => {
    const request = ++latestReviewRequest.current;
    setReviewLoading(true);
    setReviewError(null);
    try {
      const data = await roadmapAPI.getPracticeReview();
      if (request === latestReviewRequest.current) setReview(data);
    } catch {
      if (request === latestReviewRequest.current)
        setReviewError('Could not load your practice review.');
    } finally {
      if (request === latestReviewRequest.current) setReviewLoading(false);
    }
  }, []);

  const refreshDashboard = useCallback(() => {
    void fetchRoadmap();
    void fetchReview();
  }, [fetchRoadmap, fetchReview]);

  useEffect(() => {
    refreshDashboard();
    const unsubscribe = subscribeToRoadmap(refreshDashboard, setLiveConnection);
    return () => {
      latestRoadmapRequest.current++;
      latestReviewRequest.current++;
      unsubscribe();
    };
  }, [refreshDashboard]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem('cpcoach-practice-theme', next ? 'dark' : 'light');
    } catch {}
  }

  async function getRecommendation() {
    setFeedbackNotice('');
    setLoadingRec(true);
    setError(null);
    try {
      const data = await roadmapAPI.getRecommendation();
      setAssistance('');
      moveFocusToPractice.current = true;
      setRecommendation(data);
    } catch (error) {
      setError(
        messageFor(error, 'Could not get a recommendation. Please try again.'),
      );
    } finally {
      setLoadingRec(false);
    }
  }

  async function recordFeedback(result: 'pass' | 'fail') {
    if (!recommendation) return;
    const handle = recommendation.codeforcesHandle ?? linkedHandle;
    if (!handle) {
      setError(
        'Refresh your linked Codeforces handle before recording feedback.',
      );
      return;
    }
    setSubmittingFeedback(true);
    setError(null);
    try {
      const saved = await roadmapAPI.submitFeedback(
        recommendation.topic,
        result,
        recommendation.problemId,
        {
          handle,
          assistance: result === 'pass' ? assistance || undefined : undefined,
        },
      );
      setFeedbackNotice(
        saved.recorded === false
          ? 'Feedback for this problem was already counted toward difficulty.'
          : result === 'pass'
            ? 'Practice report saved. Refresh Codeforces to update verified solves.'
            : 'Saved for revision. Your difficulty target was updated.',
      );
      moveFocusToPractice.current = true;
      setRecommendation(null);
      refreshDashboard();
    } catch (error) {
      setError(
        messageFor(error, 'Could not save your feedback. Please try again.'),
      );
    } finally {
      setSubmittingFeedback(false);
    }
  }

  async function refreshCodeforces() {
    setSyncing(true);
    setError(null);
    try {
      await roadmapAPI.sync();
      await fetchRoadmap();
      void fetchReview();
    } catch (error) {
      setError(
        messageFor(
          error,
          'Could not refresh Codeforces. Your last saved roadmap is still available.',
        ),
      );
    } finally {
      setSyncing(false);
    }
  }

  const lastSync = roadmap[0]?.progressSyncedAt ?? user?.progressSyncedAt;
  const linkedHandle = roadmap[0]?.codeforcesHandle ?? user?.codeforcesHandle;
  // A previously loaded review must not follow a newly linked account to the screen.
  const matchingReview =
    review?.codeforcesHandle === undefined ||
    review.codeforcesHandle?.toLowerCase() === linkedHandle?.toLowerCase()
      ? review
      : undefined;
  const liveLabel =
    liveConnection === 'connected'
      ? 'Live sync connected'
      : liveConnection === 'connecting'
        ? 'Connecting live sync…'
        : 'Live sync offline';

  return (
    <div className="coach-dashboard" data-theme={dark ? 'dark' : 'light'}>
      <header className="coach-top">
        <div className="coach-wrap coach-top__inner">
          <div className="coach-brand">
            <span className="coach-logo">
              <Code2 size={19} aria-hidden="true" />
            </span>
            CPCoach
          </div>
          <div className="coach-top__actions">
            <button
              className="coach-button"
              disabled={syncing || !linkedHandle}
              onClick={refreshCodeforces}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {syncing ? 'Refreshing…' : 'Refresh Codeforces'}
            </button>
            <button
              className="coach-button coach-icon"
              aria-label="Settings"
              onClick={() => navigate('/settings')}
            >
              <Settings size={17} />
            </button>
            <button
              className="coach-button coach-icon"
              aria-label="Dark theme"
              aria-pressed={dark}
              onClick={toggleTheme}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="coach-button coach-icon"
              aria-label="Log out"
              onClick={logout}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>
      <main className="coach-wrap coach-main">
        <div className="coach-intro">
          <div>
            <h1>
              Your next <mark>practice</mark>
            </h1>
            <p className="coach-muted">
              Work through one problem with hints available when you need them.
            </p>
          </div>
          <div className="coach-account">
            <strong>{user?.username}</strong>
            {linkedHandle && <span>Codeforces: {linkedHandle}</span>}
            <span>
              {lastSync
                ? `Codeforces synced ${new Date(lastSync).toLocaleString()}`
                : 'Awaiting first Codeforces sync'}
            </span>
            <span
              className={
                liveConnection === 'connected' ? 'coach-connected' : ''
              }
              role="status"
            >
              {liveLabel}
            </span>
          </div>
        </div>
        {error && (
          <div className="coach-alert" role="alert">
            <p>{error}</p>
            <button
              className="coach-button coach-icon"
              aria-label="Dismiss error"
              onClick={() => setError(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="coach-layout">
          <section
            className="coach-card coach-practice"
            aria-labelledby="practice-heading"
          >
            <h2 id="practice-heading" ref={practiceHeading} tabIndex={-1}>
              {recommendation?.title ?? 'Current training'}
            </h2>
            <div role="status" aria-live="polite">
              {feedbackNotice && (
                <p className="coach-notice">{feedbackNotice}</p>
              )}
            </div>
            {!recommendation && (
              <div className="coach-start">
                <p className="coach-muted">
                  Get an unsolved problem matched to your topic history and
                  rating target.
                </p>
                <button
                  className="coach-button coach-button--primary"
                  disabled={loadingRec}
                  onClick={getRecommendation}
                >
                  {loadingRec ? 'Finding a problem…' : 'Get Recommendation'}
                </button>
              </div>
            )}
            {recommendation && (
              <>
                <div className="coach-pills">
                  <span className="coach-badge">{recommendation.topic}</span>
                  <span className="coach-badge coach-badge--rating">
                    {recommendation.rating ?? 'Unrated'}
                  </span>
                </div>
                <p className="coach-rationale">{recommendation.rationale}</p>
                <a
                  className="coach-button"
                  href={recommendation.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open problem on Codeforces{' '}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <PracticeHints
                  key={`${recommendation.codeforcesHandle ?? linkedHandle}:${recommendation.problemId}`}
                  tags={recommendation.tags}
                />
                <section className="coach-section">
                  <h3>Report your practice</h3>
                  <p className="coach-muted">
                    Feedback adjusts your difficulty. Codeforces sync updates
                    verified solves.
                  </p>
                  <label className="coach-assistance">
                    Help used (optional)
                    <select
                      value={assistance}
                      onChange={(event) =>
                        setAssistance(event.target.value as Assistance | '')
                      }
                    >
                      <option value="">Unspecified</option>
                      <option value="assisted">Used help</option>
                      <option value="independent">Solved independently</option>
                    </select>
                  </label>
                  <div className="coach-pills">
                    <button
                      className="coach-button coach-button--primary"
                      disabled={submittingFeedback}
                      onClick={() => recordFeedback('pass')}
                    >
                      Solved
                    </button>
                    <button
                      className="coach-button"
                      disabled={submittingFeedback}
                      onClick={() => recordFeedback('fail')}
                    >
                      Save for revision
                    </button>
                  </div>
                </section>
              </>
            )}
          </section>
          <PracticeReview
            roadmap={roadmap}
            verified={Boolean(lastSync)}
            review={matchingReview}
            preferredTopic={recommendation?.topic}
            loading={reviewLoading}
            error={reviewError}
            onRetry={fetchReview}
          />
        </div>
      </main>
    </div>
  );
}
