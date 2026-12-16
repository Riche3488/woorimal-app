// 키보드가 떠도 답 입력 카드가 보이게 한다. 화면 줄이기는 KeyboardAvoidingView(behavior="padding")가 하고,
// 여기서는 줄어든 화면에 입력 카드 아래쪽(입력칸·확인 버튼)이 들어오게 스크롤한다.
// Android는 edge-to-edge라 키보드가 떠도 창이 저절로 줄지 않는다.
import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, ScrollView, type LayoutChangeEvent } from 'react-native';

const MARGIN = 12;
// Android ScrollView는 크기가 줄면 입력칸만 보이게 스스로 스크롤한다. 그 뒤에 움직여야 덮어써지지 않는다.
const SETTLE_MS = 80;

export function useRevealAnswer() {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [handlers] = useState(() => {
    let height = 0, top = 0, cardHeight = 0;
    let input: number | null = null; // 카드 안에서 입력칸 아래쪽까지의 거리
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reveal = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const y = top + (input ?? cardHeight) + MARGIN - height;
        if (height > 0 && y > 0 && Keyboard.isVisible()) scrollRef.current?.scrollTo({ y, animated: true });
      }, SETTLE_MS);
    };
    return {
      onScrollLayout: (e: LayoutChangeEvent) => { height = e.nativeEvent.layout.height; reveal(); },
      // 스크롤 내용의 바로 아래 자식에 건다(layout.y가 스크롤 위치와 같은 기준이 되게).
      onAnswerLayout: (e: LayoutChangeEvent) => { top = e.nativeEvent.layout.y; cardHeight = e.nativeEvent.layout.height; reveal(); },
      // 카드에 입력칸 말고 다른 버튼도 있으면 카드 안의 입력칸에 건다. 작은 화면에서 버튼을 올리느라 입력칸이 잘리지 않는다.
      onInputLayout: (e: LayoutChangeEvent) => { const { y, height: h } = e.nativeEvent.layout; input = y + h; reveal(); },
    };
  });
  return { scrollRef, ...handlers };
}
