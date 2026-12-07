// 낱말 도감: 맞힌·외운 문제의 정답 낱말을 하나씩 센다. 같은 낱말의 첫소리·뜻 문제는 한 낱말로 센다.
import { normalizeAnswer } from './grading';
import type { Progress } from './progress';
import type { AppQuestion, QuestionType } from './types';
import type { Discovery } from './activity';
import type { SaveData } from '../data/save';

// 정답이 낱말인 유형만(띄어쓰기·쓰임은 문장, 속담은 활용형 빈칸이라 뺀다).
const WORD_TYPES = new Set<QuestionType>(['meaning', 'chosung', 'spelling']);
export function discoveredWords(p: Progress, questions: AppQuestion[], extras: Record<string, Discovery> = {}): Discovery[] {
  const words = {
    ...extras
  };
  for (const q of questions) {
    const s = p.stats[q.key];
    if (!s?.correct || !WORD_TYPES.has(q.type)) continue;
    const id = normalizeAnswer(q.answer),
      old = words[id];
    words[id] = {
      word: q.answer,
      at: old?.at ?? s.lastAt,
      explain: old?.explain || q.explain,
      ...(old?.masteredAt !== undefined ? {
        masteredAt: old.masteredAt
      } : s.mastered ? {
        masteredAt: s.lastAt
      } : {})
    };
  }
  return Object.values(words).sort((a, b) => b.at - a.at);
}
export function seedDiscoveries(save: SaveData, questions: AppQuestion[]): SaveData {
  return {
    ...save,
    discoveries: Object.fromEntries(discoveredWords(save.progress, questions, save.discoveries).map(w => [normalizeAnswer(w.word), w]))
  };
}

// 낱말 도감 숫자: 지금 묶음의 낱말(정답 기준 하나씩) 가운데 발견·외운 낱말이 몇 개인지. 묶음에서 빠진 예전 발견은 세지 않는다.
export function wordProgress(p: Progress, questions: AppQuestion[], extras: Record<string, Discovery> = {}): {
  total: number;
  discovered: number;
  mastered: number;
} {
  const total = new Set<string>(), discovered = new Set<string>(), mastered = new Set<string>();
  for (const q of questions) {
    if (!WORD_TYPES.has(q.type)) continue;
    const id = normalizeAnswer(q.answer), s = p.stats[q.key], old = extras[id];
    total.add(id);
    if (s?.correct || old) discovered.add(id);
    if (s?.mastered || old?.masteredAt !== undefined) mastered.add(id);
  }
  return { total: total.size, discovered: discovered.size, mastered: mastered.size };
}

// 소수 첫째 자리까지 내림. 하나라도 있으면 0%로 보이지 않게 0.1%에서 멈추고, 다 채우기 전에는 100%라 하지 않는다.
export function formatPercent(n: number, total: number): string {
  if (total <= 0 || n <= 0) return '0%';
  if (n >= total) return '100%';
  const v = Math.max(0.1, Math.floor((n / total) * 1000) / 10);
  return `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
}
