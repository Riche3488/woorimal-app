import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from 'react-native';
import { GameProvider, useGame, type Game } from '../GameProvider';
import { reduceSession } from '../../core/session';
import type { AppPack } from '../../core/types';
import type { RoundResult } from '../../core/round';
import { defaultSave, loadSave, SAVE_KEY } from '../../data/save';
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../data/pack-store', () => ({
  loadPack: jest.fn(async () => ({
    schema: 1,
    version: 'p',
    generatedAt: '2026-11-22',
    counts: {},
    crosswords: [{
      id: 'time-board',
      level: 'easy',
      theme: 'time',
      rows: 4,
      cols: 4,
      intro: '',
      notes: [],
      entries: [{
        num: 1,
        dir: 'across',
        row: 0,
        col: 0,
        answer: '가나다',
        clue: 'time'
      }]
    }],
    questions: [{
      key: 'spelling:1',
      type: 'spelling',
      kind: 'choice',
      prompt: '문제',
      answer: '가',
      choices: ['가', '나'],
      explain: '설명',
      source: 'original',
      easy: true
    }]
  })),
  refreshPack: jest.fn(async () => null)
}));
let game: Game;
function Probe() {
  game = useGame();
  return <Text>결과 {game.lastRound?.results.length ?? 0}</Text>;
}

test('barn_layout_is_written_with_other_records_and_survives_reload', async () => {
  await AsyncStorage.clear();
  const seed = defaultSave();
  seed.decorations.unlocked = ['kite'];
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(seed));
  await render(<GameProvider><Probe /></GameProvider>);
  await act(async () => {
    game.toggleStar('spelling:1');
    await game.saveBarnLayout!({ equipped: ['kite', null, null], positions: { kite: { x: 0.35, y: 0.65 } } });
  });
  const loaded = await loadSave();
  expect(loaded.decorations.equipped).toEqual(['kite', null, null]);
  expect(loaded.decorations.positions?.kite).toEqual({ x: 0.35, y: 0.65 });
  expect(loaded.progress.stats['spelling:1'].starred).toBe(true);
});

test('failed_barn_save_does_not_replay_a_cancelled_draft_on_an_unrelated_write', async () => {
  await AsyncStorage.clear();
  const seed = defaultSave();
  seed.decorations = { unlocked: ['kite'], equipped: ['kite', null, null], seen: [] };
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(seed));
  await render(<GameProvider><Probe /></GameProvider>);
  (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    await expect(game.saveBarnLayout!({ equipped: ['kite', null, null], positions: { kite: { x: 0.8, y: 0.2 } } })).rejects.toThrow('disk');
  });
  expect(game.save.decorations.positions).toBeUndefined();
  // 편집 화면에서 취소한 뒤 다른 행동이 저장돼도 실패한 임시 배치는 다시 쓰지 않는다.
  await act(async () => { game.toggleStar('spelling:1'); });
  expect((await loadSave()).decorations.positions).toBeUndefined();
});
test('barn_draft_is_also_discarded_when_an_earlier_pending_write_causes_its_save_to_reject', async () => {
  await AsyncStorage.clear();
  const seed = defaultSave();
  seed.decorations.unlocked = ['kite'];
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(seed));
  await render(<GameProvider><Probe /></GameProvider>);
  (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk')).mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    game.toggleStar('spelling:1');
    await expect(game.saveBarnLayout!({ equipped: ['kite', null, null], positions: { kite: { x: 0.6, y: 0.3 } } })).rejects.toThrow('disk');
  });
  await act(async () => { game.toggleStar('spelling:2'); });
  const loaded = await loadSave();
  expect(loaded.decorations.positions).toBeUndefined();
  expect(loaded.decorations.equipped).toEqual([null, null, null]);
  expect(loaded.progress.stats['spelling:1'].starred).toBe(true);
  expect(loaded.progress.stats['spelling:2'].starred).toBe(true);
});

test('barn_save_rejects_when_its_write_fails_inside_an_earlier_drain', async () => {
  await AsyncStorage.clear();
  const seed = defaultSave();
  seed.decorations.unlocked = ['kite'];
  await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(seed));
  await render(<GameProvider><Probe /></GameProvider>);
  const multiSet = AsyncStorage.multiSet as jest.Mock;
  const real = multiSet.getMockImplementation()!;
  // 앞선 별표 쓰기는 성공하고, 같은 실행에서 이어 쓰는 배치만 실패한다.
  multiSet.mockImplementationOnce(real).mockRejectedValueOnce(new Error('disk'));
  let result: Promise<void> | undefined;
  await act(async () => {
    game.toggleStar('spelling:1');
    result = game.saveBarnLayout!({ equipped: ['kite', null, null], positions: { kite: { x: 0.6, y: 0.3 } } });
    await expect(result).rejects.toThrow('disk');
  });
  const loaded = await loadSave();
  expect(loaded.progress.stats['spelling:1'].starred).toBe(true);
  expect(loaded.decorations.equipped).toEqual([null, null, null]);
  expect(screen.queryByText('저장하지 못했어요')).toBeNull();
});

test('one_retry_preserves_two_failed_star_actions_in_order', async () => {
  await AsyncStorage.clear();
  await render(<GameProvider><Probe /></GameProvider>);
  (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk')).mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    game.toggleStar('spelling:1');
    game.toggleStar('spelling:2');
  });
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
  await fireEvent.press(screen.getByText('다시 시도'));
  expect(game.save.progress.stats['spelling:1']?.starred).toBe(true);
  expect(game.save.progress.stats['spelling:2']?.starred).toBe(true);
  expect(screen.queryByText('저장하지 못했어요')).toBeNull();
});
const cardAnswer: RoundResult = {
  key: 'spelling:1',
  type: 'spelling',
  correct: true,
  timedOut: false,
  gaveUp: false,
  synonymHit: false,
  userAnswer: '가',
  elapsedMs: 0,
  grains: 0
};
test.each(['card', 'puzzle'])('%s_retry_after_midnight_keeps_the_submission_day', async source => {
  jest.useFakeTimers();
  try {
    jest.setSystemTime(new Date(2026, 10, 22, 23, 59));
    await AsyncStorage.clear();
    await render(<GameProvider><Probe /></GameProvider>);
    (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk'));
    await act(async () => {
      if (source === 'card') await Promise.resolve(game.answerCard(cardAnswer)).catch(() => {});else await Promise.resolve(game.updateCrossword('time-board', {
        solved: [0],
        revealed: {},
        helps: 0
      }, 5, {
        entryIndex: 0
      })).catch(() => {});
    });
    jest.setSystemTime(new Date(2026, 10, 23, 0, 1));
    await fireEvent.press(screen.getByText('다시 시도'));
    expect(game.save.activity['2026-11-22']?.contentIds).toHaveLength(1);
    expect(game.save.activity['2026-11-23']).toBeUndefined();
    if (source === 'card') expect(game.save.card.day).toBe('2026-11-22');
  } finally {
    jest.useRealTimers();
  }
});
test('global_retry_of_failed_completion_restores_result_without_recording_twice', async () => {
  await AsyncStorage.clear();
  await render(<GameProvider><Probe /></GameProvider>);
  await act(async () => {
    await game.sessions!.begin('normal');
  });
  let s = game!.save.activeSession!;
  s = reduceSession(s, {
    kind: 'answer',
    input: '가',
    answeredAt: Date.now()
  });
  await act(async () => {
    await game.sessions!.checkpoint(s);
  });
  s = reduceSession(s, {
    kind: 'next'
  });
  await act(async () => {
    await game.sessions!.checkpoint(s);
  });
  (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    await expect(game.sessions!.finish(s.id)).rejects.toThrow('disk');
  });
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
  await fireEvent.press(screen.getByText('다시 시도'));
  expect(game!.save.activeSession).toBeNull();
  expect(screen.getByText('결과 1')).toBeTruthy();
  expect(game!.save.progress.stats['spelling:1'].seen).toBe(1);
  expect(game!.save.rounds).toBe(1);
});
test('successful_session_retry_clears_the_same_global_save_error', async () => {
  await AsyncStorage.clear();
  await render(<GameProvider><Probe /></GameProvider>);
  await act(async () => {
    await game.sessions!.begin('normal');
  });
  const s = reduceSession(game!.save.activeSession!, {
    kind: 'answer',
    input: '가',
    answeredAt: Date.now()
  });
  (AsyncStorage.multiSet as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  await act(async () => {
    await expect(game.sessions!.checkpoint(s)).rejects.toThrow('disk');
  });
  expect(screen.getByText('저장하지 못했어요')).toBeTruthy();
  await act(async () => {
    await game.sessions!.checkpoint(s);
  });
  expect(screen.queryByText('저장하지 못했어요')).toBeNull();
});
test('broken_save_can_be_backed_up_and_replaced_with_a_fresh_one', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('woorimal.save.v1', '{"schema":1,"totalGrains":"NaN"');
  await render(<GameProvider><Probe /></GameProvider>);
  expect(screen.getByText(/기록을 불러오지 못했어요/)).toBeTruthy();
  await fireEvent.press(screen.getByText('새로 시작하기'));
  expect(screen.getByText('결과 0')).toBeTruthy();
  const keys = await AsyncStorage.getAllKeys();
  const backup = keys.find(k => k.startsWith('woorimal.save.v1.broken.'));
  expect(backup).toBeDefined();
  expect(await AsyncStorage.getItem(backup!)).toBe('{"schema":1,"totalGrains":"NaN"');
  expect(game.save.totalGrains).toBe(0);
});
test('read_failure_offers_only_retry_and_never_discards_the_save', async () => {
  await AsyncStorage.clear();
  (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  await render(<GameProvider><Probe /></GameProvider>);
  expect(screen.getByText('다시 시도')).toBeTruthy();
  expect(screen.queryByText('새로 시작하기')).toBeNull();
  await fireEvent.press(screen.getByText('다시 시도'));
  expect(screen.getByText('결과 0')).toBeTruthy();
});
test('pack_load_failure_shows_an_error_with_retry_instead_of_spinning_forever', async () => {
  await AsyncStorage.clear();
  const { loadPack } = jest.requireMock('../../data/pack-store');
  (loadPack as jest.Mock).mockRejectedValueOnce(new Error('bad pack'));
  await render(<GameProvider fallback={<Text>로딩</Text>}><Probe /></GameProvider>);
  expect(screen.getByText(/문제를 불러오지 못했어요/)).toBeTruthy();
  await fireEvent.press(screen.getByText('다시 시도'));
  expect(screen.getByText('결과 0')).toBeTruthy();
});
