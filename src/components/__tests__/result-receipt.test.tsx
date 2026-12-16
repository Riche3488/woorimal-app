import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import * as StoreReview from 'expo-store-review';
import Result from '../../app/result';
import { createSession, policyFor, reduceSession } from '../../core/session';
import { checkpointSession, commitSession } from '../../core/session-commit';
import { defaultSave } from '../../data/save';
import type { Game } from '../../state/GameProvider';
import type { AppQuestion } from '../../core/types';
let mockGame: Game;
jest.mock('../../state/GameProvider', () => ({
  useGame: () => mockGame
}));
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canDismiss: () => false
  }
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({
    children
  }: {
    children: unknown;
  }) => children
}));
jest.mock('../art', () => {
  const React = require('react');
  const {
    View
  } = require('react-native');
  return {
    Pop: ({
      children
    }: any) => children,
    PressableScale: View,
    LevelUpScene: View
  };
});
test('later_card_earnings_do_not_change_a_completed_quiz_growth_receipt', async () => {
  const question: AppQuestion = {
    key: 'meaning:1',
    type: 'meaning',
    kind: 'typed',
    prompt: '뜻',
    answer: '가',
    explain: '',
    source: 'original',
    easy: true
  };
  const at = new Date(2026, 10, 22, 12).getTime();
  const session = createSession([question], {
    mode: 'quick',
    day: '2026-11-22',
    packVersion: 'p',
    rulesVersion: '1'
  }, at, 'receipt', policyFor('quick', {
    rewardPolicy: 'learning-v2'
  }));
  const before = {
    ...defaultSave(),
    totalGrains: 10,
    activeSession: session
  };
  let saved = checkpointSession(before, reduceSession(session, {
    kind: 'answer',
    input: '가',
    answeredAt: at
  }));
  saved = checkpointSession(saved, reduceSession(saved.activeSession!, {
    kind: 'next'
  }));
  saved = commitSession(saved, session.id, at);
  expect(saved.lastOutcome?.afterGrains).toBe(25);
  mockGame = {
    save: {
      ...saved,
      totalGrains: 60
    },
    previousSave: before,
    lastRound: saved.lastOutcome!.session.round,
    lastMode: 'quick',
    lastPracticeType: null,
    today: '2026-11-22',
    counts: {
      due: 0,
      review: 0,
      mastered: 0,
      starred: 0
    },
    pack: {
      schema: 1,
      version: 'p',
      generatedAt: '',
      counts: {},
      questions: [question]
    },
    toggleStar: jest.fn()
  } as unknown as Game;
  await render(<Result />);
  expect(screen.queryByText(/레벨 업!/)).toBeNull();
  expect(screen.getByText('Lv.1 · 다음 레벨까지 낱알 25개')).toBeTruthy();
});

describe('단계 겨루기 결과', () => {
  const qs: AppQuestion[] = Array.from({ length: 10 }, (_, i) => ({ key: `meaning:${i}`, type: 'meaning', kind: 'typed', prompt: 'p', answer: `답${i}`, explain: '', source: 'original', easy: true }));
  const play = (pattern: boolean[]) => {
    let s = createSession(qs, { mode: 'stages', day: '2026-12-13', packVersion: 'p', rulesVersion: '1' }, 1000, 'st', policyFor('stages'));
    pattern.forEach((ok, i) => { s = reduceSession(reduceSession(s, { kind: 'answer', input: ok ? `답${i}` : '틀림', answeredAt: 1000 }), { kind: 'next' }); });
    return s.round;
  };
  const show = async (pattern: boolean[]) => {
    mockGame = {
      save: defaultSave(), previousSave: null, lastRound: play(pattern), lastMode: 'stages', lastPracticeType: null, today: '2026-12-13',
      counts: { due: 0, review: 0, mastered: 0, starred: 0 },
      pack: { schema: 1, version: 'p', generatedAt: '', counts: {}, questions: qs }, toggleStar: jest.fn()
    } as unknown as Game;
    await render(<Result />);
  };
  test('탈락하면 멈춘 단계와 단계별 ○✕를 보인다', async () => {
    await show([true, true, true, false, false, false]);
    expect(screen.getByText('3단계에서 멈췄어요')).toBeTruthy();
    expect(screen.getByLabelText('1단계 ○○, 2단계 ○✕, 3단계 ✕✕')).toBeTruthy();
    expect(screen.getByText('다시 도전')).toBeTruthy();
  });
  test('2번만 틀리고 10문제를 다 풀면 완주', async () => {
    await show([true, true, false, true, true, true, false, true, true, true]);
    expect(screen.getByText('5단계 완주!')).toBeTruthy();
  });
});

describe('결과 화면의 알림 권유와 리뷰 요청', () => {
  const now = new Date(2026, 11, 16, 18).getTime();
  const day = (d: string, n = 5) => ({ [d]: { day: d, contentIds: Array.from({ length: n }, (_, i) => `q:${i}`), migratedComplete: false } });
  const updateSettings = jest.fn();
  const q: AppQuestion = { key: 'meaning:1', type: 'meaning', kind: 'typed', prompt: 'p', answer: '가', explain: '', source: 'original', easy: true };
  const show = async (settings: object = {}, completedAt = now) => {
    const session = createSession([q], { mode: 'normal', day: '2026-12-16', packVersion: 'p', rulesVersion: '1' }, now, 'x', policyFor('normal'));
    const save = {
      ...defaultSave(), rounds: 12, activity: { ...day('2026-12-14'), ...day('2026-12-15'), ...day('2026-12-16') },
      lastOutcome: { session, completedAt, beforeGrains: 0, afterGrains: 0, mastered: 0 }
    };
    mockGame = {
      save: { ...save, settings: { ...save.settings, ...settings } }, previousSave: null, lastRound: session.round, lastMode: 'normal', lastPracticeType: null, today: '2026-12-16',
      counts: { due: 0, review: 0, mastered: 0, starred: 0 },
      pack: { schema: 1, version: 'p', generatedAt: '', counts: {}, questions: [q] }, toggleStar: jest.fn(), updateSettings
    } as unknown as Game;
    await render(<Result />);
  };
  beforeEach(() => {
    jest.useFakeTimers({ now });
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());
  const wait = () => act(async () => { jest.advanceTimersByTime(6000); });

  test('처음 목표를 채우면 알림을 권하고, 받겠다고 하면 이맘때로 켠다. 같은 화면에서 리뷰는 요청하지 않는다', async () => {
    await show();
    expect(updateSettings).toHaveBeenCalledWith({ reminderOffered: true });
    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('알림 받기'));
    expect(updateSettings).toHaveBeenCalledWith({ reminder: true, reminderHour: 19 });
    expect(screen.getByText(/오후 7시쯤 알려 드릴게요/)).toBeTruthy();
    await wait();
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });
  test('괜찮다고 하면 권한을 묻지 않고 닫는다', async () => {
    await show();
    await fireEvent.press(screen.getByText('괜찮아요'));
    expect(screen.queryByText('알림 받기')).toBeNull();
    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });
  test('기기 권한을 거절하면 켜지 않고 켜는 곳을 알려 준다', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await show();
    await fireEvent.press(screen.getByText('알림 받기'));
    expect(updateSettings).not.toHaveBeenCalledWith(expect.objectContaining({ reminder: true }));
    expect(screen.getByText(/설정의 학습 알림에서/)).toBeTruthy();
  });
  test('알림을 이미 권했으면 잠시 뒤 리뷰 창을 한 번 요청하고 기록한다', async () => {
    await show({ reminderOffered: true });
    expect(screen.queryByText('알림 받기')).toBeNull();
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
    await wait();
    expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith({ reviewAskedDay: '2026-12-16', reviewAsks: 1 });
  });
  test('최근 결과를 다시 볼 때는 둘 다 나오지 않는다', async () => {
    await show({}, now - 3_600_000);
    await wait();
    expect(screen.queryByText('알림 받기')).toBeNull();
    expect(updateSettings).not.toHaveBeenCalled();
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });
});
