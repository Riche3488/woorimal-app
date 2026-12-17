import { CREDIT_LINES, TYPE_LABELS } from '../labels';

test('CREDIT_LINES: 사전 출처와 AI 그림 표시를 밝힌다', () => {
  expect(CREDIT_LINES).toEqual(['뜻풀이: 국립국어원 표준국어대사전(CC BY-SA 2.0 KR)', '그림·영상: AI 생성(Higgsfield)']);
});

test('유형 이름에 방송 이름을 쓰지 않는다', () => {
  expect(Object.values(TYPE_LABELS).join()).not.toMatch(/방송|KBS|우리말 겨루기/);
});

test('내장 묶음의 문제·카드·퍼즐에 방송사·프로그램 이름이 없다', () => {
  const pack = require('../../../assets/pack.json');
  const shown = [...pack.questions.map(({ key, ...q }: { key: string }) => q), pack.cards, pack.crosswords];
  expect(shown.filter(x => /KBS|우리말\s*겨루기/i.test(JSON.stringify(x)))).toEqual([]);
});
