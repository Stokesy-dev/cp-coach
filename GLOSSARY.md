# CPCoach

CPCoach helps competitive programmers decide what to practice next.

## Language

**Problem ID**:
The Codeforces contest number followed by the problem index, such as `1154E`.

**Target rating**:
The difficulty CPCoach aims for in a **roadmap topic**. A learner's **practice profile** can adjust it in steps of 50 or 100.

**Recommendation rationale**:
The explanation of how a problem fits the learner's topic history and **target rating**, including any **broad match**.

**Roadmap topic**:
One of the 16 practice categories a learner can choose. Several topics can share a Codeforces tag.

**Topic evidence**:
The reasons a problem matches a **roadmap topic**. A problem can earn progress in several topics when each has a **direct match** or a **curated match**.

**Curated match**:
A problem manually identified as practice for a particular **roadmap topic**. It takes precedence over conflicting **broad matches**.

**Direct match**:
A Codeforces tag specific enough to identify a **roadmap topic**, such as `dp` for Dynamic Programming.

**Broad match**:
A tag that suggests a **roadmap topic** without establishing the technique, such as `data structures` for Heap. It can support a labelled fallback recommendation but gives no topic-specific progress.

**Coach picks**:
Practice in which CPCoach chooses the topic and recommends a problem.

**Choose a topic**:
Practice in which the learner selects one or more **roadmap topics** and CPCoach recommends a matching problem.

**Practice profile**:
A learner's saved practice preferences, difficulty adjustments and revision list for a Codeforces handle. Different learners can practise with the same handle while keeping separate profiles.

**Draft filters**:
Unfinished changes to a learner's practice preferences, such as a custom rating range with a missing minimum. The **practice profile** retains the last valid preferences while the learner edits them.

**Match any**:
A problem qualifies if it matches at least one selected **roadmap topic**.

**Match all**:
A problem qualifies if each selected **roadmap topic** has distinct **topic evidence**. One tag alone cannot satisfy two topics.

**Daily practice plan**:
A set of problems chosen for a learner's practice on a given day.

**Upsolving**:
Solving a contest problem after the contest ends because the learner did not solve it during the contest.

**Topic mastery**:
An estimate of how reliably a learner can solve problems in a topic at a given difficulty.

**Verified solve**:
A distinct problem with an accepted submission from the linked contest handle. Verification establishes acceptance, not whether the learner used help.

**Assisted solve**:
A solve for which the learner reports using help, such as a hint or editorial.

**Independent solve**:
A solve the learner reports completing without help.
