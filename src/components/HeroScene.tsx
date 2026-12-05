// 배경·건물과 캐릭터를 분리해 다람쥐만 반응한다. 모든 그림은 기존 에셋이다.
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { ART } from '../../assets/art';
import { C } from '../ui/theme';

const GREETINGS = ['반가워요! 오늘도 함께해요.', '차곡차곡, 곳간이 자라고 있어요!', '우리말 한 알, 마음에 쏙!'];

// children(장식 층)은 다람쥐 위, 말풍선 아래에 그린다. 장식을 어디에 옮겨도 인사말을 가리지 않는다.
export function HeroScene({ stage, style, interactive = false, haptic = false, children }:
  { stage: number; style?: StyleProp<ViewStyle>; interactive?: boolean; haptic?: boolean; children?: ReactNode }) {
  const reduce = useReducedMotion();
  const [greeting, setGreeting] = useState<string | null>(null);
  const count = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jump = useSharedValue(0);
  const breathe = useSharedValue(1);
  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const idle = useCallback(() => {
    cancelAnimation(breathe);
    breathe.value = reduce ? 1 : withRepeat(withSequence(
      withTiming(1.015, { duration: 1800 }), withTiming(1, { duration: 1800 }),
    ), -1);
  }, [breathe, reduce]);
  useFocusEffect(useCallback(() => {
    idle();
    return () => {
      clearTimer();
      cancelAnimation(jump);
      cancelAnimation(breathe);
      jump.value = 0;
      breathe.value = 1;
      setGreeting(null);
    };
  }, [idle, jump, breathe, clearTimer]));
  useEffect(() => () => { clearTimer(); cancelAnimation(jump); cancelAnimation(breathe); }, [clearTimer, jump, breathe]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: jump.value }, { scale: breathe.value }] }));
  const greet = () => {
    clearTimer();
    setGreeting(GREETINGS[count.current++ % GREETINGS.length]);
    if (haptic) void Haptics.selectionAsync().catch(() => {});
    cancelAnimation(jump);
    jump.value = 0;
    if (!reduce) jump.value = withSequence(
      withTiming(-12, { duration: 160 }), withTiming(0, { duration: 200 }),
      withTiming(-5, { duration: 120 }), withTiming(0, { duration: 160 }),
    );
    timer.current = setTimeout(() => { timer.current = null; setGreeting(null); }, 2600);
  };
  const squirrel = <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, motion]}>
    <Image source={greeting ? ART.squirrel.cheer : ART.squirrel.idle} contentFit="contain" accessible={false} style={StyleSheet.absoluteFill} />
  </Animated.View>;

  return <View style={style} pointerEvents="box-none">
    <Image source={ART.background} contentFit="cover" contentPosition={{ top: '63%', left: '50%' }} accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
    <Image source={ART.barn[stage] ?? ART.barn[0]} contentFit="contain" contentPosition="bottom" accessible={false} pointerEvents="none" style={s.barn} />
    {interactive ? <Pressable accessibilityRole="button" accessibilityLabel="다람쥐와 인사하기"
      accessibilityHint="누르면 다람쥐가 반갑게 인사해요" accessibilityValue={{ text: greeting ? '반가워하는 중' : '기다리는 중' }}
      onPress={greet} style={s.squirrel}>
      {squirrel}
    </Pressable> : <View pointerEvents="none" style={s.squirrel}>{squirrel}</View>}
    {children}
    {greeting && <View pointerEvents="none" style={s.bubble}>
      <Text accessibilityLiveRegion="polite" style={s.greeting}>{greeting}</Text>
      <View style={s.tail} />
    </View>}
  </View>;
}

const s = StyleSheet.create({
  barn: { position: 'absolute', left: '40%', bottom: '23%', width: '49%', height: '52%' },
  squirrel: { position: 'absolute', left: '14%', bottom: '17%', width: '30%', aspectRatio: 1, minWidth: 44, minHeight: 44 },
  bubble: { position: 'absolute', left: '7%', right: '7%', bottom: '55%', alignItems: 'flex-start', padding: 12, borderRadius: 16, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line },
  greeting: { color: C.ink, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  tail: { position: 'absolute', left: '20%', bottom: -6, width: 10, height: 10, backgroundColor: C.paper, borderRightWidth: 1, borderBottomWidth: 1, borderColor: C.line, transform: [{ rotate: '45deg' }] },
});
