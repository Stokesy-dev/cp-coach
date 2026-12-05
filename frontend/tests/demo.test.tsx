import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import { demoAPI, authAPI } from '../src/api';
import type { DemoSnapshot } from '../src/api';

vi.mock('../src/api', () => ({
  demoAPI: { load: vi.fn(), feedback: vi.fn() },
  authAPI: { getMe: vi.fn() },
}));

const sample: DemoSnapshot = {
  sample: true,
  baseline: 1500,
  targetRating: 1500,
  outcome: null,
  history: [{ topic: 'Dynamic Programming', attemptedCount: 8, solvedCount: 2 }],
  recommendation: {
    title: 'Workshop Schedule',
    topic: 'Dynamic Programming',
    rating: 1500,
    rationale: 'Sample explanation.',
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('localStorage', { getItem: () => null });
  window.history.replaceState({}, '', '/');
});

it('offers Try Demo and renders the backend recommendation without loading the account', async () => {
  vi.mocked(demoAPI.load).mockResolvedValue(sample);
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: 'Try Demo' }));
  expect(await screen.findByRole('heading', { name: 'Workshop Schedule' })).toBeInTheDocument();
  expect(screen.getByText('2 of 8 solved')).toBeInTheDocument();
  expect(authAPI.getMe).not.toHaveBeenCalled();
});

it('opens directly, retries a failed load and displays both simulated outcomes', async () => {
  window.history.replaceState({}, '', '/demo');
  vi.mocked(demoAPI.load).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(sample);
  vi.mocked(demoAPI.feedback).mockImplementation(async outcome => ({
    ...sample,
    outcome,
    targetRating: outcome === 'pass' ? 1600 : 1400,
  }));

  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  await user.click(await screen.findByRole('button', { name: 'Simulate pass' }));
  expect(await screen.findByText('1500 → 1600')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reset sample' }));
  await user.click(await screen.findByRole('button', { name: 'Simulate fail' }));
  expect(await screen.findByText('1500 → 1400')).toBeInTheDocument();
});

it.each(['/dashboard', '/settings', '/link-handle'])('redirects a signed-out visit to %s', async path => {
  window.history.replaceState({}, '', path);
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Sign in to CPCoach' })).toBeInTheDocument();
});
