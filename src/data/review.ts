// Google Play 앱 안 리뷰 창(expo-store-review). 떴는지, 리뷰를 남겼는지는 알 수 없다(Play가 알려 주지 않는다).
import { Platform } from 'react-native';
export async function requestStoreReview(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    // 이 모듈이 없는 예전 개발 빌드에서도 앱이 열리도록 쓸 때 불러온다.
    const StoreReview: typeof import('expo-store-review') = require('expo-store-review');
    if (await StoreReview.isAvailableAsync()) await StoreReview.requestReview();
  } catch {
    // 리뷰 창을 못 띄워도 결과 화면은 그대로 쓴다.
  }
}
