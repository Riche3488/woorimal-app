import { discoveredWords, wordProgress, formatPercent } from '../collection';
import { emptyProgress, type Progress, type QuestionStat } from '../progress';
import type { AppQuestion, QuestionType } from '../types';
const q = (key: string, type: QuestionType, answer: string, explain = ''): AppQuestion => ({
  key,
  type,
  kind: 'typed',
  prompt: 'p',
  answer,
  explain,
  source: 'original',
  easy: true
});
const stat = (o: Partial<QuestionStat>): QuestionStat => ({
  seen: 1,
  correct: 1,
  lastAt: 1,
  needsReview: false,
  box: 0,
  dueDay: null,
  wrong: 0,
  ...o
});
test('always_correct_user_has_discoveries_without_wrong_notebook', () => {
  const p = {
    ...emptyProgress(),
    stats: {
      a: stat({
        correct: 1,
        mastered: false
      })
    }
  };
  expect(discoveredWords(p, [q('a', 'meaning', '가늘다')]).map(w => w.word)).toEqual(['가늘다']);
});

test('wordProgress: 묶음의 낱말 수 가운데 발견·외운 낱말 수를 센다(묶음에 없는 예전 발견은 빼고, 같은 낱말은 하나로)', () => {
  const qs = [q('meaning:1', 'meaning', '가늘다'), q('chosung:1', 'chosung', '가늘다'), q('meaning:2', 'meaning', '난방기'), q('spelling:3', 'spelling', '설거지'), q('meaning:4', 'meaning', '모르는말'), q('spacing:1', 'spacing', '할 수 있다')];
  const p: Progress = { ...emptyProgress(), stats: { 'chosung:1': stat({ mastered: true }), 'meaning:2': stat({ correct: 0 }) } };
  const extras = { 설거지: { word: '설거지', at: 1 }, 사라진말: { word: '사라진말', at: 1, masteredAt: 1 } };
  expect(wordProgress(p, qs, extras)).toEqual({ total: 4, discovered: 2, mastered: 1 });
  expect(wordProgress(emptyProgress(), [], {})).toEqual({ total: 0, discovered: 0, mastered: 0 });
});

test('formatPercent: 소수 첫째 자리까지, 0이 아니면 0.1% 아래로 내리지 않는다', () => {
  expect(formatPercent(0, 0)).toBe('0%');
  expect(formatPercent(0, 3000)).toBe('0%');
  expect(formatPercent(1, 3000)).toBe('0.1%');
  expect(formatPercent(114, 3000)).toBe('3.8%');
  expect(formatPercent(1500, 3000)).toBe('50%');
  expect(formatPercent(2999, 3000)).toBe('99.9%');
  expect(formatPercent(3000, 3000)).toBe('100%');
});
