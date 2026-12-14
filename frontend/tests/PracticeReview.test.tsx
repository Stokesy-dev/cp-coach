import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PracticeReview, type PracticeReviewData } from '../src/components/PracticeReview';

const roadmap = [
  { topic: 'Graphs', attemptedCount: 10, solvedCount: 6, targetRating: 1400 },
  { topic: 'Dynamic Programming', attemptedCount: 0, solvedCount: 0, targetRating: 1200 },
];

const review: PracticeReviewData = {
  assistanceByTopic: {
    Graphs: { independent: 1, assisted: 2, unspecified: 1 },
  },
  recentContest: {
    contestId: 1272, url: 'https://codeforces.com/contest/1272', solvedCount: 2, attemptedCount: 3,
  },
  revision: [
    { problemId: '1272A', topic: 'Graphs', title: 'Practice problem', url: 'https://codeforces.com/contest/1272/problem/A' },
  ],
  codeforcesStatus: 'available',
};

describe('PracticeReview', () => {
  it('shows verified counts and independent feedback counts for the selected topic', () => {
    render(<PracticeReview roadmap={roadmap} review={review} preferredTopic="Graphs" />);

    expect(screen.getByText(/6 of 10 attempted problems solved in Graphs/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Verified solves in Graphs' })).toHaveAttribute('value', '6');
    const notes = screen.getByRole('region', { name: 'Topic mastery' });
    expect(within(notes).getByText('Unspecified').nextElementSibling).toHaveTextContent('1');

    fireEvent.change(screen.getByRole('combobox', { name: 'Topic' }), { target: { value: 'Dynamic Programming' } });
    expect(screen.getByText(/No verified attempts in Dynamic Programming yet/)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(within(notes).getByText('Unspecified').nextElementSibling).toHaveTextContent('0');

    expect(screen.getByRole('link', { name: 'Contest 1272' })).toHaveAttribute('href', review.recentContest?.url);
    expect(screen.getByText(/2 of 3 attempted problems accepted during the contest/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practice problem' })).toHaveAttribute('href', review.revision[0]?.url);
  });

  it('retains saved revision items if Codeforces cannot be reached', () => {
    render(<PracticeReview
      roadmap={roadmap}
      verified={false}
      review={{ ...review, recentContest: null, codeforcesStatus: 'unavailable' }}
    />);

    expect(screen.getByText(/No verified history yet/)).toBeInTheDocument();
    expect(screen.getByText(/Contest history is temporarily unavailable/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practice problem' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Contest/ })).not.toBeInTheDocument();
  });

  it('offers a retry without hiding the verified topic snapshot', () => {
    const onRetry = vi.fn();
    render(<PracticeReview roadmap={roadmap} error="Practice review is unavailable." onRetry={onRetry} />);

    expect(screen.getByText(/6 of 10 attempted problems solved in Graphs/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry review' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
