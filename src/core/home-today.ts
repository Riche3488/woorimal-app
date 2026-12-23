// 홈 '오늘' 카드의 지금 할 일 버튼: nextLearningAction의 판단을 버튼 글씨와 이동 파라미터로 바꾼다.
import { nextLearningAction } from './goals';
import { BASIC_ROUND_SIZE } from './round';
import type { RoundMode } from './session';
import type { AppPack } from './types';
import type { SaveData } from '../data/save';

export type HomeTodayAction = {
  title: string;
  sub: string;
  params: { mode: 'resume' | 'review' | 'quick' | 'normal'; count?: string };
};

export const MODE_NAMES: Record<RoundMode, string> = {
  normal: '기본 게임', review: '복습', starred: '담은 문제', practice: '유형 연습', challenge: '오늘의 문제', quick: '가볍게', stages: '단계 겨루기',
};

const NORMAL: HomeTodayAction = { title: '한 판 시작', sub: `${BASIC_ROUND_SIZE}문제 · 끝까지`, params: { mode: 'normal' } };

export function homeTodayAction(save: SaveData, pack: AppPack, day: string, quickAvailable: boolean): HomeTodayAction {
  const next = nextLearningAction(save, pack, day);
  const session = save.activeSession;
  if (next.resumeSessionId && session) return {
    title: `이어 하기 · ${session.round.index}/${session.round.questions.length}`,
    sub: MODE_NAMES[session.context.mode],
    params: { mode: 'resume' },
  };
  if (next.mode === 'review') return { title: `복습 ${next.count}개 시작`, sub: '하트·시간 없이', params: { mode: 'review', count: String(next.count) } };
  if (!quickAvailable) return NORMAL;
  if (next.target === 'home') return { title: '오늘 목표 달성 ✓', sub: '가볍게 한 판 더', params: { mode: 'quick' } };
  return { title: '가볍게 5문제', sub: '보기로 · 하트·시간 없이', params: { mode: 'quick' } };
}
