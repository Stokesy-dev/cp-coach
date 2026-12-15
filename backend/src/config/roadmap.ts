export const roadmapTopics = [
  "Arrays & Strings",
  "Hashing",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Stack & Queue",
  "Linked List",
  "Trees & BST",
  "Heap",
  "Backtracking",
  "Graphs",
  "Dynamic Programming",
  "Trie",
  "Union Find (DSU)",
  "Segment Tree (basic)",
  "Bit Manipulation"
] as const;

export type RoadmapTopic = typeof roadmapTopics[number];

// Specificity belongs to the tag/topic pair. For example, "strings" is
// direct for Arrays & Strings but only broad evidence for Trie.
export const topicTags: Record<RoadmapTopic, Record<string, 'direct' | 'broad'>> = {
  "Arrays & Strings": { implementation: 'broad', strings: 'direct', sortings: 'broad' },
  "Hashing": { hashing: 'direct', math: 'broad' },
  "Two Pointers": { "two pointers": 'direct' },
  "Sliding Window": { "two pointers": 'broad' },
  "Binary Search": { "binary search": 'direct' },
  "Stack & Queue": { "data structures": 'broad' },
  "Linked List": { "data structures": 'broad' },
  "Trees & BST": { trees: 'direct', "dfs and similar": 'broad' },
  "Heap": { "data structures": 'broad' },
  "Backtracking": { "brute force": 'broad', "dfs and similar": 'broad' },
  "Graphs": { graphs: 'direct', "dfs and similar": 'broad', "shortest paths": 'direct' },
  "Dynamic Programming": { dp: 'direct' },
  "Trie": { strings: 'broad', "data structures": 'broad', trees: 'broad' },
  "Union Find (DSU)": { dsu: 'direct' },
  "Segment Tree (basic)": { "data structures": 'broad', trees: 'broad' },
  "Bit Manipulation": { bitmasks: 'direct' },
};
