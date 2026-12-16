// 키보드가 떠도 답 입력칸이 가려지지 않는지: 화면 아래를 키보드만큼 비우고, 입력 카드가 보이게 스크롤한다.
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { DeviceEventEmitter, Keyboard, StyleSheet } from 'react-native';
import Puzzle from '../../app/puzzle';
import { createSession, policyFor } from '../../core/session';
import type { AppPack, AppQuestion } from '../../core/types';
import { defaultSave } from '../../data/save';
import { GameContextProvider, type Game } from '../../state/GameProvider';
import { useRevealAnswer } from '../../ui/keyboard';
import { PlayScreen } from '../PlayScreen';

jest.mock('../../data/pack-store', () => ({ loadPack: jest.fn(), refreshPack: jest.fn() }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: 'cw-1' }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => {}), NotificationFeedbackType: { Success: 's', Error: 'e' } }));

const layout = (height: number, y = 0) => ({ nativeEvent: { layout: { x: 0, y, width: 400, height } }, persist() {} });
const showKeyboard = (screenY: number) => act(async () => {
  const event = { duration: 0, easing: 'keyboard', endCoordinates: { screenX: 0, screenY, width: 400, height: 800 - screenY } };
  // Jest의 기본 플랫폼은 iOS라 Will, 기기(Android)는 Did를 듣는다.
  DeviceEventEmitter.emit('keyboardWillShow', event);
  DeviceEventEmitter.emit('keyboardDidShow', event);
});
const bottomPadding = () => StyleSheet.flatten(screen.getByTestId('keyboard-area').props.style).paddingBottom;

afterEach(() => { jest.restoreAllMocks(); });

test('퍼즐: 키보드가 뜨면 가려지는 높이만큼 아래를 비운다', async () => {
  const board = { id: 'cw-1', level: 'easy', theme: '학교', rows: 5, cols: 5, intro: '', notes: [], entries: [{ num: 1, dir: 'across', row: 0, col: 0, answer: '운동화', clue: '신' }] };
  const game = { pack: { questions: [], crosswords: [board] } as unknown as AppPack, save: defaultSave(), updateCrossword: jest.fn() } as unknown as Game;
  await render(<GameContextProvider value={game}><Puzzle /></GameContextProvider>);
  await fireEvent(screen.getByTestId('keyboard-area'), 'layout', layout(800));
  await showKeyboard(500);
  expect(bottomPadding()).toBe(300);
});

test('직접 입력 문제: 키보드가 뜨면 가려지는 높이만큼 아래를 비운다', async () => {
  const q: AppQuestion = { key: 'meaning:1', type: 'meaning', kind: 'typed', prompt: '뜻', answer: '가', explain: '', source: 'original', easy: true };
  const session = createSession([q], { mode: 'review', day: '2026-12-16', packVersion: 'p', rulesVersion: '1' }, Date.now(), 's', policyFor('review'));
  await render(<PlayScreen questions={[q]} initialSession={session} onFinish={jest.fn()} />);
  await fireEvent(screen.getByTestId('keyboard-area'), 'layout', layout(800));
  await showKeyboard(500);
  expect(bottomPadding()).toBe(300);
});

describe('useRevealAnswer', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });
  const setup = async (keyboard: boolean) => {
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(keyboard);
    const { result } = await renderHook(() => useRevealAnswer());
    const scrollTo = jest.fn();
    result.current.scrollRef.current = { scrollTo } as never;
    return { hook: result.current, scrollTo };
  };
  test('키보드로 화면이 줄면 입력 카드 아래쪽이 보이는 곳까지 스크롤한다', async () => {
    const { hook, scrollTo } = await setup(true);
    hook.onAnswerLayout(layout(200, 420) as never);
    hook.onScrollLayout(layout(400) as never);
    // 시스템이 입력칸을 보이려고 스스로 하는 스크롤이 끝난 뒤에 한 번만 움직인다.
    expect(scrollTo).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 620 + 12 - 400, animated: true });
  });
  test('카드 안에 입력칸을 따로 알리면 그 아래 버튼까지 올리지 않고 입력칸까지만 올린다', async () => {
    const { hook, scrollTo } = await setup(true);
    hook.onAnswerLayout(layout(200, 420) as never);
    hook.onInputLayout(layout(90, 30) as never);
    hook.onScrollLayout(layout(150) as never);
    jest.runAllTimers();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 420 + 30 + 90 + 12 - 150, animated: true });
  });
  test('키보드가 없으면 스크롤하지 않는다', async () => {
    const { hook, scrollTo } = await setup(false);
    hook.onAnswerLayout(layout(200, 420) as never);
    hook.onScrollLayout(layout(400) as never);
    jest.runAllTimers();
    expect(scrollTo).not.toHaveBeenCalled();
  });
  test('이미 다 보이면 스크롤하지 않는다', async () => {
    const { hook, scrollTo } = await setup(true);
    hook.onAnswerLayout(layout(100, 100) as never);
    hook.onScrollLayout(layout(400) as never);
    jest.runAllTimers();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
