import { pickStageRound, stageOf, stagesPlayable, stageSummary, STAGE_TYPES } from '../stages';
import { emptyProgress } from '../progress';
import { normalizeAnswer } from '../grading';
import { basicQuestions } from '../picker';
import type { AppQuestion, QuestionType } from '../types';

const mk = (type: QuestionType, n: number, easy: boolean, answer = `${type}${easy ? '쉬' : '어'}${n}`): AppQuestion => ({
  key: `${type}:${easy ? 'e' : 'h'}${n}`, type, kind: type === 'spacing' ? 'spacing' : 'typed', prompt: 'p', answer, explain: '', source: 'original', easy,
  ...(type === 'spacing' ? { answers: ['가 나'], syllables: ['가', '나'] } : {})
});
const pack = (skip: (t: QuestionType, easy: boolean) => boolean = () => false) =>
  STAGE_TYPES.flatMap(t => [true, false].flatMap(easy => skip(t, easy) ? [] : [1, 2, 3, 4, 5].map(n => mk(t, n, easy))));
const rng = () => 0.42;

const T = true, F = false;
const LAP2 = STAGE_TYPES.flatMap(t => [t, t]);

test('stageOf: 1~5단계 1문제, 6~10단계 2문제, 11~15단계 1문제', () => {
  expect(Array.from({ length: 20 }, (_, i) => stageOf(i, 20))).toEqual(
    [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 12, 13, 14, 15]);
});
test('stageOf: 예전 10문제 판은 5단계 × 2문제', () => {
  expect(Array.from({ length: 10 }, (_, i) => stageOf(i, 10))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});
test('pickStageRound: 유형 순서를 세 바퀴 돌아 20문제', () => {
  expect(pickStageRound(pack(), emptyProgress(), { rng }).map(q => q.type)).toEqual([...STAGE_TYPES, ...LAP2, ...STAGE_TYPES]);
});
test('pickStageRound: 쉬움 → 쉬움+어려움 → 어려움', () => {
  const qs = pickStageRound(pack(), emptyProgress(), { rng });
  expect(qs.map(q => q.easy)).toEqual([T, T, T, T, T, T, F, T, F, T, F, T, F, T, F, F, F, F, F, F]);
});
test('pickStageRound: 어려운 문제가 없는 유형은 쉬운 문제로 채운다', () => {
  const qs = pickStageRound(pack((t, easy) => t === 'proverb' && !easy), emptyProgress(), { rng });
  expect(qs).toHaveLength(20);
  expect(qs.filter(q => q.type === 'proverb').map(q => q.easy)).toEqual([T, T, T, T]);
});
test('pickStageRound: 긴 띄어쓰기 글은 11단계부터만 낸다', () => {
  const long = [1, 2, 3, 4, 5].map(n => ({ ...mk('spacing', 20 + n, false), syllables: Array(80).fill('가') }));
  const qs = [...pack((t, easy) => t === 'spacing' && !easy), ...long];
  for (const seed of [0, 0.2, 0.5, 0.99]) {
    const spacing = pickStageRound(qs, emptyProgress(), { rng: () => seed }).filter(q => q.type === 'spacing');
    expect(spacing.map(q => basicQuestions([q]).length === 1)).toEqual([T, T, T, F]);
  }
});
test('pickStageRound: 같은 정답 낱말은 한 번만', () => {
  const qs = [...pack(), ...[1, 2, 3].map(n => mk('meaning', 10 + n, true, 'chosung쉬1'))];
  for (let i = 0; i < 20; i++) {
    const out = pickStageRound(qs, emptyProgress(), { rng: () => (i * 0.37) % 1 });
    expect(new Set(out.map(q => normalizeAnswer(q.answer))).size).toBe(20);
  }
});
test('pickStageRound: 한 유형이라도 못 채우면 빈 배열', () => {
  const qs = pack().filter(q => q.type !== 'spacing').concat(mk('spacing', 1, true));
  expect(pickStageRound(qs, emptyProgress(), { rng })).toEqual([]);
});
test('pickStageRound: 안 본 문제를 먼저 낸다', () => {
  const p = emptyProgress();
  for (const n of [1, 2, 3, 4]) p.stats[`chosung:e${n}`] = { seen: 1, lastAt: 1 } as any;
  expect(pickStageRound(pack(), p, { rng })[0].key).toBe('chosung:e5');
});
test('stageSummary', () => {
  const of = (list: boolean[]) => list.map(correct => ({ correct }));
  expect(stageSummary(of([T, T, T, F, T, F, F]), 20)).toEqual({ reached: 6, total: 15, cleared: false, marks: [[T], [T], [T], [F], [T], [F, F]] });
  expect(stageSummary(of(Array.from({ length: 20 }, (_, i) => i > 1)), 20)).toMatchObject({ reached: 15, total: 15, cleared: true });
  // 예전 5단계 판
  expect(stageSummary(of([T, T, F, T, T, T, F, T, T, T]), 10)).toMatchObject({ reached: 5, total: 5, cleared: true });
  expect(stageSummary([], 20)).toEqual({ reached: 1, total: 15, cleared: false, marks: [] });
});

const each = (count: number, types = STAGE_TYPES) => types.flatMap(t => Array.from({ length: count }, (_, n) => mk(t, n, n % 2 === 0)));
test('stagesPlayable: 유형마다 서로 다른 정답이 20개 이상이면 문제 순서와 상관없이 시작할 수 있다', () => {
  expect(stagesPlayable(each(20))).toBe(true);
  expect(stagesPlayable(each(19))).toBe(false);
  for (const seed of [0, 0.2, 0.5, 0.99]) expect(pickStageRound(each(20), emptyProgress(), { rng: () => seed })).toHaveLength(20);
});
test('stagesPlayable: 짧은 띄어쓰기 문제가 모자라면 false', () => {
  const qs = each(20).map(q => q.type === 'spacing' ? { ...q, syllables: Array(80).fill('가') } : q);
  expect(stagesPlayable(qs)).toBe(false);
});
