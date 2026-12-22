import { basicQuestions } from '../picker';
import { spacingGaps } from '../grading';
import type { AppPack, AppQuestion } from '../types';

const spacing = (key: string, answer: string): AppQuestion => ({ key, type: 'spacing', kind: 'spacing', prompt: '띄어야 할 곳을 눌러 주세요', answer, answers: [answer], syllables: spacingGaps(answer).syllables, explain: '', source: 'blog', easy: true } as AppQuestion);

describe('basicQuestions: 기본 문제의 띄어쓰기는 짧은 한 문장만', () => {
  const one = spacing('spacing:1', '친구와 밥을 먹었다.');
  const noDot = spacing('spacing:2', '아침 하늘에서 들리는 새소리');
  const two = spacing('spacing:3', '비가 왔다. 우산을 폈다.');
  const asks = spacing('spacing:4', '임은 언제 오시려나? 이제나저제나 기다린다.');
  const long = spacing('spacing:5', '가나다라마바사 '.repeat(10).trim() + '.');
  const other = { ...one, key: 'meaning:1', type: 'meaning', kind: 'typed', prompt: '첫째 뜻. 둘째 뜻.' } as AppQuestion;

  it('한 문장은 남기고 여러 문장과 아주 긴 문장은 뺀다', () => {
    expect(basicQuestions([one, noDot, two, asks, long]).map(q => q.key)).toEqual(['spacing:1', 'spacing:2']);
  });
  it('다른 유형은 건드리지 않는다', () => expect(basicQuestions([other])).toEqual([other]));
  it('내장 묶음에서 연습할 띄어쓰기가 넉넉히 남고, 겨루기용 긴 글도 묶음에는 있다', () => {
    const all = (require('../../../assets/pack.json') as AppPack).questions.filter(q => q.type === 'spacing');
    const basic = basicQuestions(all);
    expect(basic.length).toBeGreaterThan(300);
    expect(basic.length).toBeLessThan(all.length);
  });
});
