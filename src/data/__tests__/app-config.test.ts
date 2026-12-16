// 개인정보처리방침("이 기기 안에만 저장, 앱을 지우면 함께 사라짐")과 빌드 설정이 어긋나지 않게 한다.
import appJson from '../../../app.json';

test('Android 자동 백업을 꺼서 기록이 Google 계정으로 올라가지 않는다', () => {
  expect((appJson.expo.android as { allowBackup?: boolean }).allowBackup).toBe(false);
});
