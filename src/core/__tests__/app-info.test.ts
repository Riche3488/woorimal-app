import { FEEDBACK_EMAIL, feedbackMailto, PRIVACY_URL, testModeAllowed } from '../app-info';

test('PRIVACY_URL: 웹에 둔 앱 전용 개인정보처리방침', () => {
  expect(PRIVACY_URL).toBe('https://woorimal-contest.co.kr/app/privacy.html');
});

test('testModeAllowed: 개발 실행이나 preview 빌드(EXPO_PUBLIC_TEST_MODE=1)에서만 연다', () => {
  expect(testModeAllowed(true, undefined)).toBe(true);
  expect(testModeAllowed(false, '1')).toBe(true);
  expect(testModeAllowed(false, undefined)).toBe(false);
  expect(testModeAllowed(false, '0')).toBe(false);
  expect(testModeAllowed(false, '')).toBe(false);
});

describe('feedbackMailto: 설정의 의견 보내기', () => {
  const url = feedbackMailto({ appVersion: '1.0.0', packVersion: 'abc123', os: 'Android 34' });
  const query = new URLSearchParams(url.split('?')[1]);

  test('앱 전용 공개 문의 주소로 메일을 연다', () => {
    expect(FEEDBACK_EMAIL).toBe('woorimal3488@gmail.com');
    expect(url.startsWith('mailto:woorimal3488@gmail.com?')).toBe(true);
  });

  test('제목에 앱 버전, 본문에 앱·묶음·기기 정보를 미리 채운다', () => {
    expect(query.get('subject')).toBe('[우리말 곳간 1.0.0] 의견');
    const body = query.get('body')!;
    expect(body).toContain('앱 1.0.0');
    expect(body).toContain('묶음 abc123');
    expect(body).toContain('Android 34');
  });

  test('공백을 +가 아닌 %20으로 적는다(메일 앱이 +를 그대로 보이는 일 방지)', () => {
    expect(url).not.toContain('+');
    expect(url).toContain('%20');
  });
});
