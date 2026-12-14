import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import PracticeHints from '../src/components/PracticeHints';

it('reveals tag-based hints one at a time and focuses the latest hint', () => {
  render(<PracticeHints tags={['dp']} />);

  expect(screen.queryByRole('heading', { name: 'Nudge' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal first hint' }));
  expect(screen.getByRole('heading', { name: 'Nudge' })).toHaveFocus();
  expect(screen.queryByRole('heading', { name: 'Technique' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Reveal next hint' }));
  const technique = screen.getByRole('heading', { name: 'Technique' });
  expect(technique).toHaveFocus();
  expect(technique).toHaveAccessibleDescription(/try dynamic programming/i);
  expect(screen.getByRole('heading', { name: 'Nudge' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Reveal next hint' }));
  expect(screen.getByRole('heading', { name: 'Approach' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'All hints revealed' })).toBeDisabled();
});

it('starts a different problem with hidden hints and offers a fallback prompt', () => {
  const { rerender } = render(<PracticeHints key="100A" tags={['dp']} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reveal first hint' }));
  rerender(<PracticeHints key="100B" tags={['implementation']} />);

  expect(screen.queryByRole('heading', { name: 'Nudge' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reveal first hint' }));
  expect(screen.getByRole('heading', { name: 'Nudge' })).toHaveAccessibleDescription(/work a small example/i);
});
