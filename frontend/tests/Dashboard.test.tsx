import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/contexts/AuthContext';
import Dashboard from '../src/pages/Dashboard';
import { subscribeToRoadmap } from '../src/roadmapLive';

vi.mock('../src/roadmapLive', () => ({
  subscribeToRoadmap: vi.fn(() => () => {}),
}));

vi.mock('../src/api', () => ({
  authAPI: {
    getMe: vi.fn().mockResolvedValue({ id: '1', githubId: '123', username: 'testuser', codeforcesHandle: 'tourist', avatarUrl: '' }),
    logout: vi.fn()
  },
  roadmapAPI: {
    getRoadmap: vi.fn().mockResolvedValue([
      { topic: 'Graphs', attemptedCount: 10, solvedCount: 2, targetRating: 1200, weaknessScore: 1.5 }
    ]),
    getRecommendation: vi.fn().mockResolvedValue({
      title: 'Graph Problem',
      url: 'https://codeforces.com',
      rating: 1200,
      topic: 'Graphs',
      tags: ['graphs'],
      rationale: 'Test rationale',
      problemId: '123A'
    }),
    sync: vi.fn().mockResolvedValue({ syncedAt: '2026-12-13T08:00:00Z' }),
    submitFeedback: vi.fn().mockResolvedValue({ message: 'Success' })
  }
}));

describe('Dashboard component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', { getItem: () => 'dashboard-test-token', removeItem: vi.fn() });
  });

  afterEach(() => vi.unstubAllGlobals());
  it('renders recommendation and submits feedback', async () => {
    const { roadmapAPI } = await import('../src/api');

    render(
      <AuthProvider>
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Get Recommendation')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Get Recommendation'));

    await waitFor(() => {
      expect(screen.getByText('Graph Problem')).toBeInTheDocument();
      expect(screen.getByText(/Test rationale/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Help used (optional)'), { target: { value: 'assisted' } });
    fireEvent.click(screen.getByText('Solved'));

    await waitFor(() => {
      expect(roadmapAPI.submitFeedback).toHaveBeenCalledWith('Graphs', 'pass', '123A', { assistance: 'assisted', handle: 'tourist' });
    });
  });

  it('refreshes the target rating when another tab updates the roadmap', async () => {
    const { roadmapAPI } = await import('../src/api');
    render(
      <AuthProvider>
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByText(/Target: 1200/)).toBeInTheDocument();
    const [onUpdate, onConnection] = vi.mocked(subscribeToRoadmap).mock.calls[0]!;
    vi.mocked(roadmapAPI.getRoadmap).mockResolvedValueOnce([
      { topic: 'Graphs', attemptedCount: 11, solvedCount: 3, targetRating: 1300, weaknessScore: 1.4 }
    ]);
    act(() => {
      onConnection('connected');
      onUpdate();
    });

    expect(screen.getByText('Live sync connected')).toBeInTheDocument();
    expect(await screen.findByText(/Target: 1300/)).toBeInTheDocument();
  });

  it('refreshes verified history and shows the sync time', async () => {
    const { roadmapAPI } = await import('../src/api');
    render(<AuthProvider><MemoryRouter><Dashboard /></MemoryRouter></AuthProvider>);
    const refresh = await screen.findByRole('button', { name: 'Refresh Codeforces' });
    await waitFor(() => expect(refresh).toBeEnabled());
    vi.mocked(roadmapAPI.getRoadmap).mockResolvedValueOnce([
      { topic: 'Graphs', attemptedCount: 10, solvedCount: 2, targetRating: 1200, weaknessScore: 1.5, progressSyncedAt: '2026-12-13T08:00:00Z' }
    ]);
    fireEvent.click(refresh);
    expect(await screen.findByText(/Codeforces synced/)).toBeInTheDocument();
    expect(roadmapAPI.sync).toHaveBeenCalledTimes(1);
  });


  it('tells the learner when feedback was already counted', async () => {
    const { roadmapAPI } = await import('../src/api');
    vi.mocked(roadmapAPI.submitFeedback).mockResolvedValueOnce({ recorded: false });
    render(<AuthProvider><MemoryRouter><Dashboard /></MemoryRouter></AuthProvider>);
    fireEvent.click(await screen.findByText('Get Recommendation'));
    fireEvent.click(await screen.findByText('Solved'));
    expect(await screen.findByText(/already counted toward difficulty/)).toBeInTheDocument();
  });

});
