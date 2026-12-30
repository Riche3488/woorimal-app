// 단계 겨루기: 15단계 20문제. 첫소리 → 뜻 보고 낱말 → 맞춤법 → 속담 빈칸 → 띄어쓰기를 세 바퀴 돈다.
// 판 엔진은 그대로 쓰고(하트 3 = 3번 틀리면 끝), 단계는 문제 번호로 계산한다.
import { PLAY_STORE_URL } from './app-info';
import { answerId, basicQuestions } from './picker';
import type { Progress } from './progress';
import type { AppQuestion, QuestionType } from './types';

export const STAGE_TYPES: QuestionType[] = ['chosung', 'meaning', 'spelling', 'proverb', 'spacing'];
// 바퀴마다 단계 하나에 낼 문제의 난이도(true = 쉬움). 1~5단계 쉬움, 6~10단계 섞음, 11~15단계 어려움.
const LAPS = [[true], [true, false], [false]];
const SLOTS = LAPS.flatMap((levels, lap) => STAGE_TYPES.flatMap((type, i) =>
  levels.map(easy => ({ type, easy, stage: lap * STAGE_TYPES.length + i + 1, last: lap === LAPS.length - 1 }))));
export const STAGE_COUNT = LAPS.length * STAGE_TYPES.length;
export const STAGE_QUESTIONS = SLOTS.length;
export const STAGE_LABEL = `${STAGE_COUNT}단계 ${STAGE_QUESTIONS}문제 · 3번 틀리면 끝`;

// 2026-12-23 전에 시작한 판: 5단계 × 2문제. 저장된 판과 최근 결과를 그때 규칙으로 보여 준다.
const LEGACY_QUESTIONS = 10;

// 문제 번호(0부터)의 단계. total은 그 판의 전체 문제 수.
export const stageOf = (index: number, total: number): number =>
  total === LEGACY_QUESTIONS ? Math.floor(index / 2) + 1 : SLOTS[Math.min(index, SLOTS.length - 1)].stage;

type Rng = () => number;
function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 단계 순서대로 문제를 고른다. 단계에 맞는 난이도 → 안 본 문제 → 오래전에 본 문제 순.
// 긴 띄어쓰기 글은 마지막 바퀴에서만 낸다. 한 자리라도 못 채우면 빈 배열(홈에서 카드를 숨긴다).
export function pickStageRound(questions: AppQuestion[], progress: Progress, { rng = Math.random }: { rng?: Rng; now?: number } = {}): AppQuestion[] {
  const pools = (list: AppQuestion[]) => new Map(STAGE_TYPES.map(type => {
    const pool = list.filter(q => q.type === type);
    const unseen = shuffle(pool.filter(q => !progress.stats[q.key]?.seen), rng);
    const seen = pool.filter(q => progress.stats[q.key]?.seen).sort((a, b) => progress.stats[a.key].lastAt - progress.stats[b.key].lastAt);
    return [type, [...unseen, ...seen]] as const;
  }));
  const basic = pools(basicQuestions(questions));
  const all = pools(questions);
  const taken = new Set<string>();
  const out: AppQuestion[] = [];
  for (const { type, easy, last } of SLOTS) {
    const free = (last ? all : basic).get(type)!.filter(q => !taken.has(answerId(q)));
    const q = free.find(x => x.easy === easy) ?? free[0];
    if (!q) return [];
    taken.add(answerId(q));
    out.push(q.choices ? { ...q, choices: shuffle(q.choices, rng) } : { ...q });
  }
  return out;
}

export type StageSummary = { reached: number; total: number; cleared: boolean; marks: boolean[][] };

// 결과 화면용: 어디까지 갔는지, 완주했는지, 단계별 정답 여부.
export function stageSummary(results: { correct: boolean }[], total: number): StageSummary {
  const marks: boolean[][] = [];
  results.forEach((r, i) => {
    const s = stageOf(i, total) - 1;
    (marks[s] ??= []).push(r.correct);
  });
  const wrong = results.filter(r => !r.correct).length;
  return {
    reached: results.length ? stageOf(results.length - 1, total) : 1,
    total: stageOf(total - 1, total),
    cleared: total > 0 && results.length === total && wrong < 3,
    marks
  };
}

export function stageMarksText(marks: StageSummary['marks']): string {
  return marks.map((stage, i) => {
    const separator = i === 0 ? '' : i % 5 === 0 ? '\n' : '  ';
    return `${separator}${i + 1}\u00a0${stage.map(ok => ok ? '○' : '✕').join('')}`;
  }).join('');
}

export function stageShareText({ reached, total, cleared, marks }: StageSummary): string {
  const played = marks.flat();
  const status = cleared ? `${total}단계 완주!` : `${total}단계 중 ${reached}단계에서 멈췄어요`;
  return [
    '우리말 곳간 단계 겨루기',
    `${status} · 정답 ${played.filter(Boolean).length}/${played.length}`,
    stageMarksText(marks),
    PLAY_STORE_URL,
  ].join('\n');
}

// 홈 카드용: 문제 순서·진행 기록과 상관없이 판을 시작할 수 있는가.
// 한 판의 정답은 20개이므로, 유형마다 서로 다른 정답이 20개면(긴 글 빼고) 어떤 순서로도 자리를 채운다.
export function stagesPlayable(questions: AppQuestion[]): boolean {
  const basic = basicQuestions(questions);
  return STAGE_TYPES.every(type => new Set(basic.filter(q => q.type === type).map(answerId)).size >= STAGE_QUESTIONS);
}
