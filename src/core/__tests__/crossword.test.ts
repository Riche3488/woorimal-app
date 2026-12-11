import {
  boardChosung, boardLetters, buildGrid, CROSSWORD_GRAINS, CROSSWORD_HINT_GRAINS, entryCells, entryPattern, isComplete, CHANCE_BONUS_MAX, chanceCount, earnChance, spendChance, showChosung, solveEntry, emptyCrossword, boardSig, boardProgress,
} from '../crossword';
import type { AppCrossword } from '../types';

// 운동화(가로, 0행 2열부터) × 운동장(세로, 같은 칸에서) × 장화(가로, 2행 2열부터: 운동장의 '장'에서)
const board: AppCrossword = {
  id: 'cw-023', level: 'easy', theme: '학교', rows: 5, cols: 6, intro: '풀어 보세요', notes: [],
  entries: [
    { num: 1, dir: 'across', row: 0, col: 2, answer: '운동화', clue: '신는 신' },
    { num: 1, dir: 'down', row: 0, col: 2, answer: '운동장', clue: '넓은 마당' },
    { num: 2, dir: 'across', row: 2, col: 2, answer: '장화', clue: '목이 긴 신' },
  ],
};

test('entryCells·buildGrid: 칸 좌표와 번호, 칸마다 가로·세로 낱말', () => {
  expect(entryCells(board.entries[1])).toEqual([[0, 2], [1, 2], [2, 2]]);
  const g = buildGrid(board);
  expect(g.cells[0][2]).toEqual({ answer: '운', across: 0, down: 1, num: 1 });
  expect(g.cells[2][3]).toEqual({ answer: '화', across: 2 });
  expect(g.cells[1][3]).toBeNull();
});

test('solveEntry: 맞으면 그 낱말을 풀고 낱알을 준다. 틀리거나 이미 푼 낱말은 그대로', () => {
  const p0 = emptyCrossword();
  const wrong = solveEntry(board, p0, 0, '운동장');
  expect(wrong).toEqual({ progress: p0, correct: false, grains: 0 });
  const right = solveEntry(board, p0, 0, ' 운 동화 ');
  expect(right.correct).toBe(true);
  expect(right.grains).toBe(CROSSWORD_GRAINS);
  expect(right.progress.solved).toEqual([0]);
  expect(solveEntry(board, right.progress, 0, '운동화').grains).toBe(0);
});

test('boardLetters·entryPattern: 푼 낱말과 보여 준 글자가 판에 채워지고, 엇갈리는 낱말의 칸은 힌트가 된다', () => {
  const p = solveEntry(board, emptyCrossword(), 1, '운동장').progress;
  const letters = boardLetters(board, p);
  expect(letters).toEqual({ '0,2': '운', '1,2': '동', '2,2': '장' });
  expect(entryPattern(board, 0, letters)).toBe('운○○');
  expect(entryPattern(board, 2, letters)).toBe('장○');
});

test('찬스: 하루 한 번 몫 + 판을 다 풀어 모은 덤. 쓸 때는 오늘 몫부터', () => {
  const today = '2026-11-21';
  let c = { day: null, bonus: 0 } as { day: string | null; bonus: number };
  expect(chanceCount(c, today)).toBe(1);
  c = spendChance(c, today);
  expect(c).toEqual({ day: today, bonus: 0 });
  expect(chanceCount(c, today)).toBe(0);
  expect(spendChance(c, today)).toBe(c); // 남은 찬스 없음
  c = earnChance(c);
  expect(chanceCount(c, today)).toBe(1);
  expect(chanceCount(c, '2026-11-22')).toBe(2); // 다음 날엔 오늘 몫이 다시 생긴다
  c = spendChance(c, today);
  expect(c).toEqual({ day: today, bonus: 0 });
});

test('찬스: 덤은 최대 3개까지만 모인다', () => {
  expect(CHANCE_BONUS_MAX).toBe(3);
  let c = { day: null, bonus: 0 } as { day: string | null; bonus: number };
  for (let k = 0; k < 5; k++) c = earnChance(c);
  expect(c.bonus).toBe(3);
  expect(earnChance(c)).toBe(c);
});

test('isComplete: 모든 낱말을 풀면 끝', () => {
  let p = emptyCrossword();
  for (const [i, a] of [[0, '운동화'], [1, '운동장']] as const) p = solveEntry(board, p, i, a).progress;
  expect(isComplete(board, p)).toBe(false);
  p = solveEntry(board, p, 2, '장화').progress;
  expect(isComplete(board, p)).toBe(true);
});

test('showChosung: 그 낱말의 빈칸에 초성을 보여 주고, 초성을 본 낱말은 맞혀도 낱알이 줄어든다', () => {
  const p0 = solveEntry(board, emptyCrossword(), 1, '운동장').progress;
  const p = showChosung(board, p0, 0);
  expect(p.chosung).toEqual([0]);
  expect(p.helps).toBe(1);
  expect(showChosung(board, p, 0)).toBe(p); // 이미 본 낱말
  expect(showChosung(board, p, 1)).toBe(p); // 이미 푼 낱말
  const letters = boardLetters(board, p);
  expect(entryPattern(board, 0, letters, p)).toBe('운ㄷㅎ');
  expect(entryPattern(board, 2, letters, p)).toBe('장○');
  expect(boardChosung(board, p)).toEqual({ '0,3': 'ㄷ', '0,4': 'ㅎ' });
  const r = solveEntry(board, p, 0, '운동화');
  expect(r.grains).toBe(CROSSWORD_HINT_GRAINS);
  expect(CROSSWORD_HINT_GRAINS).toBeLessThan(CROSSWORD_GRAINS);
  expect(boardChosung(board, r.progress)).toEqual({});
});

test('showChosung: 예전에 저장된 진행(chosung 없음)도 그대로 쓴다', () => {
  const old = { solved: [], revealed: {}, helps: 0 };
  expect(entryPattern(board, 0, {}, old)).toBe('○○○');
  expect(solveEntry(board, old, 0, '운동화').grains).toBe(CROSSWORD_GRAINS);
  expect(showChosung(board, old, 2).chosung).toEqual([2]);
});

test('boardProgress: 같은 id라도 낱말이 바뀐 판이면 예전 진행을 쓰지 않는다', () => {
  const saved = { solved: [0, 1], revealed: {}, helps: 0, sig: boardSig(board) };
  expect(boardProgress(saved, board)).toBe(saved);
  const regenerated: AppCrossword = { ...board, entries: [{ ...board.entries[0], answer: '운동복' }, ...board.entries.slice(1)] };
  expect(boardSig(regenerated)).not.toBe(boardSig(board));
  expect(boardProgress(saved, regenerated)).toEqual(emptyCrossword());
  expect(boardProgress(undefined, board)).toEqual(emptyCrossword());
});

test('boardProgress: 지문이 없는 예전 기록은 지금 판의 것으로 받아들인다', () => {
  const legacy = { solved: [0], revealed: {}, helps: 0 };
  expect(boardProgress(legacy, board)).toBe(legacy);
});
