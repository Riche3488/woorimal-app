// 앱 시나리오 테스트 도구: 실제 _layout·화면·GameProvider·내장 문제 묶음으로 앱 전체를 메모리 안에서 띄운다.
// 저장(AsyncStorage)은 jest.setup.js의 메모리 모의를 쓰고, 문제는 테스트 모드의 '정답 제출/오답 제출'로 푼다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import 'expo-router/testing-library'; // 라우터용 모의(링크 등)를 깐다
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import { defaultSave, loadSave, SAVE_KEY, type SaveData } from '../data/save';

// expo-router/testing-library는 불러올 때 Reanimated를 공식 mock('react-native-reanimated/mock')으로 바꾸는데,
// 4.7에서는 그것이 실패해 빈 객체가 된다. 그 공식 mock 자리에 jest.setup.js와 같은 모의를 넣는다.
jest.mock('react-native-reanimated/mock', () => require('../../jest/reanimated-mock'));

export const APP_DIR = 'src/app';

// 저장을 비운다. seed를 주면 그 저장이 기기에 남아 있는 상태로 시작한다.
export async function freshStorage(seed?: (save: SaveData) => SaveData | void) {
  await AsyncStorage.clear();
  if (!seed) return;
  const base = defaultSave();
  const next = seed(base) ?? base;
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(next));
}

let current: Awaited<ReturnType<typeof render>> | null = null;

// renderRouter와 같은 일을 하되 가짜 타이머를 켜지 않는다. renderRouter는 부를 때마다 가짜 시계를 새로 깔아서,
// 한 테스트 안에서 앱을 껐다 켜면 먼저 읽힌 모듈은 옛 시계에 일을 걸어 두고 화면 이동이 멈췄다.
export async function openApp() {
  process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
  current = await render(<ExpoRoot context={getMockContext(APP_DIR)} location="/" />);
  return current;
}

// 앱을 완전히 껐다 켠다: 화면·메모리 상태를 모두 버리고, 기기 저장(AsyncStorage)만 남긴 채 다시 연다.
export async function restartApp() {
  await act(async () => { current?.unmount(); });
  current = null;
  return openApp();
}

// 맨 위 화면의 '‹ 뒤로'를 누른다(아래 화면들도 쌓여 있어 마지막 것이 맨 위다).
export async function back() {
  const all = await screen.findAllByText('‹ 뒤로');
  await fireEvent.press(all[all.length - 1]);
}

export async function waitForHome() {
  await screen.findByText('우리말 곳간', undefined, { timeout: 5000 });
}

export async function press(label: string | RegExp) {
  const el = await screen.findByText(label);
  await fireEvent.press(el);
}

export async function pressRole(name: string | RegExp) {
  const el = await screen.findByRole('button', { name });
  await fireEvent.press(el);
}

// 테스트 모드에서 한 문제를 푼다. 결과가 나오면 '다음 문제'(마지막이면 결과로)로 넘긴다.
export async function answer(correct: boolean) {
  await press(correct ? '정답 제출' : '오답 제출');
  // 오답이면 한 번 더 풀 기회(retry)가 올 수 있다: 정답 보기로 넘긴다.
  const reveal = screen.queryByText('정답 보기');
  if (reveal) await fireEvent.press(reveal);
}

export async function next() {
  const btn = screen.queryByText('다음 문제');
  if (btn) await fireEvent.press(btn);
}

// 기기에 남은 저장을 앱이 다시 열 때와 같은 방법으로 읽는다.
export function storedSave(): Promise<SaveData> {
  return loadSave();
}
