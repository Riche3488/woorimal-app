import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Home from '../../app';
import { createSession, policyFor } from '../../core/session';
import type { AppPack, AppQuestion } from '../../core/types';
import { defaultSave } from '../../data/save';
import type { Game } from '../../state/GameProvider';

let mockGame: Game;
const mockFocus = new Set<() => void>();
jest.mock('../../state/GameProvider', () => ({ useGame: () => mockGame }));
jest.mock('expo-router', () => ({
  // push하면 그 화면에 다녀온 것으로 친다(홈이 다시 보여 다음 버튼을 누를 수 있다).
  router: { push: jest.fn(() => mockFocus.forEach(cb => cb())) },
  useFocusEffect: (cb: () => void) => { mockFocus.add(cb); },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-video', () => ({
  useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn(), addListener: jest.fn() }),
  VideoView: require('react-native').View,
}));

const question: AppQuestion = {
  key: 'meaning:1', type: 'meaning', kind: 'typed', prompt: '뜻',
  answer: '곳간', explain: '', source: 'original', easy: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.clear();
  mockGame = {
    pack: {
      schema: 1, version: 'test', generatedAt: '', counts: {}, questions: [question],
    } as AppPack,
    save: defaultSave(), today: '2026-12-03',
    counts: { review: 0, due: 0, starred: 0, mastered: 0 },
    lastRound: null, lastMode: 'normal', previousSave: null, lastPracticeType: null,
    toggleStar: jest.fn(), answerCard: jest.fn(), updateCrossword: jest.fn(),
    makePuzzle: jest.fn(), updateSettings: jest.fn(), resetRecords: jest.fn(),
  };
});

test('home_shows_side_buttons_status_and_games_in_order', async () => {
  await render(<Home />);
  expect(screen.getByText(/오늘 첫 학습을 시작해요/)).toBeTruthy();
  expect(screen.getByText(/오늘 0\/5/)).toBeTruthy();
  const b = screen.getAllByRole('button');
  const order = [/곳간 꾸미기/, /낱말 도감/, /한 판 시작/, /^기본 게임/, /가로세로 퍼즐/, /오답노트/]
    .map(n => b.indexOf(screen.getByRole('button', { name: n })));
  expect([...order].sort((x, y) => x - y)).toEqual(order);
  // 다람쥐 터치(디오라마)는 세지 않는다
  expect(b.filter(x => x.props.accessibilityLabel !== '다람쥐와 인사하기').length).toBeLessThanOrEqual(8);
  expect(screen.queryByText('오늘의 곳간 키우기')).toBeNull();
  expect(screen.queryByText('배치 바꾸기')).toBeNull();
});

test('today_word_and_daily_challenge_are_gone', async () => {
  await render(<Home />);
  expect(screen.queryByText(/오늘의 낱말/)).toBeNull();
  expect(screen.queryByText(/오늘의 문제/)).toBeNull();
});

test('side_buttons_navigate_and_word_button_shows_only_a_percentage', async () => {
  mockGame.save.progress.stats[question.key] = { seen: 1, correct: 1, lastAt: 1, needsReview: false, box: 0, dueDay: null, wrong: 0 };
  await render(<Home />);
  await fireEvent.press(screen.getByRole('button', { name: /한 판 시작/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  await fireEvent.press(screen.getByRole('button', { name: /곳간 꾸미기/ }));
  expect(router.push).toHaveBeenLastCalledWith('/collection');
  const words = screen.getByRole('button', { name: /낱말 도감, 낱말 1개 중 1개 · 100%/ });
  expect(screen.getByText('100%')).toBeTruthy();
  expect(screen.queryByText('곳간')).toBeNull();
  await fireEvent.press(words);
  expect(router.push).toHaveBeenLastCalledWith('/words');
});

test('status_line_shows_streak_and_acorns', async () => {
  mockGame.save.streak = { days: 4, lastDay: '2026-12-03', freezes: 1 };
  await render(<Home />);
  expect(screen.getByText(/🔥 4일 연속/)).toBeTruthy();
  expect(screen.getByText(/🌰1/)).toBeTruthy();
});

test('an_unfinished_round_can_be_resumed_from_the_main_game_button', async () => {
  mockGame.save.activeSession = createSession([question], {
    mode: 'normal', day: '2026-12-03', packVersion: 'test', rulesVersion: '1',
  }, Date.now(), 'resume-home', policyFor('normal'));
  await render(<Home />);
  await fireEvent.press(screen.getByRole('button', { name: /이어 하기 · 0\/1/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'resume' } });
  await fireEvent.press(screen.getByRole('button', { name: /^기본 게임/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'resume' } });
  await fireEvent.press(screen.getByRole('button', { name: /가로세로 퍼즐/ }));
  expect(router.push).toHaveBeenLastCalledWith('/puzzles');
});

describe('단계 겨루기 카드', () => {
  const types = ['chosung', 'meaning', 'spelling', 'proverb', 'spacing'] as const;
  const many = (skip?: string): AppQuestion[] => types.filter(t => t !== skip).flatMap(t => Array.from({ length: 20 }, (_, n) => n + 1).map(n => ({
    ...question, key: `${t}:${n}`, type: t, answer: `${t}${n}`,
    ...(t === 'spacing' ? { kind: 'spacing' as const, answers: [`${t}${n}`], syllables: ['가', '나'] } : {})
  })));
  test('문제가 넉넉하면 카드를 보이고 누르면 단계 겨루기를 시작한다', async () => {
    mockGame = { ...mockGame, pack: { ...mockGame.pack, questions: many() } };
    await render(<Home />);
    expect(screen.getByText('단계 겨루기')).toBeTruthy();
    expect(screen.getByText('15단계 20문제 · 3번 틀리면 끝')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^단계 겨루기/ }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'stages' } });
  });
  test('다른 판이 진행 중이면 단계 겨루기 카드는 그 판을 이어 하지 않고 단계 겨루기를 연다', async () => {
    mockGame = { ...mockGame, pack: { ...mockGame.pack, questions: many() } };
    mockGame.save.activeSession = createSession([question], {
      mode: 'normal', day: '2026-12-03', packVersion: 'test', rulesVersion: '1',
    }, Date.now(), 'other-round', policyFor('normal'));
    await render(<Home />);
    expect(screen.getByText('15단계 20문제 · 3번 틀리면 끝')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^단계 겨루기/ }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'stages' } });
  });
  test('단계 겨루기 판이 진행 중이면 카드가 그 판을 이어 하고 기본 게임 버튼은 이어 하지 않는다', async () => {
    mockGame = { ...mockGame, pack: { ...mockGame.pack, questions: many() } };
    mockGame.save.activeSession = createSession([question], {
      mode: 'stages', day: '2026-12-03', packVersion: 'test', rulesVersion: '1',
    }, Date.now(), 'stage-round', policyFor('stages'));
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: /^단계 겨루기 · 이어 하기/ }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'resume' } });
    expect(screen.getByText('5문제 · 끝까지')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^기본 게임/ }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  });
  test('띄어쓰기 문제가 없으면 카드를 숨긴다', async () => {
    mockGame = { ...mockGame, pack: { ...mockGame.pack, questions: many('spacing') } };
    await render(<Home />);
    expect(screen.queryByText('단계 겨루기')).toBeNull();
  });
});
