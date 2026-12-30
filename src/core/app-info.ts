// 앱 정보: 개인정보처리방침 주소, 의견 보내기 메일, 테스트 모드를 열 수 있는 빌드인지.
// 웹 저장소 public/app/privacy.html. 앱은 개인정보를 모으지 않는다는 안내(Play Console에도 이 주소를 적는다).
export const PRIVACY_URL = 'https://woorimal-contest.co.kr/app/privacy.html';

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=kr.co.woorimalcontest.app';

// 설정의 'Play 스토어에 리뷰 남기기'. 앱 안 리뷰 창은 버튼으로 띄우지 않는 것이 Google 지침이라 스토어 화면을 연다.
export const STORE_REVIEW_URL = `${PLAY_STORE_URL}&showAllReviews=true`;

// 테스트 모드(정답 보기)는 개발 실행과 preview 빌드(eas.json의 EXPO_PUBLIC_TEST_MODE=1)에서만 연다. Play 빌드에서는 열리지 않는다.
export function testModeAllowed(isDev: boolean, flag: string | undefined): boolean {
  return isDev || flag === '1';
}

// 설정의 '의견 보내기'. 앱은 서버에 쓰지 않으므로(1차) 메일 앱을 열고 버전 정보를 미리 채운다.
// 앱 전용 공개 주소(Play 연락처·개인정보처리방침 문의처와 같다).
export const FEEDBACK_EMAIL = 'woorimal3488@gmail.com';

export function feedbackMailto(info: { appVersion: string; packVersion: string; os: string }): string {
  const subject = `[우리말 곳간 ${info.appVersion}] 의견`;
  const body = [
    '불편했던 점이나 바라는 점을 적어 주세요.',
    '(화면이 이상했다면 어느 화면에서 무엇을 하다가였는지 알려 주시면 도움이 돼요)',
    '',
    '',
    '',
    '---',
    `앱 ${info.appVersion} · 묶음 ${info.packVersion} · ${info.os}`
  ].join('\n');
  // URLSearchParams는 공백을 +로 적는데, 메일 앱 일부는 +를 그대로 보인다. encodeURIComponent로 %20을 쓴다.
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// 설정의 '제보 기록 삭제 요청'. Play 데이터 보안 양식의 삭제 요청 수단과 맞추고 운영자가 문서를 특정할 익명 번호를 채운다.
export function reportDeleteMailto(info: { appVersion: string; reportUid: string }): string {
  const subject = `[우리말 곳간 ${info.appVersion}] 제보 기록 삭제 요청`;
  const body = [
    '서버에 저장된 문제 제보와 도배 방지용 익명 번호 삭제를 요청합니다.',
    '',
    '---',
    `앱 ${info.appVersion} · 제보 익명 번호 ${info.reportUid}`,
  ].join('\n');
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
