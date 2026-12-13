import { pickStageRound, stageOf, stagesPlayable, stageSummary, STAGE_TYPES } from '../stages';
import { emptyProgress } from '../progress';
import { normalizeAnswer } from '../grading';
import type { AppQuestion, QuestionType } from '../types';

const mk = (type: QuestionType, n: number, easy: boolean, answer = `${type}${easy ? '쉬' : '어'}${n}`): AppQuestion => ({
  key: `${type}:${easy ? 'e' : 'h'}${n}`, type, kind: type === 'spacing' ? 'spacing' : 'typed', prompt: 'p', answer, explain: '', source: 'original', easy,
  ...(type === 'spacing' ? { answers: ['가 나'], syllables: ['가', '나'] } : {})
});
const pack = (skip: (t: QuestionType, easy: boolean) => boolean = () => false) =>
  STAGE_TYPES.flatMap(t => [true, false].flatMap(easy => skip(t, easy) ? [] : [1, 2, 3].map(n => mk(t, n, easy))));
const rng = () => 0.42;

test('stageOf: 0·1→1, 2·3→2, 8·9→5', () => {
  expect([0, 1, 2, 3, 8, 9].map(stageOf)).toEqual([1, 1, 2, 2, 5, 5]);
});
test('pickStageRound: 유형 순서대로 단계당 2문제', () => {
  expect(pickStageRound(pack(), emptyProgress(), { rng }).map(q => q.type)).toEqual(
    ['chosung', 'chosung', 'meaning', 'meaning', 'spelling', 'spelling', 'proverb', 'proverb', 'spacing', 'spacing']);
});
test('pickStageRound: 1·2단계는 쉬운 문제, 3~5단계는 어려운 문제를 먼저', () => {
  const qs = pickStageRound(pack(), emptyProgress(), { rng });
  expect(qs.slice(0, 4).every(q => q.easy)).toBe(true);
  expect(qs.slice(4).every(q => !q.easy)).toBe(true);
});
test('pickStageRound: 어려운 문제가 없는 유형은 쉬운 문제로 채운다', () => {
  const qs = pickStageRound(pack((t, easy) => t === 'proverb' && !easy), emptyProgress(), { rng });
  expect(qs.slice(6, 8).map(q => [q.type, q.easy])).toEqual([['proverb', true], ['proverb', true]]);
});
test('pickStageRound: 같은 정답 낱말은 한 번만', () => {
  const qs = [...pack(), ...[1, 2, 3].map(n => mk('meaning', 10 + n, true, 'chosung쉬1'))];
  for (let i = 0; i < 20; i++) {
    const out = pickStageRound(qs, emptyProgress(), { rng: () => (i * 0.37) % 1 });
    expect(new Set(out.map(q => normalizeAnswer(q.answer))).size).toBe(10);
  }
});
test('pickStageRound: 한 유형이라도 2문제를 못 채우면 빈 배열', () => {
  const qs = pack().filter(q => q.type !== 'spacing').concat(mk('spacing', 1, true));
  expect(pickStageRound(qs, emptyProgress(), { rng })).toEqual([]);
});
test('pickStageRound: 안 본 문제를 먼저 낸다', () => {
  const p = emptyProgress();
  for (const n of [1, 2]) p.stats[`chosung:e${n}`] = { ...(p.stats[`chosung:e${n}`] ?? {}), seen: 1, lastAt: 1 } as any;
  const qs = pickStageRound(pack(), p, { rng });
  expect(qs[0].key === 'chosung:e3' || qs[1].key === 'chosung:e3').toBe(true);
});
test('stageSummary', () => {
  const T = true, F = false;
  expect(stageSummary([T, T, T, F, F, F].map(correct => ({ correct })), 10)).toEqual({ reached: 3, cleared: false, marks: [[T, T], [T, F], [F, F]] });
  const done = stageSummary([T, T, F, T, T, T, F, T, T, T].map(correct => ({ correct })), 10);
  expect(done).toMatchObject({ reached: 5, cleared: true });
  expect(stageSummary([], 10)).toEqual({ reached: 1, cleared: false, marks: [] });
});

test('stagesPlayable: 유형마다 서로 다른 정답이 10개 이상이면 문제 순서와 상관없이 시작할 수 있다', () => {
  const ten = STAGE_TYPES.flatMap(t => Array.from({ length: 10 }, (_, n) => mk(t, n, n % 2 === 0)));
  expect(stagesPlayable(ten)).toBe(true);
  // 어떤 순서로 섞여도 실제 고르기가 성공한다.
  for (const seed of [0, 0.2, 0.5, 0.99]) expect(pickStageRound(ten, emptyProgress(), { rng: () => seed })).toHaveLength(10);
});
test('stagesPlayable: 앞 단계와 정답이 겹쳐 순서에 따라 모자랄 수 있으면 false', () => {
  // 띄어쓰기 정답 두 개가 모두 맞춤법 정답과 같다: 맞춤법 단계가 먼저 가져가면 띄어쓰기를 못 채운다.
  const qs = [...STAGE_TYPES.filter(t => t !== 'spacing').flatMap(t => Array.from({ length: 10 }, (_, n) => mk(t, n, true))),
    mk('spacing', 1, true, 'spelling쉬0'), mk('spacing', 2, true, 'spelling쉬1')];
  expect(stagesPlayable(qs)).toBe(false);
});
