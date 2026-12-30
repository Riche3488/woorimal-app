// 출제: 기본 문제는 쉬운 문제만, 복습 날이 된 오답노트 문제는 다시, 안 푼 문제를 먼저.
import { normalizeAnswer } from './grading';
import { localDay } from './growth';
import { notebook, type Progress } from './progress';
import { BASIC_ROUND_SIZE, ROUND_SIZE } from './round';
import type { AppQuestion, QuestionType } from './types';

const MAX_DUE_IN_ROUND = 1;

type Opts = { count?: number; rng?: Rng; now: number };

type Rng = () => number;

// 기본 문제의 띄어쓰기는 짧은 한 문장만 낸다(2026-12-22 운영자 결정). 여러 문장짜리 긴 글은 단계 겨루기에서만 나온다.
const BASIC_SPACING_MAX = 60; // 음절
const sentenceCount = (text: string) => text.trim().split(/[.?!]+\s+/).length;
export const basicQuestions = (questions: AppQuestion[]): AppQuestion[] =>
  questions.filter(q => q.kind !== 'spacing' || (sentenceCount(q.answer) === 1 && (q.syllables?.length ?? 0) <= BASIC_SPACING_MAX));

// 기본 문제는 쉬운 문제만 낸다(2026-12-23 운영자 결정). 쉬운 문제가 없는 유형은 있는 문제를 그대로 쓴다.
export function easyQuestions(questions: AppQuestion[]): AppQuestion[] {
  const types = new Set(questions.filter(q => q.easy).map(q => q.type));
  return questions.filter(q => q.easy || !types.has(q.type));
}

function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const withShuffledChoices = (q: AppQuestion, rng: Rng): AppQuestion =>
  q.choices ? { ...q, choices: shuffle(q.choices, rng) } : { ...q };

// 같은 낱말이 첫소리·뜻 등 여러 유형으로 들어 있으므로, 한 판에는 정답 낱말 하나를 한 번만 낸다.
export const answerId = (q: AppQuestion) => normalizeAnswer(q.answer);

function claim(taken: Set<string>, q: AppQuestion): boolean {
  const id = answerId(q);
  if (taken.has(id)) return false;
  taken.add(id);
  return true;
}

// 순서를 지키며 앞에서부터 정답 낱말이 겹치지 않게 count개까지 고른다.
export function distinctAnswers(list: AppQuestion[], count: number, taken = new Set<string>()): AppQuestion[] {
  const out: AppQuestion[] = [];
  for (const q of list) {
    if (out.length >= count) break;
    if (claim(taken, q)) out.push(q);
  }
  return out;
}

// 유형을 돌아가며 하나씩 뽑아 문제 수가 적은 유형도 빠지지 않게 한다.
function roundRobin(queues: AppQuestion[][], count: number, taken: Set<string>): AppQuestion[] {
  const qs = queues.map(q => [...q]).filter(q => q.length);
  const out: AppQuestion[] = [];
  while (out.length < count && qs.some(q => q.length)) {
    for (const q of qs) {
      if (out.length >= count) break;
      while (q.length && !claim(taken, q[0])) q.shift();
      if (q.length) out.push(q.shift()!);
    }
  }
  return out;
}

export function pickRound(
  all: AppQuestion[],
  p: Progress,
  { count = BASIC_ROUND_SIZE, rng = Math.random, now, preferExplained = false }: Opts & { preferExplained?: boolean },
): AppQuestion[] {
  const questions = easyQuestions(all);
  const answers = new Set<string>();
  const due = distinctAnswers(dueQuestions(questions, p, now), MAX_DUE_IN_ROUND, answers);
  const taken = new Set(due.map(q => q.key));

  const byType = new Map<string, AppQuestion[]>();
  for (const q of questions) {
    if (taken.has(q.key)) continue;
    const list = byType.get(q.type);
    if (list) list.push(q);
    else byType.set(q.type, [q]);
  }
  const unseen: AppQuestion[][] = [];
  const seen: AppQuestion[][] = [];
  for (const pool of shuffle([...byType.values()], rng)) {
    unseen.push(shuffle(pool.filter(q => !p.stats[q.key]?.seen), rng));
    seen.push(pool.filter(q => p.stats[q.key]?.seen).sort((a, b) => p.stats[a.key].lastAt - p.stats[b.key].lastAt));
  }
  if (preferExplained) {
    // 유형 순환과 처음 푸는 문제 우선은 유지하고, 같은 대기열 안에서 해설을 먼저 본다.
    const explanationRank = (q: AppQuestion) => q.explain.trim() ? 0 : 1;
    for (const queue of [...unseen, ...seen]) {
      queue.sort((a, b) => explanationRank(a) - explanationRank(b));
    }
  }
  const need = count - due.length;
  const fresh = roundRobin(unseen, need, answers);
  const rest = fresh.length < need ? roundRobin(seen, need - fresh.length, answers) : [];
  return shuffle([...due, ...fresh, ...rest], rng).map(q => withShuffledChoices(q, rng));
}

// 복습 날이 된 오답노트 문제(오래 밀린 순).
function dueQuestions(questions: AppQuestion[], p: Progress, now: number): AppQuestion[] {
  const today = localDay(new Date(now));
  return notebook(p, questions, 'review', today).filter(q => p.stats[q.key].dueDay! <= today);
}

// 복습 판: 복습 날이 된 문제 먼저, 모자라면 아직 날이 안 된 노트 문제(최근에 틀린 순).
export function pickReviewRound(questions: AppQuestion[], p: Progress, { count = ROUND_SIZE, rng = Math.random, now }: Opts): AppQuestion[] {
  const today = localDay(new Date(now));
  const all = notebook(p, questions, 'review', today);
  const due = all.filter(q => p.stats[q.key].dueDay! <= today);
  const later = all.filter(q => p.stats[q.key].dueDay! > today)
    .sort((a, b) => (p.stats[b.key].lastWrongAt ?? 0) - (p.stats[a.key].lastWrongAt ?? 0));
  return distinctAnswers([...due, ...later], count).map(q => withShuffledChoices(q, rng));
}

// ⭐ 판: 담은 문제를 오래전에 푼 순으로.
export function pickStarredRound(questions: AppQuestion[], p: Progress, { count = ROUND_SIZE, rng = Math.random, now }: Opts): AppQuestion[] {
  return distinctAnswers(notebook(p, questions, 'starred', localDay(new Date(now))), count).map(q => withShuffledChoices(q, rng));
}

// 유형 연습: 그 유형만. 복습 날이 된 노트 문제 → 안 푼 문제 → 오래전에 푼 문제.
export function pickTypeRound(questions: AppQuestion[], p: Progress, type: QuestionType, { count = BASIC_ROUND_SIZE, rng = Math.random, now }: Opts): AppQuestion[] {
  const pool = easyQuestions(questions.filter(q => q.type === type));
  const due = dueQuestions(pool, p, now);
  const taken = new Set(due.map(q => q.key));
  const rest = pool.filter(q => !taken.has(q.key));
  const unseen = shuffle(rest.filter(q => !p.stats[q.key]?.seen), rng);
  const seen = rest.filter(q => p.stats[q.key]?.seen).sort((a, b) => p.stats[a.key].lastAt - p.stats[b.key].lastAt);
  return shuffle(distinctAnswers([...due, ...unseen, ...seen], count), rng).map(q => withShuffledChoices(q, rng));
}
