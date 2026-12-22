import { buildReport, nextReportLimit, personalInfoWarning, REPORT_REASONS, REPORT_TARGET_MAX, reportTarget } from '../report';
import type { AppQuestion } from '../types';

const q: AppQuestion = { key: 'chosung:1098-1-1', type: 'chosung', kind: 'typed', prompt: 'ㄴㅂㄱ — 실내의 온도를 높여 따뜻하게 하는 장치.', answer: '난방기', explain: '', source: 'adapted', easy: true };

test('reportTarget: 관리자 화면이 문제별로 묶는 꼴로 문제 키·정답·묶음·앱·문제 글을 적는다', () => {
  const target = reportTarget(q, 'abc123', '1.0.0');
  expect(target).toBe('[앱] chosung:1098-1-1 · 정답 난방기 · 묶음 abc123 · 앱 1.0.0 · ㄴㅂㄱ — 실내의 온도를 높여 따뜻하게 하는 장치.');
  expect(target).toMatch(/^\[앱\]\s*([a-z]+:[^\s·]+)/); // 웹 report.mjs의 APP_TARGET
});

test('reportTarget: 문제 번호의 kbs 표기는 뺀다', () => {
  const target = reportTarget({ ...q, key: 'meaning:kbs-1073-3-1' }, 'v', '1.0.0');
  expect(target).toContain('[앱] meaning:1073-3-1 · ');
  expect(target).not.toMatch(/kbs/i);
});

test('reportTarget: 웹 상한(200자)을 넘지 않고, 줄바꿈은 한 칸 띄움으로', () => {
  const target = reportTarget({ ...q, prompt: '첫 줄\n둘째 줄' + '가'.repeat(500) }, 'v', '1.0.0');
  expect(target.length).toBeLessThanOrEqual(REPORT_TARGET_MAX);
  expect(target).toContain('첫 줄 둘째 줄');
});

test('buildReport: 이유만 골라도 서버 규칙(5~1000자)에 맞는 글이 된다', () => {
  for (const r of REPORT_REASONS.filter(x => x.key !== 'other')) {
    const built = buildReport(r.key, '  ');
    expect(built).toEqual({ ok: true, kind: r.kind, message: r.label });
    expect(r.label.length).toBeGreaterThanOrEqual(5);
  }
});

test('buildReport: 적은 글을 이유 뒤에 붙이고, 제어 문자를 지우고, 1000자로 자른다', () => {
  expect(buildReport('question', ' 밑줄이\u0000 안 보여요 ')).toEqual({ ok: true, kind: 'data', message: '문제나 보기가 이상해요: 밑줄이 안 보여요' });
  const long = buildReport('answer', '가'.repeat(2000));
  expect(long.ok && long.message.length).toBe(1000);
});

test('buildReport: 이유를 고르지 않았거나 기타에 글이 없으면 보내지 않는다', () => {
  expect(buildReport(null, '내용').ok).toBe(false);
  expect(buildReport('other', '음').ok).toBe(false);
  expect(buildReport('other', '글자가 너무 작아요').ok).toBe(true);
});

test('personalInfoWarning: 이메일·전화번호·주민등록번호로 보이는 글을 알아챈다', () => {
  expect(personalInfoWarning('a.b@example.com으로 답 주세요')).toBe('이메일 주소');
  expect(personalInfoWarning('010-1234-5678')).toBe('전화번호');
  expect(personalInfoWarning('900101-1234567')).toBe('주민등록번호');
  expect(personalInfoWarning('정답이 틀렸어요')).toBeNull();
});

test('nextReportLimit: 처음, 30초 간격, 하루 10건, 날이 바뀐 경우(웹과 같은 규칙)', () => {
  const now = Date.UTC(2026, 9, 19, 3);
  const day = Math.floor(now / 86400000);
  expect(nextReportLimit(null, now)).toEqual({ ok: true, count: 1, day });
  expect(nextReportLimit({ lastAtMs: now - 10_000, day, count: 1 }, now)).toEqual({ ok: false, reason: 'interval', waitSeconds: 20 });
  expect(nextReportLimit({ lastAtMs: now - 60_000, day, count: 2 }, now)).toEqual({ ok: true, count: 3, day });
  expect(nextReportLimit({ lastAtMs: now - 60_000, day, count: 10 }, now)).toEqual({ ok: false, reason: 'daily' });
  expect(nextReportLimit({ lastAtMs: now - 86_400_000, day: day - 1, count: 10 }, now)).toEqual({ ok: true, count: 1, day });
});
