import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from 'react-native';
import { GameProvider, useGame, type Game } from '../GameProvider';
import { defaultSave, writeSave } from '../../data/save';
import type { AppQuestion, QuestionType } from '../../core/types';
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const TYPES: QuestionType[] = ['chosung', 'meaning', 'spelling', 'proverb', 'spacing'];
const mk = (type: QuestionType, n: number): AppQuestion => ({
  key: `${type}:${n}`, type, prompt: `${type} 뜻 ${n}`, explain: '', source: 'original', easy: n % 2 === 0,
  ...(type === 'spacing' ? { kind: 'spacing', answer: `가 ${'나다라마바사'[n - 1]}`, answers: [`가 ${'나다라마바사'[n - 1]}`], syllables: ['가', '나다라마바사'[n - 1]] }
    : type === 'spelling' ? { kind: 'choice', answer: `맞${n}`, choices: [`맞${n}`, `틀${n}`] }
    : { kind: 'typed', answer: `${type}답${n}` })
} as AppQuestion);
let mockQuestions: AppQuestion[] = [];
jest.mock('../../data/pack-store', () => ({
  loadPack: jest.fn(async () => ({ schema: 1, version: 'p', generatedAt: '2026-12-13', counts: {}, questions: mockQuestions })),
  refreshPack: jest.fn(async () => null)
}));
let game: Game;
function Probe() {
  game = useGame();
  return <Text>ok</Text>;
}
async function start(choiceMode: boolean) {
  await AsyncStorage.clear();
  const d = defaultSave();
  await writeSave({ ...d, settings: { ...d.settings, choiceMode } });
  await render(<GameProvider><Probe /></GameProvider>);
}
const order = ['chosung', 'chosung', 'meaning', 'meaning', 'spelling', 'spelling', 'proverb', 'proverb', 'spacing', 'spacing'];

beforeEach(() => { mockQuestions = TYPES.flatMap(t => [1, 2, 3, 4, 5, 6].map(n => mk(t, n))); });
test("begin('stages')는 단계 순서의 10문제·하트 3으로 시작한다", async () => {
  await start(true);
  let s!: Awaited<ReturnType<NonNullable<Game['sessions']>['begin']>>;
  await act(async () => { s = await game.sessions!.begin('stages'); });
  expect(s.round.questions.map(q => q.type)).toEqual(order);
  expect(s.context.mode).toBe('stages');
  expect(s.policy).toMatchObject({ hearts: 3, retry: false, timed: true });
  // 보기로 풀기가 켜져도 1단계 첫소리 문제는 직접 입력한다.
  expect(s.round.questions.slice(0, 2).map(q => q.kind)).toEqual(['typed', 'typed']);
  expect(s.round.questions.slice(2, 4).map(q => q.kind)).toEqual(['choice', 'choice']);
});
test('보기로 풀기가 꺼져도 단계 순서는 그대로', async () => {
  await start(false);
  let s!: Awaited<ReturnType<NonNullable<Game['sessions']>['begin']>>;
  await act(async () => { s = await game.sessions!.begin('stages'); });
  expect(s.round.questions.map(q => q.type)).toEqual(order);
});
test("문제가 모자라면 begin('stages')는 '풀 문제가 없어요.'로 실패", async () => {
  mockQuestions = mockQuestions.filter(q => q.type !== 'spacing');
  await start(true);
  await act(async () => { await expect(game.sessions!.begin('stages')).rejects.toThrow('풀 문제가 없어요.'); });
});
