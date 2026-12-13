// 단계 겨루기: 5단계 × 2문제. 1 첫소리 → 2 뜻 보고 낱말 → 3 맞춤법 → 4 속담 빈칸 → 5 띄어쓰기.
// 판 엔진은 그대로 쓰고(하트 3 = 3번 틀리면 끝), 단계는 문제 번호로 계산한다.
import { answerId } from './picker';
import type { Progress } from './progress';
import type { AppQuestion, QuestionType } from './types';

export const STAGE_TYPES: QuestionType[] = ['chosung', 'meaning', 'spelling', 'proverb', 'spacing'];
export const STAGE_SIZE = 2;
const EASY_STAGES = 2; // 1·2단계는 쉬운 문제, 그 뒤는 어려운 문제를 먼저

export const stageOf = (index: number): number => Math.floor(index / STAGE_SIZE) + 1;

type Rng = () => number;
function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 단계 순서대로 유형마다 2문제. 안 본 문제 → 오래전에 본 문제, 그 안에서 단계에 맞는 난이도를 먼저.
// 한 유형이라도 못 채우면 빈 배열(홈에서 카드를 숨긴다).
export function pickStageRound(questions: AppQuestion[], progress: Progress, { rng = Math.random }: { rng?: Rng; now?: number } = {}): AppQuestion[] {
  const taken = new Set<string>();
  const out: AppQuestion[] = [];
  STAGE_TYPES.forEach((type, s) => {
    const pool = questions.filter(q => q.type === type);
    const unseen = shuffle(pool.filter(q => !progress.stats[q.key]?.seen), rng);
    const seen = pool.filter(q => progress.stats[q.key]?.seen).sort((a, b) => progress.stats[a.key].lastAt - progress.stats[b.key].lastAt);
    const wantEasy = s < EASY_STAGES;
    const ordered = [...unseen, ...seen].sort((a, b) => Number(a.easy !== wantEasy) - Number(b.easy !== wantEasy));
    let got = 0;
    for (const q of ordered) {
      if (got === STAGE_SIZE) break;
      const id = answerId(q);
      if (taken.has(id)) continue;
      taken.add(id);
      out.push(q.choices ? { ...q, choices: shuffle(q.choices, rng) } : { ...q });
      got++;
    }
  });
  return out.length === STAGE_TYPES.length * STAGE_SIZE ? out : [];
}

export type StageSummary = { reached: number; cleared: boolean; marks: boolean[][] };

// 결과 화면용: 어디까지 갔는지, 완주했는지, 단계별 정답 여부.
export function stageSummary(results: { correct: boolean }[], total: number): StageSummary {
  const marks: boolean[][] = [];
  results.forEach((r, i) => {
    const s = stageOf(i) - 1;
    (marks[s] ??= []).push(r.correct);
  });
  const wrong = results.filter(r => !r.correct).length;
  return {
    reached: results.length ? stageOf(results.length - 1) : 1,
    cleared: total > 0 && results.length === total && wrong < 3,
    marks
  };
}

// 홈 카드용: 문제 순서·진행 기록과 상관없이 판을 시작할 수 있는가.
// 앞 단계들이 가져갈 수 있는 정답은 많아야 8개이므로, 유형마다 서로 다른 정답이 10개면 어떤 순서로도 2문제를 채운다.
export function stagesPlayable(questions: AppQuestion[]): boolean {
  const need = STAGE_SIZE * STAGE_TYPES.length;
  return STAGE_TYPES.every(type => new Set(questions.filter(q => q.type === type).map(answerId)).size >= need);
}
