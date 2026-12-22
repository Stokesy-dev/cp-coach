import axios from 'axios';
import { setTimeout as delay } from 'node:timers/promises';

const CF_API_BASE = 'https://codeforces.com/api';

// Shared by both endpoints so a cold catalog and a history fetch respect Codeforces' request interval.
let previousSlot = Promise.resolve();
let nextRequestAt = 0;

function requestCodeforces(method: string, params?: Record<string, string>) {
  const slot = previousSlot.then(async () => {
    const wait = nextRequestAt - performance.now();
    if (wait > 0) await delay(Math.ceil(wait));
    nextRequestAt = performance.now() + 2000;
  });
  previousSlot = slot;
  return slot.then(() => axios.get(`${CF_API_BASE}/${method}`, { params, timeout: 10_000 }));
}

export interface CFSubmission {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  problem: {
    contestId?: number;
    index: string;
    name: string;
    rating?: number;
    tags: string[];
  };
  author: {
    handle: string;
    participantType?: string;
  };
  programmingLanguage: string;
  verdict?: string;
  testset?: string;
  passedTestCount: number;
  timeConsumedMillis: number;
  memoryConsumedBytes: number;
}

// In-memory caches and TTLs
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const PROBLEMS_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SUBMISSIONS_CACHE_TTL_MS = 1 * 60 * 1000;    // 1 minute

let problemsCache: CacheEntry<CFProblem[]> | null = null;
let pendingProblems: Promise<CFProblem[]> | undefined;
const pendingSubmissions = new Map<string, Promise<CFSubmission[]>>();
const submissionsCacheMap = new Map<string, CacheEntry<CFSubmission[]>>();

function rememberSubmissions(handle: string, entry: CacheEntry<CFSubmission[]>) {
  submissionsCacheMap.delete(handle);
  if (submissionsCacheMap.size >= 32) {
    submissionsCacheMap.delete(submissionsCacheMap.keys().next().value!);
  }
  submissionsCacheMap.set(handle, entry);
}

export async function fetchUserSubmissions(handle: string, { fresh = false } = {}): Promise<CFSubmission[]> {
  const now = Date.now();
  const normalizedHandle = handle.toLowerCase().trim();
  const cached = submissionsCacheMap.get(normalizedHandle);

  if (!fresh && cached && now - cached.timestamp < SUBMISSIONS_CACHE_TTL_MS) {
    rememberSubmissions(normalizedHandle, cached);
    return cached.data;
  }

  const pending = pendingSubmissions.get(normalizedHandle);
  if (pending) return pending;
  if (pendingSubmissions.size >= 8) throw new Error('Busy');
  const load = loadSubmissions(handle, normalizedHandle, now)
    .finally(() => pendingSubmissions.delete(normalizedHandle));
  pendingSubmissions.set(normalizedHandle, load);
  return load;
}

async function loadSubmissions(handle: string, normalizedHandle: string, startedAt: number): Promise<CFSubmission[]> {
  try {
    const response = await requestCodeforces('user.status', { handle });
    if (response.data.status !== 'OK') {
      throw new Error(response.data.comment || 'Failed to fetch user submissions');
    }
    const submissions = response.data.result;
    if (!Array.isArray(submissions)) throw new Error('Invalid submission history');
    if ((submissionsCacheMap.get(normalizedHandle)?.timestamp ?? -1) <= startedAt) {
      rememberSubmissions(normalizedHandle, { data: submissions, timestamp: startedAt });
    }
    return submissions;
  } catch (error: any) {
    throw new Error(`Codeforces API Error: ${error.message}`);
  }
}

export interface CFProblem {
  contestId?: number;
  index: string;
  name: string;
  rating?: number;
  tags: string[];
}

export async function fetchAllProblems(): Promise<CFProblem[]> {
  const now = Date.now();

  if (problemsCache && now - problemsCache.timestamp < PROBLEMS_CACHE_TTL_MS) {
    return problemsCache.data;
  }

  pendingProblems ??= loadProblems().finally(() => { pendingProblems = undefined; });
  return pendingProblems;
}

async function loadProblems(): Promise<CFProblem[]> {
  try {
    const response = await requestCodeforces('problemset.problems');
    if (response.data.status !== 'OK') {
      throw new Error(response.data.comment || 'Failed to fetch problems');
    }
    const problems = response.data.result?.problems;
    if (!Array.isArray(problems)) throw new Error('Invalid problem catalog');
    problemsCache = { data: problems, timestamp: Date.now() };
    return problems;
  } catch (error: any) {
    throw new Error(`Codeforces API Error: ${error.message}`);
  }
}
