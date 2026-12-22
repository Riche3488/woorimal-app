import { markDifferences } from '../choice-diff';
import type { AppPack } from '../types';

const show = (choices: string[]) => markDifferences(choices)?.map(parts => parts.map(p => p.differs ? `[${p.text}]` : p.text).join('')) ?? null;

test('한 낱말만 다른 문장은 그 낱말만 표시한다', () => {
  expect(show(['어쭙찮은 실력으로 남을 가르치려 들었다.', '어쭙잖은 실력으로 남을 가르치려 들었다.'])).toEqual([
    '[어쭙찮은] 실력으로 남을 가르치려 들었다.', '[어쭙잖은] 실력으로 남을 가르치려 들었다.']);
});

test('띄어쓰기만 다른 문장은 보기마다 띄어쓰기가 갈리는 자리의 말을 표시한다', () => {
  expect(show(['내가 찾던것은 단추 한 개였다.', '내가 찾던 것은 단추 한개였다.', '내가 찾던 것은 단추 한 개였다.'])).toEqual([
    '내가 [찾던것은] 단추 [한 개였다.]', '내가 [찾던 것은] 단추 [한개였다.]', '내가 [찾던 것은] 단추 [한 개였다.]']);
});

test('낱말 보기, 서로 다른 문장, 빈칸 짝 보기는 표시하지 않는다', () => {
  expect(show(['설겆이', '설거지'])).toBeNull();
  expect(show(['맞혔다 / 맞췄다', '맞췄다 / 맞혔다'])).toBeNull();
  expect(show(['비가 많이 왔다.', '눈이 조금 왔다.'])).toBeNull();
  expect(show(['꽃이 피었다.', '바람이 세게 불었다.'])).toBeNull();
});

test('내장 묶음: 표시해도 보기 글은 그대로이고, 띄어쓰기 문장 고르기는 모두 표시된다', () => {
  const pack = require('../../../assets/pack.json') as AppPack;
  for (const q of pack.questions) {
    if (!q.choices) continue;
    const marked = markDifferences(q.choices);
    if (marked) expect(marked.map(parts => parts.map(p => p.text).join(''))).toEqual(q.choices);
    if (q.key.startsWith('usage:spacing-')) expect([q.key, marked !== null]).toEqual([q.key, true]);
  }
});
