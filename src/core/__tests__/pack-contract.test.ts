// 두 저장소 사이의 약속을 실제 데이터로 확인한다.
// 1) 묶음 계약: 웹이 만든 묶음(내장 assets/pack.json, CI에서는 사이트에 배포된 묶음도)을 앱이 그대로 받아 풀 수 있는지.
// 2) 채점 일치: 앱 grading.ts가 웹 grading.mjs·mock.mjs와 같은 답을 내는지(웹 규칙이 바뀌었는데 앱을 안 맞춘 경우를 잡는다).
// PACK_CONTRACT_FILES: 검사할 묶음 파일(쉼표 구분, 기본 assets/pack.json).
// WEB_LIB_DIR: 웹 grading.mjs·mock.mjs가 있는 폴더(기본 ../woorimal_contest/public/scripts/lib). 없으면 채점 일치는 건너뛴다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { APP_PACK_COMPAT, parsePack, validQuestion } from '../pack';
import { acceptedAnswers, getChosung, grade, gradeItem, gradeSpacing, gradeTyped, normalizeAnswer, spacingGaps } from '../grading';
import type { AppQuestion } from '../types';

const ROOT = path.resolve(__dirname, '../../..');
const packFiles: string[] = String(process.env.PACK_CONTRACT_FILES ?? 'assets/pack.json').split(',').map((f: string) => path.resolve(ROOT, f.trim()));
const WEB_LIB = path.resolve(ROOT, process.env.WEB_LIB_DIR ?? '../woorimal_contest/public/scripts/lib');
const hasWebLib = existsSync(path.join(WEB_LIB, 'grading.mjs')) && existsSync(path.join(WEB_LIB, 'mock.mjs'));

const readPack = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

// 정답을 그대로 넣었을 때의 입력: 띄어쓰기는 정답 문장의 띄운 자리, 나머지는 정답 글자.
const correctInput = (q: AppQuestion) => (q.kind === 'spacing' ? spacingGaps(q.answer).gaps : q.answer);

describe.each(packFiles)('묶음 계약: %s', (file: string) => {
  const raw = readPack(file);

  test('앱이 묶음을 받는다(parsePack)', () => {
    const bad = raw.questions.filter((q: unknown) => !validQuestion(q)).map((q: any) => q?.key).slice(0, 10);
    expect(bad).toEqual([]);
    expect(parsePack(raw)).not.toBeNull();
  });

  test('묶음이 요구하는 앱 수준이 이 앱보다 높지 않다', () => {
    expect(raw.minApp ?? 1).toBeLessThanOrEqual(APP_PACK_COMPAT);
  });

  test('모든 문제가 정답을 넣으면 맞게 채점된다', () => {
    const wrong = (raw.questions as AppQuestion[]).filter(q => !grade(q, correctInput(q)).correct).map(q => q.key);
    expect(wrong.slice(0, 10)).toEqual([]);
  });

  test('카드·퍼즐이 앱 검사에서 빠지지 않는다', () => {
    const parsed = parsePack(raw)!;
    expect(parsed.cards?.length ?? 0).toBe(raw.cards?.length ?? 0);
    expect(parsed.crosswords?.length ?? 0).toBe(raw.crosswords?.length ?? 0);
  });
});

// 웹 채점 모듈을 실제 Node로 돌려 결과를 받는다(웹 모듈은 ESM .mjs라 jest 변환 없이 자식 프로세스에서 가져온다).
const WEB_RUNNER = `
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const dir = process.argv[1];
const g = await import(pathToFileURL(dir + '/grading.mjs').href);
const m = await import(pathToFileURL(dir + '/mock.mjs').href);
const cases = JSON.parse(readFileSync(0, 'utf8'));
const run = { getChosung: g.getChosung, normalizeAnswer: g.normalizeAnswer, gradeTyped: g.gradeTyped, spacingGaps: g.spacingGaps,
  gradeSpacing: g.gradeSpacing, acceptedAnswers: m.acceptedAnswers, gradeItem: m.gradeItem };
process.stdout.write(JSON.stringify(cases.map(([fn, args]) => run[fn](...args))));
`;
const APP: Record<string, (...args: any[]) => unknown> = {
  getChosung, normalizeAnswer, gradeTyped, spacingGaps, gradeSpacing, acceptedAnswers,
  gradeItem: (item: AppQuestion, input: string | boolean[]) => gradeItem(item, input)
};

type Case = [string, unknown[]];
function casesFor(questions: AppQuestion[]): Case[] {
  const cases: Case[] = [
    ['normalizeAnswer', ['  가 늘 다 ']], ['normalizeAnswer', ['가늘다'.normalize('NFD')]], ['gradeTyped', ['', '가늘다', []]],
    ['gradeTyped', ['굵다', '가늘다', ['굵다']]], ['acceptedAnswers', ['①오똑하다 -> 오뚝하다']], ['acceptedAnswers', ['간(肝)']],
    ['gradeItem', [{ kind: 'typed', answer: '③, ④' }, '4, 3']], ['gradeItem', [{ kind: 'typed', answer: '백수 / 까치발' }, '백수까치발']]
  ];
  for (const q of questions) {
    cases.push(['getChosung', [q.answer]]);
    if (q.kind === 'typed') {
      for (const input of [q.answer, ` ${q.answer} `, q.answer.normalize('NFD'), q.synonyms?.[0] ?? '']) cases.push(['gradeTyped', [input, q.answer, q.synonyms ?? []]]);
      if (q.type === 'broadcast') {
        cases.push(['acceptedAnswers', [q.answer]]);
        cases.push(['gradeItem', [{ kind: q.kind, answer: q.answer }, q.answer]]);
      }
    }
    if (q.kind === 'spacing') {
      const { gaps } = spacingGaps(q.answer);
      cases.push(['spacingGaps', [q.answer]], ['gradeSpacing', [gaps, q.answers ?? []]], ['gradeSpacing', [gaps.map(g => !g), q.answers ?? []]]);
    }
  }
  return cases;
}

(hasWebLib ? describe : describe.skip)(`채점 일치: 앱 grading.ts = 웹 ${WEB_LIB}`, () => {
  test.each(packFiles)('%s의 문제로 두 채점 결과가 같다', (file: string) => {
    const cases = casesFor(readPack(file).questions);
    const web = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', WEB_RUNNER, WEB_LIB], { input: JSON.stringify(cases), maxBuffer: 256 * 1024 * 1024 }).toString('utf8'));
    const app = cases.map(([fn, args]) => JSON.parse(JSON.stringify(APP[fn](...args))));
    const diff = cases.map((c, i) => ({ c, web: web[i], app: app[i] })).filter(d => JSON.stringify(d.web) !== JSON.stringify(d.app));
    expect(diff.slice(0, 5)).toEqual([]);
  });
});
