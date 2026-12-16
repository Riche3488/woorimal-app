// 화면 이동 공통. 홈은 스택 맨 아래에 이미 있으므로 replace('/')로 새로 쌓지 않고 그 홈으로 돌아간다.
// (replace는 홈을 판마다 하나씩 더 쌓아, 멈춘 홈 영상 플레이어가 늘면서 영상·그림이 멈추거나 안 보였다.)
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef } from 'react';

export const goHome = () => router.dismissTo('/');

// 화면 열기: 빠르게 두 번 누르면 같은 화면이 두 개 쌓이고 한 판을 둘이 진행하므로,
// 한 번 연 뒤에는 이 화면이 다시 보일 때까지 더 열지 않는다.
export function useOpenScreen() {
  const opening = useRef(false);
  useFocusEffect(useCallback(() => { opening.current = false; }, []));
  return useCallback((href: Href) => {
    if (opening.current) return;
    opening.current = true;
    router.push(href);
  }, []);
}
