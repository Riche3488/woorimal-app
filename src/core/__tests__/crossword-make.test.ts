import { seededRng } from '../challenge';
import { buildGrid, entryCells } from '../crossword';
import { canMakeCrossword, makeCrossword, MAKE_SIZE, puzzlePool } from '../crossword-make';
import { validCrossword } from '../pack';
import type { AppCrossword, AppQuestion } from '../types';

const pack = require('../../../assets/pack.json');
const questions: AppQuestion[] = pack.questions;

// 겹친 칸이 아닌데 옆 칸이 붙으면 엉뚱한 낱말이 생긴다: 가로로 붙은 두 칸은 같은 가로 낱말, 세로도 마찬가지여야 한다.
function noStrayWords(b: AppCrossword) {
  const { cells } = buildGrid(b);
  for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
    const g = cells[r][c];
    if (!g) continue;
    const right = cells[r][c + 1];
    if (right) expect(right.across !== undefined && right.across === g.across).toBe(true);
    const below = cells[r + 1]?.[c];
    if (below) expect(below.down !== undefined && below.down === g.down).toBe(true);
  }
}

// 모든 낱말이 엇갈림으로 이어져 한 덩어리여야 한다.
function connected(b: AppCrossword) {
  const { cells } = buildGrid(b);
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    const i = stack.pop()!;
    for (const [r, c] of entryCells(b.entries[i])) {
      for (const j of [cells[r][c]?.across, cells[r][c]?.down]) {
        if (j !== undefined && !seen.has(j)) { seen.add(j); stack.push(j); }
      }
    }
  }
  expect(seen.size).toBe(b.entries.length);
}

test('puzzlePool: 뜻 문제 중 한글 2~5글자 낱말만, 난이도별로, 같은 낱말은 하나', () => {
  const easy = puzzlePool(questions, 'easy');
  const normal = puzzlePool(questions, 'normal');
  expect(easy.length).toBeGreaterThan(300);
  expect(normal.length).toBeGreaterThan(300);
  for (const w of [...easy, ...normal]) {
    expect(w.answer).toMatch(/^[가-힣]{2,5}$/);
    expect(w.clue.includes(w.answer)).toBe(false);
  }
  expect(new Set(easy.map(w => w.answer)).size).toBe(easy.length);
  const easyKeys = new Set(questions.filter(q => q.easy).map(q => q.key));
  expect(easy.every(w => easyKeys.has(w.key))).toBe(true);
  expect(normal.some(w => easyKeys.has(w.key))).toBe(false);
});

test.each(['easy', 'normal'] as const)('makeCrossword(%s): 묶음 검사를 통과하고, 낱말이 이어지며 엉뚱한 낱말이 없다', level => {
  for (let n = 1; n <= 15; n++) {
    const b = makeCrossword(questions, { level, id: `made-${n}`, num: n, rng: seededRng(`t:${level}:${n}`) });
    expect(b).not.toBeNull();
    const board = b!;
    expect(validCrossword(board)).toBe(true);
    expect(board.rows).toBeLessThanOrEqual(MAKE_SIZE);
    expect(board.cols).toBeLessThanOrEqual(MAKE_SIZE);
    expect(board.entries.length).toBeGreaterThanOrEqual(8);
    expect(new Set(board.entries.map(e => e.answer)).size).toBe(board.entries.length);
    expect(board.level).toBe(level);
    noStrayWords(board);
    connected(board);
  }
});

test('makeCrossword: 힌트는 그 문제의 뜻풀이, 번호는 위→아래·왼→오른 순서', () => {
  const b = makeCrossword(questions, { level: 'easy', id: 'made-1', num: 1, rng: seededRng('clue') })!;
  const byAnswer = new Map(puzzlePool(questions, 'easy').map(w => [w.answer, w.clue]));
  for (const e of b.entries) expect(e.clue).toBe(byAnswer.get(e.answer));
  const starts = [...new Map(b.entries.map(e => [`${e.row},${e.col}`, e])).values()].sort((x, y) => x.row - y.row || x.col - y.col);
  expect(starts.map(e => e.num)).toEqual(starts.map((_, i) => i + 1));
});

test('makeCrossword: 같은 씨앗이면 같은 판, 피할 낱말은 되도록 쓰지 않는다', () => {
  const a = makeCrossword(questions, { level: 'normal', id: 'x', num: 1, rng: seededRng('same') });
  const b = makeCrossword(questions, { level: 'normal', id: 'x', num: 1, rng: seededRng('same') });
  expect(a).toEqual(b);
  const avoid = new Set(a!.entries.map(e => e.answer));
  const c = makeCrossword(questions, { level: 'normal', id: 'y', num: 2, rng: seededRng('same'), avoid })!;
  expect(c.entries.some(e => avoid.has(e.answer))).toBe(false);
});

test('makeCrossword: 낱말이 모자라면 null', () => {
  expect(makeCrossword(questions.slice(0, 3), { level: 'easy', id: 'z', num: 1, rng: seededRng('z') })).toBeNull();
});

const hardBoards = (pack.crosswords as AppCrossword[]).filter(b => b.level === 'hard');

test('puzzlePool hard: 묶음 어려움 판의 낱말·힌트만, 2~5글자, 같은 낱말은 하나', () => {
  const dup = { ...hardBoards[0], id: 'cw-dup' }; // 같은 낱말이 두 판에
  const pool = puzzlePool(questions, 'hard', [...hardBoards, dup]);
  const answers = pool.map(w => w.answer);
  expect(pool.length).toBeGreaterThan(0);
  expect(new Set(answers).size).toBe(answers.length);
  expect(pool.every(w => /^[가-힣]{2,5}$/.test(w.answer) && !w.clue.includes(w.answer))).toBe(true);
  const e = hardBoards[0].entries.find(x => /^[가-힣]{2,5}$/.test(x.answer))!;
  expect(pool).toContainEqual({ key: `${hardBoards[0].id}:${e.answer}`, answer: e.answer, clue: e.clue });
  expect(puzzlePool(questions, 'hard', (pack.crosswords as AppCrossword[]).filter(b => b.level !== 'hard'))).toEqual([]);
  expect(puzzlePool(questions, 'hard')).toEqual([]);
});

test('canMakeCrossword: 어려움 풀이 8개 미만이면 false', () => {
  expect(canMakeCrossword(questions, 'hard', hardBoards)).toBe(true);
  expect(canMakeCrossword(questions, 'hard', [])).toBe(false);
  const tiny = { ...hardBoards[0], entries: hardBoards[0].entries.slice(0, 7) };
  expect(canMakeCrossword(questions, 'hard', [tiny])).toBe(false);
  expect(canMakeCrossword(questions, 'normal')).toBe(true);
});

test('makeCrossword hard: 어려움 판 낱말로 9×9 안에 이어진 판, level hard', () => {
  const pool = new Set(hardBoards.flatMap(b => b.entries.map(e => e.answer)));
  for (let n = 1; n <= 5; n++) {
    const b = makeCrossword(questions, { level: 'hard', id: `made-${n}`, num: n, rng: seededRng(`hard:${n}`), crosswords: hardBoards })!;
    expect(b).not.toBeNull();
    expect(b.level).toBe('hard');
    expect(b.entries.length).toBeGreaterThanOrEqual(8);
    expect(b.entries.every(e => pool.has(e.answer))).toBe(true);
    expect(b.rows).toBeLessThanOrEqual(MAKE_SIZE);
    expect(b.cols).toBeLessThanOrEqual(MAKE_SIZE);
    expect(validCrossword(b)).toBe(true);
    noStrayWords(b); connected(b);
  }
});

test('makeCrossword: 한 낱말의 힌트에 같은 판 다른 낱말의 답이 들어가지 않는다(답이 드러나지 않게)', () => {
  // 어려움 판에는 고름 힌트에 저고리가 들어 있는 짝처럼 서로를 가리키는 힌트가 있다.
  // 한 번 만든 판의 첫 낱말 A를 다른 모든 힌트가 가리키게 바꿔 같은 씨앗으로 다시 만들면, 막지 않을 때 반드시 드러난다.
  for (let n = 1; n <= 5; n++) {
    const first = makeCrossword(questions, { level: 'hard', id: 'made-1', num: 1, rng: seededRng(`leak:${n}`), crosswords: hardBoards })!;
    const a = first.entries[0].answer;
    const leaky = hardBoards.map(b => ({ ...b, entries: b.entries.map(e => e.answer === a ? e : { ...e, clue: `${a}와 함께 쓰는 ${e.clue}` }) }));
    const b = makeCrossword(questions, { level: 'hard', id: 'made-1', num: 1, rng: seededRng(`leak:${n}`), crosswords: leaky });
    expect(b).not.toBeNull();
    for (const e of b!.entries) for (const o of b!.entries) {
      if (e !== o) expect(e.clue.includes(o.answer)).toBe(false);
    }
  }
});

test('canMakeCrossword: 낱말이 8개 넘어도 서로 엇갈리지 않아 판을 못 만들면 false', () => {
  const words = ['가나', '다라', '마바', '사아', '자차', '카타', '파하', '거너', '더러', '머버', '서어', '저처'];
  const board: AppCrossword = { ...hardBoards[0], id: 'cw-x', entries: words.map((w, i) => ({ num: i + 1, dir: 'across' as const, row: i, col: 0, answer: w, clue: `${i}번 힌트` })) };
  expect(puzzlePool(questions, 'hard', [board]).length).toBe(12);
  expect(canMakeCrossword(questions, 'hard', [board])).toBe(false);
});
