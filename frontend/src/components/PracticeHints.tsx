import { useEffect, useId, useRef, useState } from 'react';

const stages = ['Nudge', 'Technique', 'Approach'] as const;
type HintSequence = readonly [string, string, string];

const taggedHints: readonly [readonly string[], HintSequence][] = [
  [['binary search'], [
    'Ask what changes when a candidate answer gets larger.',
    'Look for a yes-or-no feasibility check whose answer changes at most once across an ordered range.',
    'If the check is monotone, bracket the possible answer and use binary search. Test the boundaries and make sure each step shrinks the range.',
  ]],
  [['two pointers'], [
    'Look for pairs or ranges where moving one endpoint rules out several choices.',
    'Try keeping two indices instead of examining every pair. If they bound a contiguous range, consider a sliding window.',
    'Write down what the indices represent. Prove why each move cannot skip a valid answer, then check whether either index needs to move backward.',
  ]],
  [['dp'], [
    'Find two partial decisions that leave the same work to do.',
    'Try dynamic programming if the remaining answer depends only on a small state. Describe that state in one sentence.',
    'Set the initial states, derive transitions from the possible next decisions, and choose an order that computes dependencies first. Count states and transitions to check the time limit.',
  ]],
  [['dsu'], [
    'Ask which information matters when two groups are joined.',
    'Try disjoint-set union if the groups only merge and you need to know whether two items are connected.',
    'Represent each group by a root. Find both roots before a merge, update the larger group’s data if needed, and reserve ordinary disjoint-set union for cases without splits.',
  ]],
  [['shortest paths'], [
    'Separate what you can represent as a state from what it costs to move between states.',
    'Choose a shortest-path method to match the costs. Breadth-first search handles unit costs; Dijkstra’s algorithm requires nonnegative costs.',
    'Initialize the start state and update a neighbor when you find a better distance. Check unreachable states and whether the goal is one state or any of several.',
  ]],
  [['graphs', 'dfs and similar', 'trees'], [
    'Draw a small instance and decide what should be a vertex and what should be an edge.',
    'Try a traversal if reachability, order, or connectivity is central. Check edge direction and whether the graph can have cycles.',
    'Decide when a vertex becomes visited and what a traversal should return or record. Try a disconnected example and a cycle, if the problem permits them.',
  ]],
  [['data structures', 'segment tree', 'heap'], [
    'List the operations you need to repeat, along with how often each occurs.',
    'Match a structure to those operations. A heap supports repeated next-minimum or next-maximum queries; a segment tree supports suitable range aggregates and updates.',
    'Write the meaning of each stored value and how an update preserves it. Check complexity for the full operation sequence, including initialization.',
  ]],
  [['strings', 'hashing'], [
    'Identify what needs comparing: entire values, character counts, or substrings.',
    'Look for repeated work you can avoid with a frequency table, prefix information, or a hash-based lookup.',
    'State exactly what the lookup key represents and how it updates. Test repeated characters and the smallest valid input. If a hash stands in for equality, account for collisions.',
  ]],
  [['greedy', 'sortings'], [
    'Try arranging the choices in an order that makes the next decision easier.',
    'Look for a greedy choice that can be made without losing an optimal answer. One example is choosing an order that makes an exchange argument possible.',
    'Try to replace the first choice in an optimal answer with your preferred choice. Find the smallest counterexample if the replacement breaks feasibility or worsens the result.',
  ]],
  [['bitmasks'], [
    'Identify which decisions are yes-or-no and whether their number is small.',
    'Try a bitmask if each bit can represent one independent membership choice, and check whether the number of subsets fits the constraints.',
    'Map bits to items explicitly. Start with the empty mask and test how setting, clearing, or reading a bit changes the state.',
  ]],
];

const fallback: HintSequence = [
  'Work a small example by hand. Which choices affect the answer?',
  'Write a direct method first, then compare its time complexity with the largest allowed input.',
  'Identify the repeated operation in that method and try to remove it. Check your revised approach against the direct method on small inputs and edge cases.',
];

export default function PracticeHints({ tags }: { tags: readonly string[] }) {
  const [revealed, setRevealed] = useState(0);
  const latestHeading = useRef<HTMLHeadingElement>(null);
  const sectionId = useId();
  const hints = taggedHints.find(([family]) => family.some(tag => tags.includes(tag)))?.[1] ?? fallback;

  useEffect(() => {
    if (revealed > 0) latestHeading.current?.focus();
  }, [revealed]);

  return (
    <section className="practice-hints" aria-labelledby={sectionId}>
      <div className="practice-hints__header">
        <h3 id={sectionId}>Progressive hints</h3>
        <span>{revealed} of {hints.length} revealed</span>
      </div>
      <p className="practice-hints__intro">Use these topic-based prompts for practice outside active contests.</p>
      {revealed > 0 && (
        <ol className="practice-hints__list">
          {hints.slice(0, revealed).map((hint, index) => {
            const textId = `${sectionId}-hint-${index}`;
            return (
              <li className="practice-hints__item" key={stages[index]}>
                <h4
                  ref={index === revealed - 1 ? latestHeading : undefined}
                  tabIndex={-1}
                  aria-describedby={textId}
                >
                  {stages[index]}
                </h4>
                <p id={textId}>{hint}</p>
              </li>
            );
          })}
        </ol>
      )}
      <button
        className="coach-button coach-button--primary practice-hints__action"
        type="button"
        onClick={() => setRevealed(count => Math.min(count + 1, hints.length))}
        disabled={revealed === hints.length}
      >
        {revealed === 0 ? 'Reveal first hint' : revealed === hints.length ? 'All hints revealed' : 'Reveal next hint'}
      </button>
    </section>
  );
}
