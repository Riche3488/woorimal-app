import test from 'node:test';
import assert from 'node:assert/strict';
import { carryOver, detectTags, makeLexicon, missingItems, buildBatches, applyReviewed, stripParticle } from './spacing-worklist.mjs';

const tagsOf = (s, lex) => Object.fromEntries(detectTags(s, lex).tags.map(t => [t.tag, t.words]));

test('조사를 떼어 낱말 줄기를 본다', () => {
  assert.equal(stripParticle('도서관에서'), '도서관');
  assert.equal(stripParticle('늦잠만'), '늦잠');
});

test('의존 명사·단위·시간 경과 만·접미사를 후보로 짚는다', () => {
  const t = tagsOf('사과를 껍질째 먹은 지 사흘 만에 고를 수 있는 것을 두 그릇 샀다.');
  assert.deepEqual(t['dependent-noun'], ['먹은 지', '고를 수', '있는 것을']);
  assert.deepEqual(t['time-man'], ['사흘 만에']);
  assert.deepEqual(t.unit, ['두 그릇']);
  assert.deepEqual(t.suffix, ['껍질째']);
});

test('보조 용언·어미·연결 말·호칭을 짚는다', () => {
  const t = tagsOf('친구도 만날 겸 먹어 보고 싶었는데 김종현 군이 고쳐 주었다.');
  assert.ok(t.connector.includes('만날 겸') || t['dependent-noun'].includes('만날 겸'));
  assert.ok(t.auxiliary.includes('먹어 보고'));
  assert.ok(t.auxiliary.includes('고쳐 주었다.'));
  assert.deepEqual(t.ending, ['싶었는데']);
  assert.deepEqual(t.title, ['김종현 군이']);
});

test('사전 낱말과 띄어 쓴 한 단어, 긴 어절을 알린다', () => {
  const lex = makeLexicon(['새출발', '두말하다', '곧이듣다']);
  const r = detectTags('새출발한 뒤로 두말 하지 않고 그럴듯하게에두르고 갔다.', lex);
  assert.deepEqual(r.tags.find(t => t.tag === 'dictionary').words, ['새출발']);
  assert.ok(r.flags.some(f => f.startsWith('split-word') && f.includes('두말하다')));
  assert.ok(r.flags.some(f => f.startsWith('long-token')));
});

test('붙여 쓰기도 허용되는 자리는 정답 검토 표시를 단다', () => {
  assert.ok(detectTags('그 책을 읽어 보았다.').flags.some(f => f.startsWith('allowed-variant')));
  assert.ok(!detectTags('비바람이 분다.').flags.some(f => f.startsWith('allowed-variant')));
});

test('해설 없는 문항만 모으고, 초안 먼저·adapted 다음·blog 끝으로 묶는다', () => {
  const missing = missingItems({
    adapted: [{ id: 'adapted-002', answers: ['책을 읽을 수 있다.'], explain: '' }, { id: 'adapted-001', answers: ['다 했다.'], explain: '이미 있음' }],
    blog: [{ id: '569', answers: ['두 번 갔다.'], explain: '' }, { id: '570', answers: ['그는 웃었다.'], explain: ' ' }]
  });
  assert.deepEqual(missing.map(m => m.id), ['adapted-002', '569', '570']);
  const drafts = new Map([['spacing:570', { explain: '초안', reviewed: false }]]);
  const batches = buildBatches(missing, { drafts, size: 2 });
  assert.deepEqual(batches.map(b => b.map(r => r.id)), [['570', 'adapted-002'], ['569']]);
  assert.equal(batches[0][0].explain, '초안');
  assert.equal(batches[0][1].primary, 'dependent-noun');
});

test('검수한 해설만 넣고, 다른 해설·정답 변경은 덮지 않는다', () => {
  const sources = {
    adapted: [{ id: 'a1', answers: ['가 나'], explain: '' }, { id: 'a2', answers: ['다 라'], explain: '기존' }, { id: 'a3', answers: ['마 바'], explain: '' }],
    blog: [{ id: '1', answers: ['사 아'], explain: '' }]
  };
  const row = (file, id, answers, explain, reviewed) => ({ key: `spacing:${id}`, file, id, answers, explain, reviewed });
  const report = applyReviewed([
    row('adapted', 'a1', ['가 나'], '해설 하나', true),
    row('adapted', 'a2', ['다 라'], '새 해설', true),
    row('adapted', 'a3', ['마바'], '해설', true),
    row('blog', '1', ['사 아'], '검수 전', false),
    row('blog', '9', ['없음'], '해설', true)
  ], sources);
  assert.deepEqual(report.applied, ['spacing:a1']);
  assert.equal(sources.adapted[0].explain, '해설 하나');
  assert.equal(sources.adapted[1].explain, '기존');
  assert.equal(report.conflicts.length, 2);
  assert.deepEqual(report.skipped, ['spacing:1']);
  assert.deepEqual(report.missing, ['spacing:9']);
  assert.equal(sources.blog[0].explain, '');
});

test('더할 정답(허용 표기)은 글자가 같을 때만 원본 정답 뒤에 붙인다', () => {
  const sources = { adapted: [{ id: 'a1', answers: ['읽어 보았다.'], explain: '' }, { id: 'a2', answers: ['먹어 보다.'], explain: '' }], blog: [] };
  const report = applyReviewed([
    { key: 'spacing:a1', file: 'adapted', id: 'a1', answers: ['읽어 보았다.'], explain: '보조 용언', addAnswers: ['읽어보았다.'], reviewed: true },
    { key: 'spacing:a2', file: 'adapted', id: 'a2', answers: ['먹어 보다.'], explain: '보조 용언', addAnswers: ['먹고 보다.'], reviewed: true }
  ], sources);
  assert.deepEqual(report.applied, ['spacing:a1']);
  assert.deepEqual(sources.adapted[0].answers, ['읽어 보았다.', '읽어보았다.']);
  assert.match(report.conflicts.join(' '), /a2/);
  assert.equal(sources.adapted[1].explain, '');
});

test('다시 만들 때 메모·더할 정답·검수 표시만 있는 문항도 옮긴다', () => {
  const kept = carryOver([
    { key: 'a', explain: '', note: '사전 확인' },
    { key: 'b', explain: '', addAnswers: ['x'] },
    { key: 'c', explain: '', reviewed: true },
    { key: 'd', explain: '해설' },
    { key: 'e', explain: ' ', note: '', addAnswers: [] }
  ]);
  assert.deepEqual([...kept.keys()], ['a', 'b', 'c', 'd']);
  const [row] = buildBatches([{ file: 'blog', id: '1', answers: ['가 나'] }], { drafts: new Map([['spacing:1', { note: '사전 확인', addAnswers: ['가나'] }]]) })[0];
  assert.equal(row.note, '사전 확인');
  assert.deepEqual(row.addAnswers, ['가나']);
});

test('만에는 수가 아니고, 만 뒤에 수가 오면 수로 본다. 의존 명사 자리는 한 음절 연속이 아니다', () => {
  const a = tagsOf('두 달 만에 만났다.');
  assert.equal(a.number, undefined);
  assert.deepEqual(a['time-man'], ['달 만에']);
  const b = tagsOf('오늘은 만 이천삼백 보를 걸었다.');
  assert.equal(b['time-man'], undefined);
  assert.deepEqual(b.number, ['만 이천삼백']);
  assert.equal(tagsOf('방을 쓸 수 있다.')['single-seq'], undefined);
  assert.ok(tagsOf('좀 더 큰 옷')['single-seq'].includes('좀 더'));
});

test('다시 만들어도 배정된 묶음은 그대로, 새 문항은 마지막 묶음 뒤에 채운다', () => {
  const m = id => ({ file: 'blog', id, answers: ['가 나'] });
  const assign = new Map([['spacing:3', 1], ['spacing:1', 2]]);
  const batches = buildBatches([m('1'), m('2'), m('3'), m('4')], { assign, size: 2 });
  assert.deepEqual(batches.map(b => b.map(r => r.id)), [['3'], ['1', '2'], ['4']]);
});
