import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import * as Motion from 'react-native-reanimated';
import { HeroScene } from '../HeroScene';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

test('tapping_the_squirrel_greets_then_returns_to_idle_without_giving_rewards', async () => {
  await render(<HeroScene stage={0} interactive haptic />);
  await fireEvent.press(screen.getByRole('button', { name: '다람쥐와 인사하기' }));
  expect(screen.getByText('반가워요! 오늘도 함께해요.')).toBeTruthy();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTime(2600));
  expect(screen.queryByText('반가워요! 오늘도 함께해요.')).toBeNull();
  expect(screen.getByRole('button', { name: '다람쥐와 인사하기' }).props.accessibilityValue.text).toBe('기다리는 중');
});

test('another_tap_restarts_the_reaction_timer_and_uses_a_new_greeting', async () => {
  await render(<HeroScene stage={2} interactive />);
  const squirrel = screen.getByRole('button', { name: '다람쥐와 인사하기' });
  await fireEvent.press(squirrel);
  await act(async () => jest.advanceTimersByTime(2000));
  await fireEvent.press(squirrel);
  expect(screen.getByText('차곡차곡, 곳간이 자라고 있어요!')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(700));
  expect(screen.getByText('차곡차곡, 곳간이 자라고 있어요!')).toBeTruthy();
  expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(2000));
  expect(screen.queryByText('차곡차곡, 곳간이 자라고 있어요!')).toBeNull();
});

test('reduced_motion_still_greets_without_a_jump_and_unmount_clears_the_timer', async () => {
  jest.spyOn(Motion, 'useReducedMotion').mockReturnValue(true);
  const timing = jest.spyOn(Motion, 'withTiming');
  const timeout = jest.spyOn(global, 'setTimeout');
  const view = await render(<HeroScene stage={1} interactive />);
  timing.mockClear();
  const clear = jest.spyOn(global, 'clearTimeout');
  await fireEvent.press(screen.getByRole('button', { name: '다람쥐와 인사하기' }));
  expect(screen.getByText('반가워요! 오늘도 함께해요.')).toBeTruthy();
  expect(timing).not.toHaveBeenCalled();
  const timerCall = timeout.mock.calls.findIndex(([, delay]) => delay === 2600);
  const reactionTimer = timeout.mock.results[timerCall].value;
  await view.unmount();
  expect(clear).toHaveBeenCalledWith(reactionTimer);
});

test('editor_scene_has_no_squirrel_touch_target', async () => {
  await render(<HeroScene stage={0} />);
  expect(screen.queryByRole('button')).toBeNull();
});

test('decorations_are_drawn_under_the_greeting_bubble', async () => {
  const { View } = require('react-native');
  await render(<HeroScene stage={0} interactive><View testID="decorations" /></HeroScene>);
  await fireEvent.press(screen.getByRole('button', { name: '다람쥐와 인사하기' }));
  // 같은 부모 안에서 뒤에 그린 것이 위에 보인다. 말풍선이 장식보다 뒤여야 가리지 않는다.
  const layers = (screen.toJSON() as { children: unknown[] }).children.map(c => JSON.stringify(c));
  const deco = layers.findIndex(l => l.includes('"decorations"'));
  const bubble = layers.findIndex(l => l.includes('반가워요'));
  expect(deco).toBeGreaterThanOrEqual(0);
  expect(bubble).toBeGreaterThan(deco);
});
