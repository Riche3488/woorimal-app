// 개인정보처리방침("이 기기 안에만 저장, 앱을 지우면 함께 사라짐")·최소 권한·알림 아이콘 설정이 어긋나지 않게 한다.
import appJson from '../../../app.json';

test('Android 자동 백업을 꺼서 기록이 Google 계정으로 올라가지 않는다', () => {
  expect((appJson.expo.android as { allowBackup?: boolean }).allowBackup).toBe(false);
});

test('앱이 쓰지 않는 외부 저장소 권한을 매니페스트에서 막는다', () => {
  const blocked = appJson.expo.android.blockedPermissions;
  expect(blocked).toContain('android.permission.READ_EXTERNAL_STORAGE');
  expect(blocked).toContain('android.permission.WRITE_EXTERNAL_STORAGE');
});

test('Android 알림 상태 표시줄용 단색 아이콘과 색상을 지정한다', () => {
  const plugin = appJson.expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-notifications');
  expect(Array.isArray(plugin) ? plugin[1] : undefined).toMatchObject({
    icon: './assets/images/android-icon-monochrome.png',
    color: '#B5562B',
  });
});
