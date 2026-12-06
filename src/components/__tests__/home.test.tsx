import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Home from '../../app';
import { createSession, policyFor } from '../../core/session';
import type { AppPack, AppQuestion } from '../../core/types';
import { defaultSave } from '../../data/save';
import type { Game } from '../../state/GameProvider';

let mockGame: Game;
jest.mock('../../state/GameProvider', () => ({ useGame: () => mockGame }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: jest.fn(),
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
  mockGame = {
    pack: {
      schema: 1, version: 'test', generatedAt: '', counts: {}, questions: [question],
      cards: [{ key: 'card:1', word: '곳간', meaning: '곡식을 보관하는 곳', question: question.key }],
    } as AppPack,
    save: defaultSave(), today: '2026-12-03',
    counts: { review: 0, due: 0, starred: 0, mastered: 0 },
    lastRound: null, lastMode: 'normal', previousSave: null, lastPracticeType: null,
    toggleStar: jest.fn(), answerCard: jest.fn(), updateCrossword: jest.fn(),
    makePuzzle: jest.fn(), updateSettings: jest.fn(), resetRecords: jest.fn(),
  };
});

test('home_shows_status_today_card_and_games_in_order', async () => {
  await render(<Home />);
  expect(screen.getByText(/오늘 첫 학습을 시작해요/)).toBeTruthy();
  expect(screen.getByText(/오늘 0\/5/)).toBeTruthy();
  const b = screen.getAllByRole('button');
  const order = [/한 판 시작/, /오늘의 낱말/, /오늘의 문제/, /^기본 게임/, /가로세로 퍼즐/, /오답노트/, /곳간 꾸미기/]
    .map(n => b.indexOf(screen.getByRole('button', { name: n })));
  expect([...order].sort((x, y) => x - y)).toEqual(order);
  // 다람쥐 터치(디오라마)는 세지 않는다
  expect(b.filter(x => x.props.accessibilityLabel !== '다람쥐와 인사하기').length).toBeLessThanOrEqual(9);
  expect(screen.queryByText('오늘의 곳간 키우기')).toBeNull();
  expect(screen.queryByText('배치 바꾸기')).toBeNull();
});

test('today_card_entries_navigate', async () => {
  await render(<Home />);
  await fireEvent.press(screen.getByRole('button', { name: /한 판 시작/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  await fireEvent.press(screen.getByRole('button', { name: /오늘의 낱말/ }));
  expect(router.push).toHaveBeenLastCalledWith('/card');
  await fireEvent.press(screen.getByRole('button', { name: /오늘의 문제/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'challenge' } });
});

test('word_cell_shows_done_check', async () => {
  mockGame.save.card = { day: '2026-12-03' };
  await render(<Home />);
  expect(screen.getByRole('button', { name: /오늘의 낱말 곳간, 풀었어요/ })).toBeTruthy();
});

test('pack_without_cards_hides_word_cell', async () => {
  mockGame.pack = { ...mockGame.pack, cards: [] };
  await render(<Home />);
  expect(screen.queryByRole('button', { name: /오늘의 낱말/ })).toBeNull();
  expect(screen.getByRole('button', { name: /오늘의 문제/ })).toBeTruthy();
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
