import test from 'node:test';
import assert from 'node:assert/strict';
import { phraseForms, checkQuestion, needsCheck, questionHash, CHECK_VERSION, isReferral, similarity, renderReport, makeApiDict } from './stdict-verify.mjs';

const DICT = {
  '가늘다': [{ word: '가늘다', pos: '형용사', senses: ['물체의 지름이 보통의 경우에 미치지 아니하고 잘다.'] }],
  '설겆이': [{ word: '설겆-이', pos: '명사', senses: ['→ 설거지.'] }],
  '설거지': [{ word: '설거지', pos: '명사', senses: ['먹고 난 뒤의 그릇을 씻어 정리하는 일.'] }],
  '붙이다': [{ word: '붙이다', pos: '동사', senses: ['맞닿아 떨어지지 아니하게 하다.'] }],
  '부치다': [{ word: '부치다', pos: '동사', senses: ['편지나 물건 따위를 일정한 수단이나 방법을 써서 상대에게로 보내다.'] }],
  '가는 말이 고와야 오는 말이 곱다': [{ word: '가는 말이 고와야 오는 말이 곱다', pos: '구', senses: ['자기가 남에게 말이나 행동을 좋게 하여야 남도 자기에게 좋게 한다는 말.'] }],
  '두말하다': [{ word: '두말-하다', pos: '동사', senses: ['말을 이랬다저랬다 하다.'] }],
  '문전박대': [{ word: '문전-박대', pos: '명사', senses: ['집으로 들이지 않고 문 앞에서 내쫓을 정도로 야박하게 대함.'] }],
  '그럴듯하다': [{ word: '그럴듯-하다', pos: '형용사', senses: ['제법 그렇다고 여길 만하다.'] }]
};
const dict = { entries: async w => DICT[w] ?? [], senses: async () => [] };
const rules = r => r.findings.map(f => f.rule);

test('비표준어 보내기와 유사도', () => {
  assert.ok(isReferral('→ 설거지.'));
  assert.ok(!isReferral('먹고 난 뒤의 그릇을 씻는 일'));
  assert.ok(similarity('선이나 줄 같은 물체의 굵기가 보통보다 작다', '물체의 지름이 보통의 경우에 미치지 아니하고 잘다') > 0.15);
});

test('뜻·첫소리: 표제어 없음, 비표준어, 뜻 불일치를 짚는다', async () => {
  assert.deepEqual(rules(await checkQuestion({ type: 'chosung', prompt: 'ㄱㄴㄷ — 물체의 지름이 보통에 미치지 아니하고 잘다.', answer: '가늘다' }, dict)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '아무 뜻', answer: '없는말' }, dict)), ['not-headword']);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '그릇 씻는 일', answer: '설겆이' }, dict)), ['nonstandard-answer']);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '하늘에 떠 있는 구름의 모양', answer: '가늘다' }, dict)), ['sense-mismatch']);
});

test('맞춤법: 비표준 오답은 괜찮고, 표준어인 오답 보기는 알린다', async () => {
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '___는 내가 할게', answer: '설거지', choices: ['설겆이', '설거지'] }, dict)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '편지를 ___', answer: '부치다', choices: ['붙이다', '부치다'] }, dict)), ['wrong-choice-is-word']);
});

test('속담은 빈칸을 채운 전체 문장을 찾는다', async () => {
  assert.deepEqual(rules(await checkQuestion({ type: 'proverb', prompt: '가는 말이 ○○○ 오는 말이 곱다', answer: '고와야' }, dict)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'proverb', prompt: '가는 말이 ○○ 오는 말이 곱다', answer: '고와' }, dict)), ['proverb-not-found']);
});

test('띄어쓰기: 한 단어를 띄운 곳과 긴 어절을 짚고, 문장 경계는 넘지 않는다', async () => {
  const r = await checkQuestion({ type: 'spacing', answers: ['한 입으로 두말 하지 말고 문전 박대를 했다. 그럴듯하게에두르고 갔다.'] }, dict);
  assert.deepEqual(r.findings.filter(f => f.rule === 'split-word').map(f => f.word), ['두말 하지', '문전 박대를']);
  assert.deepEqual(r.findings.filter(f => f.rule === 'long-token').map(f => f.word), ['그럴듯하게에두르고']);
  const edge = await checkQuestion({ type: 'spacing', answers: ['문전. 박대를 했다.'] }, dict);
  assert.deepEqual(rules(edge), []);
});

test('이력: 같은 해시·같은 검사 판이면 다시 검사하지 않는다', () => {
  const q = { key: 'meaning:1', type: 'meaning', prompt: '뜻', answer: '말' };
  const ledger = { checks: { 'meaning:1': { hash: questionHash(q), v: CHECK_VERSION } } };
  assert.equal(needsCheck(q, ledger), false);
  assert.equal(needsCheck({ ...q, answer: '말씀' }, ledger), true);
  assert.equal(needsCheck({ ...q, key: 'meaning:2' }, ledger), true);
  assert.equal(needsCheck(q, { checks: { 'meaning:1': { hash: questionHash(q), v: CHECK_VERSION - 1 } } }), true);
});

test('보고서에 지적과 결정을 함께 싣는다', () => {
  const md = renderReport({ checks: { 'meaning:1': { hash: 'x', v: 1, findings: [{ rule: 'not-headword', msg: '‘없는말’ 표제어 없음' }], decision: { status: 'ok', note: '방언으로 출제' } }, 'meaning:2': { hash: 'y', v: 1 } } }, 'abc');
  assert.match(md, /검사한 문항 2개 · 지적 있음 1개/);
  assert.match(md, /meaning:1 \| ‘없는말’ 표제어 없음 \| ok: 방언으로 출제/);
});

test('API 사전: 캐시에 있으면 묻지 않고, 오류 글에 키를 싣지 않는다', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return { ok: true, text: async () => JSON.stringify({ channel: { item: [{ word: '가-늘다', pos: '형용사', target_code: 1, sense: { definition: '잘다.' } }] } }) }; };
  const d = makeApiDict({ key: 'SECRET', fetchImpl });
  assert.deepEqual((await d.entries('가늘다')).map(e => e.senses), [['잘다.']]);
  await d.entries('가늘다');
  assert.equal(calls, 1);
  const bad = makeApiDict({ key: 'SECRET', fetchImpl: async u => { throw new Error('fail ' + u); } });
  await assert.rejects(bad.entries('x'), e => !e.message.includes('SECRET'));
});

test('관용구는 본 낱말의 관련 항목에서 괄호 꼴까지 맞추고, 괄호 속 다른 꼴은 정답에서 뺀다', async () => {
  const d = {
    entries: async w => ({ '꽁무니': [{ word: '꽁무니', pos: '명사', code: 1, senses: ['엉덩이'] }], '내디디다': [{ word: '내-디디다', pos: '동사', senses: ['밖이나 앞쪽으로 발을 옮겨 현재의 위치에서 나가다.'] }] })[w] ?? [],
    relations: async w => (w === '꽁무니' ? [{ word: '꽁무니(를) 빼다', type: '관용구', senses: ['슬그머니 피하여 물러나다.'] }] : []),
    senses: async () => []
  };
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '슬그머니 피하여 물러나다', answer: '꽁무니를 빼다' }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '슬그머니 피하여 물러나다', answer: '꽁무니 빼다' }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '해이해진 마음을 다잡다', answer: '나사를 죄다' }, d)), ['not-headword']);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '앞쪽으로 발을 옮겨 나가다', answer: '내디디다(내딛다)' }, d)), []);
});

test('관용구 표기: 괄호·대괄호 조합을 모두 펼친다', () => {
  const f = phraseForms('쐐기(를) 박다[치다]');
  for(const x of ['쐐기를박다', '쐐기박다', '쐐기를치다', '쐐기치다']) assert.ok(f.includes(x), x);
  assert.ok(phraseForms('모기 보고 칼[환도] 빼기[뽑기]').includes('모기보고칼뽑기'));
  assert.ok(phraseForms('입에 게거품을[거품을] 물다').includes('입에게거품을물다'));
  assert.ok(phraseForms('혀를 내두르다[두르다]').includes('혀를내두르다'));
});

test('맞춤법 활용꼴은 해설의 기본형으로, 쓰임은 띄어쓰기 없는 낱말만, 속담 끝 마침표는 뗀다', async () => {
  const d = { entries: async w => ({ '구시렁거리다': [{ word: '구시렁-거리다', pos: '동사', senses: ['못마땅하여 군소리를 듣기 싫도록 자꾸 하다.'] }], '거북하다': [{ word: '거북-하다', pos: '형용사', senses: ['몸이 찌뿌드드하고 괴로워 움직임이 자연스럽지 못하다.'] }], '가는 말이 고와야 오는 말이 곱다': DICT['가는 말이 고와야 오는 말이 곱다'] })[w] ?? [], senses: async () => [] };
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '바르게 쓴 것은?\n뜻: 못마땅하여 군소리를 자꾸 하다.', answer: '구시렁거렸다', explain: '구시렁거리다: 못마땅하여 군소리를 듣기 싫도록 자꾸 하다.', choices: ['궁시렁거렸다', '구시렁거렸다'] }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'usage', prompt: '‘과식을 했더니 속이 거북하다.’의 ‘거북하다’와 같은 뜻으로 쓰인 것은?' }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'proverb', prompt: '가는 말이 ○○○ 오는 말이 곱다.', answer: '고와야' }, d)), []);
});

test('맞춤법·쓰임의 활용한 꼴은 앞부분이 같은 용언 표제어로 기본형을 확인한다', async () => {
  const d = { entries: async () => [], senses: async () => [], starts: async p => (p === '구시렁거렸' || p === '구시렁거' ? ['구시렁거리다'] : []) };
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '바르게 쓴 것은?', answer: '구시렁거렸다', explain: '바른 표기: 구시렁거렸다', choices: ['궁시렁거렸다', '구시렁거렸다'] }, { ...d, starts: async p => (p === '구시렁거' ? ['구시렁거리다'] : []) })), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '바르게 쓴 것은?', answer: '엉터리꼴', choices: ['엉터리꼴'] }, d)), ['not-headword']);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '뜻', answer: '구시렁거렸다' }, d)), ['not-headword']);
});

test('띄어쓰기 ‘-하다’ 잇기는 하다 활용에만, 조사 붙은 말은 빼고', async () => {
  const d = { entries: async w => ({ '편지하다': [{ word: '편지-하다', pos: '동사', senses: ['편지를 보내다.'] }], '꼬박하다': [{ word: '꼬박-하다', pos: '동사', senses: ['머리를 숙였다 들다.'] }], '일은하다': [{ word: '일은-하다', pos: '동사', senses: ['숨다.'] }], '두말하다': DICT['두말하다'] })[w] ?? [] };
  const r = await checkQuestion({ type: 'spacing', answers: ['편지 한 통을 썼다. 꼬박 하루가 걸렸다. 일은 하지 않았다. 두말 하지 마.'] }, d);
  assert.deepEqual(r.findings.map(f => f.word), ['두말 하지']);
});

test('조사 붙은 맞춤법 정답·보기는 조사를 떼고도 찾는다', async () => {
  const d = { entries: async w => ({ '곁불': [{ word: '곁-불', pos: '명사', senses: ['얻어 쬐는 불.'] }], '겻불': [{ word: '겻-불', pos: '명사', senses: ['겨를 태우는 불.'] }] })[w] ?? [], senses: async () => [] };
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '바르게 쓴 것은?', answer: '곁불을', choices: ['겻불을', '곁불을'] }, d)), ['wrong-choice-is-word']);
});

test('용언 정답의 ‘다’는 조사로 떼지 않는다', async () => {
  const d = { entries: async w => ({ '건드리다': [{ word: '건드리다', pos: '동사', senses: ['조금 움직일 만큼 손으로 만지거나 무엇으로 대다.'] }], '건들': [{ word: '건들', pos: '부사', senses: ['바람이 부는 모양.'] }] })[w] ?? [], senses: async () => [] };
  assert.deepEqual(rules(await checkQuestion({ type: 'spelling', prompt: '바르게 쓴 것은?\n뜻: 조금 움직일 만큼 손으로 만지거나 무엇으로 대다.', answer: '건드리다', choices: ['건들이다', '건드리다'] }, d)), []);
});

test('대괄호가 어절 가운데에 있거나 ‘/’로 여럿이어도 펼친다', () => {
  assert.ok(phraseForms('자식 둔 골은 호랑이[범]도 돌아본다').includes('자식둔골은범도돌아본다'));
  assert.ok(phraseForms('자식 둔 골은 호랑이[범]도 돌아본다').includes('자식둔골은호랑이도돌아본다'));
  assert.ok(phraseForms('죽었다 깨어도[깨더라도/깨도]').includes('죽었다깨도'));
  assert.ok(phraseForms('사람과 쪽박[그릇]은 있는 대로 쓴다[쓰인다]').includes('사람과그릇은있는대로쓴다'));
  assert.ok(phraseForms('거북이 등의[잔등이에] 털을 긁는다').includes('거북이등의털을긁는다'));
});

test('속담 빈칸이 둘이면 둘 다 채우고, ‘거북이’ 같은 말은 조사를 떼지 않은 꼴로도 관련 항목을 본다', async () => {
  const rel = { '거북이': [{ word: '거북이 등의[잔등이에] 털을 긁는다', type: '속담' }], '호랑이': [{ word: '호랑이 굴에 가야 호랑이 새끼를 잡는다', type: '속담' }], '죽다': [{ word: '죽었다 깨어도[깨더라도/깨도]', type: '관용구', senses: ['아무리 애를 써도 도저히.'] }] };
  const d = { entries: async () => [], relations: async w => rel[w] ?? [] };
  assert.deepEqual(rules(await checkQuestion({ type: 'proverb', prompt: '○○○ 등의 털을 긁는다', answer: '거북이' }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'proverb', prompt: '○○○ 굴에 가야 ○○○ 새끼를 잡는다', answer: '호랑이' }, d)), []);
  assert.deepEqual(rules(await checkQuestion({ type: 'meaning', prompt: '아무리 애를 써도 도저히', answer: '죽었다 깨도' }, d)), []);
});
