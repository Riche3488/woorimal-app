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

test('home_leads_with_the_normal_game_and_crossword_without_word_or_quick_entries', async () => {
  await render(<Home />);
  const buttons = screen.getAllByRole('button');
  const normal = screen.getByRole('button', { name: /기본 게임/ });
  const puzzle = screen.getByRole('button', { name: /가로세로 퍼즐/ });
  expect(buttons.indexOf(normal)).toBeLessThan(buttons.indexOf(screen.getByRole('button', { name: /오늘의 문제/ })));
  expect(buttons.indexOf(puzzle)).toBeLessThan(buttons.indexOf(screen.getByRole('button', { name: /오답노트/ })));
  expect(screen.queryByText('오늘의 낱말')).toBeNull();
  expect(screen.queryByText(/가볍게/)).toBeNull();
  await fireEvent.press(normal);
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  await fireEvent.press(puzzle);
  expect(router.push).toHaveBeenLastCalledWith('/puzzles');
});

test('growth_details_are_collapsed_and_never_start_a_quick_round_when_opened', async () => {
  await render(<Home />);
  const details = screen.getByRole('button', { name: '오늘의 곳간 키우기' });
  expect(details.props.accessibilityState).toEqual({ expanded: false });
  expect(screen.queryByText(/목표 \d\/3단계/)).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(details);
  expect(details.props.accessibilityState).toEqual({ expanded: true });
  expect(screen.getByText('오늘 0/5개 · 목표 0/3단계')).toBeTruthy();
  expect(screen.queryByText(/가볍게/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '한 판 시작' }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'normal' } });
  await fireEvent.press(details);
  expect(screen.queryByText(/목표 \d\/3단계/)).toBeNull();
});

test('an_unfinished_round_can_be_resumed_from_the_main_game_button', async () => {
  mockGame.save.activeSession = createSession([question], {
    mode: 'normal', day: '2026-12-03', packVersion: 'test', rulesVersion: '1',
  }, Date.now(), 'resume-home', policyFor('normal'));
  await render(<Home />);
  await fireEvent.press(screen.getByRole('button', { name: /기본 게임/ }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/play', params: { mode: 'resume' } });
  await fireEvent.press(screen.getByRole('button', { name: /가로세로 퍼즐/ }));
  expect(router.push).toHaveBeenLastCalledWith('/puzzles');
});
