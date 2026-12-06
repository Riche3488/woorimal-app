import { homeTodayAction } from '../home-today';
import { createSession, policyFor } from '../session';
import type { QuestionStat } from '../progress';
import type { AppPack, AppQuestion } from '../types';
import { defaultSave, type SaveData } from '../../data/save';

const day = '2026-12-06';
const q = (i: number): AppQuestion => ({
  key: `meaning:${i}`, type: 'meaning', kind: 'typed', prompt: `뜻 ${i}`,
  answer: `낱말${i}`, explain: '', source: 'original', easy: true,
});
const questions = Array.from({ length: 10 }, (_, i) => q(i));
const pack = { schema: 1, version: 'test', generatedAt: '', counts: {}, questions, cards: [] } as unknown as AppPack;

const due = (): QuestionStat => ({ seen: 1, correct: 0, lastAt: 0, needsReview: true, box: 1, dueDay: day, wrong: 1 });
const withGoalDone = (save: SaveData): SaveData => ({
  ...save, activity: { ...save.activity, [day]: { day, contentIds: ['a', 'b', 'c', 'd', 'e'], migratedComplete: false } },
});
const withDue = (save: SaveData, n: number): SaveData => ({
  ...save, progress: { ...save.progress, stats: Object.fromEntries(questions.slice(0, n).map(x => [x.key, due()])) },
});
const withSession = (save: SaveData): SaveData => {
  const session = createSession(questions, { mode: 'normal', day, packVersion: 'test', rulesVersion: '1' }, Date.now(), 'home-today', policyFor('normal'));
  return { ...save, activeSession: { ...session, round: { ...session.round, index: 3 } } };
};

test('resume_wins_over_goal_complete', () => {
  expect(homeTodayAction(withSession(withGoalDone(defaultSave())), pack, day, true)).toEqual({
    title: '이어 하기 · 3/10', sub: '기본 게임', params: { mode: 'resume' } });
});

test('goal_complete_offers_one_more_quick', () => {
  expect(homeTodayAction(withGoalDone(defaultSave()), pack, day, true)).toEqual({
    title: '오늘 목표 달성 ✓', sub: '가볍게 한 판 더', params: { mode: 'quick' } });
});

test('review_caps_at_three', () => {
  expect(homeTodayAction(withDue(defaultSave(), 7), pack, day, true)).toEqual({
    title: '복습 3개 시작', sub: '하트·시간 없이', params: { mode: 'review', count: '3' } });
});

test('default_is_quick_five', () => {
  expect(homeTodayAction(defaultSave(), pack, day, true)).toEqual({
    title: '가볍게 5문제', sub: '보기로 · 하트·시간 없이', params: { mode: 'quick' } });
});

test('quick_unavailable_falls_back_to_normal', () => {
  const normal = { title: '한 판 시작', sub: '10문제 · 하트 3개', params: { mode: 'normal' } };
  expect(homeTodayAction(defaultSave(), pack, day, false)).toEqual(normal);
  expect(homeTodayAction(withGoalDone(defaultSave()), pack, day, false)).toEqual(normal);
});
