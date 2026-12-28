import * as packModule from '../pack';
import { parsePack, choosePack, acceptUpdate, APP_PACK_COMPAT } from '../pack';
import { loadPack, refreshPack, type PackCache } from '../../data/pack-store';
import type { AppPack } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';

const makePack = (version = 'aaaaaaaaaaaa'): AppPack => ({
  schema: 1, version, generatedAt: '2026-11-19T00:00:00.000Z', counts: { total: 2 },
  questions: [
    { key: 'spelling:1', type: 'spelling', kind: 'choice', prompt: 'p', answer: '설거지', explain: '', choices: ['설겆이', '설거지'], source: 'original', easy: true },
    { key: 'spacing:1', type: 'spacing', kind: 'spacing', prompt: 'p', answer: '할 수', explain: '', answers: ['할 수'], syllables: ['할', '수'], source: 'blog', easy: true },
  ],
});

describe('parsePack', () => {
  test('유효한 묶음은 그대로 돌려준다', () => {
    const pack = makePack();
    expect(parsePack(pack)).toEqual(pack);
  });
  test('형식이 틀리면 null', () => {
    expect(parsePack(null)).toBeNull();
    expect(parsePack({})).toBeNull();
    expect(parsePack({ ...makePack(), schema: 2 })).toBeNull();
    const badChoice = makePack();
    badChoice.questions[0] = { ...badChoice.questions[0], answer: '없는 보기' };
    expect(parsePack(badChoice)).toBeNull();
    const badSpacing = makePack();
    delete badSpacing.questions[1].syllables;
    expect(parsePack(badSpacing)).toBeNull();
    const noSource = makePack() as any;
    delete noSource.questions[0].source;
    expect(parsePack(noSource)).toBeNull();
  });
});

describe('parsePack 안전장치', () => {
  test('저장된 판을 다시 읽을 때 거절될 문제는 묶음에서부터 받지 않는다(이어 하기 기록 보호)', () => {
    const bad = (patch: Record<string, unknown>, drop?: string) => {
      const pack = makePack() as any;
      pack.questions[0] = { ...pack.questions[0], ...patch };
      if (drop) delete pack.questions[0][drop];
      return pack;
    };
    expect(parsePack(bad({}, 'easy'))).toBeNull();
    expect(parsePack(bad({}, 'prompt'))).toBeNull();
    expect(parsePack(bad({}, 'explain'))).toBeNull();
    expect(parsePack(bad({ key: '' }))).toBeNull();
    expect(parsePack(bad({ level: 'easy' }))).toBeNull();
    expect(parsePack(bad({ hint: { chosung: 'ㄱ' } }))).toBeNull();
    expect(parsePack(bad({ synonyms: [1] }))).toBeNull();
    expect(parsePack(bad({ level: 'hard', hint: { chosung: 'ㅅㄱㅈ', syllables: 3 }, synonyms: ['설거지'] }))).not.toBeNull();
  });
  test('모르는 유형·출처, 겹치는 키는 거절', () => {
    const badType = makePack() as any; badType.questions[0].type = 'video';
    expect(parsePack(badType)).toBeNull();
    const badSource = makePack() as any; badSource.questions[0].source = 'unknown';
    expect(parsePack(badSource)).toBeNull();
    const adapted = makePack(); adapted.questions[0] = { ...adapted.questions[0], source: 'adapted' };
    expect(parsePack(adapted)).not.toBeNull();
    const dup = makePack(); dup.questions[1] = { ...dup.questions[1], key: dup.questions[0].key };
    expect(parsePack(dup)).toBeNull();
  });
  test('이 앱보다 새 앱이 필요한 묶음(minApp)은 거절', () => {
    expect(parsePack({ ...makePack(), minApp: APP_PACK_COMPAT })).not.toBeNull();
    expect(parsePack({ ...makePack(), minApp: APP_PACK_COMPAT + 1 })).toBeNull();
  });
});

const at = (version: string, generatedAt: string, n = 2): AppPack => {
  const p = makePack(version);
  const questions = Array.from({ length: n }, (_, i) => ({ ...p.questions[0], key: `spelling:${i}` }));
  return { ...p, generatedAt, questions };
};

describe('choosePack', () => {
  test('캐시가 없으면 내장', () => {
    const bundled = makePack('b');
    expect(choosePack(bundled, null)).toBe(bundled);
  });
  test('캐시가 내장보다 새것이면 캐시', () => {
    const bundled = at('b', '2026-11-19T00:00:00.000Z'), cached = at('c', '2026-11-20T00:00:00.000Z');
    expect(choosePack(bundled, cached)).toBe(cached);
  });
  test('앱 업데이트로 내장이 더 새것이면 내장', () => {
    const bundled = at('b', '2026-12-01T00:00:00.000Z'), cached = at('c', '2026-11-20T00:00:00.000Z');
    expect(choosePack(bundled, cached)).toBe(bundled);
  });
});

describe('loadPack 콜드 스타트 최적화', () => {
  afterEach(() => jest.restoreAllMocks());

  test('캐시가 없거나 내장보다 오래됐으면 런타임 전수 검사(parsePack)를 돌리지 않고 내장 묶음을 쓴다', async () => {
    const spy = jest.spyOn(packModule, 'parsePack');
    const noCache: PackCache = { read: async () => null, write: async () => {} };
    const loaded1 = await loadPack(noCache);
    expect(loaded1.questions.length).toBeGreaterThan(0);
    expect(spy).not.toHaveBeenCalled();

    const oldCache: PackCache = {
      read: async () => JSON.stringify(at('old', '2020-01-01T00:00:00.000Z')),
      write: async () => {},
    };
    const loaded2 = await loadPack(oldCache);
    expect(loaded2.version).toBe(loaded1.version);
    expect(spy).not.toHaveBeenCalled();
  });

  test('내장보다 새로운 캐시가 있으면 parsePack을 한 번만 실행해 검증한 뒤 쓴다', async () => {
    const spy = jest.spyOn(packModule, 'parsePack');
    const fresh = at('fresh', '2099-01-01T00:00:00.000Z');
    const freshCache: PackCache = { read: async () => JSON.stringify(fresh), write: async () => {} };
    const loaded = await loadPack(freshCache);
    expect(loaded).toEqual(fresh);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('acceptUpdate', () => {
  const current = at('a', '2026-11-19T00:00:00.000Z', 100);
  test('새것이고 크기가 비슷하면 받는다', () => {
    expect(acceptUpdate(current, at('b', '2026-11-20T00:00:00.000Z', 90))).toBe(true);
  });
  test('지금 것보다 오래된 묶음은 받지 않는다', () => {
    expect(acceptUpdate(current, at('b', '2026-11-18T00:00:00.000Z', 100))).toBe(false);
  });
  test('문제 수가 절반 아래로 줄면 받지 않는다(배포 실수 방지)', () => {
    expect(acceptUpdate(current, at('b', '2026-11-20T00:00:00.000Z', 49))).toBe(false);
  });
  test('웹이 shrink로 일부러 줄였다고 밝히면 받는다', () => {
    expect(acceptUpdate(current, { ...at('b', '2026-11-20T00:00:00.000Z', 49), shrink: true })).toBe(true);
  });
});

describe('refreshPack', () => {
  beforeEach(() => AsyncStorage.clear());
  const memoryCache = (): PackCache & { saved: string | null } => {
    const c = { saved: null as string | null, read: async () => c.saved, write: async (t: string) => { c.saved = t; } };
    return c;
  };
  const respond = (body: unknown) => ({ ok: true, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;

  test('네트워크 오류면 null이고 캐시는 그대로', async () => {
    const cache = memoryCache();
    const fetchFn = jest.fn(async () => { throw new Error('offline'); });
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toBeNull();
    expect(cache.saved).toBeNull();
  });
  test('같은 버전이면 pack.json을 받지 않는다', async () => {
    const cache = memoryCache();
    const fetchFn = jest.fn(async () => respond({ schema: 1, version: 'aaaaaaaaaaaa', url: 'pack.json' }));
    await expect(refreshPack(makePack('aaaaaaaaaaaa'), fetchFn, cache)).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  test('새 버전이 깨져 있으면 null이고 캐시는 그대로', async () => {
    const cache = memoryCache();
    const fetchFn = jest.fn()
      .mockResolvedValueOnce(respond({ schema: 1, version: 'bbbbbbbbbbbb', url: 'pack.json' }))
      .mockResolvedValueOnce(respond({ schema: 1, version: 'bbbbbbbbbbbb', questions: 'broken' }));
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toBeNull();
    expect(cache.saved).toBeNull();
  });
  test('version.json의 minApp이 이 앱보다 크면 pack.json을 받지 않는다', async () => {
    const cache = memoryCache();
    const fetchFn = jest.fn(async () => respond({ schema: 1, version: 'bbbbbbbbbbbb', url: 'pack.json', minApp: APP_PACK_COMPAT + 1 }));
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  test('받은 묶음이 안전 검사에 걸리면 캐시에 쓰지 않는다', async () => {
    const cache = memoryCache();
    const next = { ...makePack('bbbbbbbbbbbb'), generatedAt: '2020-01-01T00:00:00.000Z' };
    const fetchFn = jest.fn()
      .mockResolvedValueOnce(respond({ schema: 1, version: 'bbbbbbbbbbbb', url: 'pack.json' }))
      .mockResolvedValueOnce(respond(next));
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toBeNull();
    expect(cache.saved).toBeNull();
  });
  test('한 번 거절한 묶음은 다음 실행에서 다시 내려받지 않고, 다른 버전이 나오면 받는다', async () => {
    const cache = memoryCache();
    let remote = { ...makePack('bbbbbbbbbbbb'), generatedAt: '2020-01-01T00:00:00.000Z' };
    const downloads: string[] = [];
    const fetchFn = async (url: string) => {
      if (url.endsWith('version.json')) return respond({ schema: 1, version: remote.version, url: 'pack.json' });
      downloads.push(remote.version);
      return respond(remote);
    };
    await refreshPack(makePack(), fetchFn, cache);
    await refreshPack(makePack(), fetchFn, cache);
    expect(downloads).toEqual(['bbbbbbbbbbbb']);
    remote = { ...makePack('cccccccccccc'), generatedAt: '2026-11-20T00:00:00.000Z' };
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toEqual(remote);
  });
  test('내장 묶음이 바뀌면 전에 거절한 묶음도 다시 판단한다', async () => {
    const cache = memoryCache();
    const remote = { ...makePack('bbbbbbbbbbbb'), generatedAt: '2026-11-18T00:00:00.000Z' };
    const fetchFn = async (url: string) => respond(url.endsWith('version.json') ? { schema: 1, version: remote.version, url: 'pack.json' } : remote);
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toBeNull();
    await expect(refreshPack({ ...makePack('dddddddddddd'), generatedAt: '2026-11-01T00:00:00.000Z' }, fetchFn, cache)).resolves.toEqual(remote);
  });
  test('새 버전이 유효하면 캐시에 쓰고 돌려준다', async () => {
    const cache = memoryCache();
    const next = { ...makePack('bbbbbbbbbbbb'), generatedAt: '2026-11-20T00:00:00.000Z' };
    const fetchFn = jest.fn()
      .mockResolvedValueOnce(respond({ schema: 1, version: 'bbbbbbbbbbbb', url: 'pack.json' }))
      .mockResolvedValueOnce(respond(next));
    await expect(refreshPack(makePack(), fetchFn, cache)).resolves.toEqual(next);
    expect(JSON.parse(cache.saved!)).toEqual(next);
    expect(fetchFn.mock.calls[1][0]).toBe('https://woorimal-contest.co.kr/app/pack.json');
  });
  test('응답이 시간 제한을 넘기면 요청을 중단(abort)하고 null을 돌려준다', async () => {
    const cache = memoryCache();
    let capturedSignal: AbortSignal | undefined;
    const hangingFetch = jest.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => {});
    });
    await expect(refreshPack(makePack(), hangingFetch, cache, 25)).resolves.toBeNull();
    expect(capturedSignal?.aborted).toBe(true);
    expect(cache.saved).toBeNull();
  });
});

describe('parsePack: 오늘의 낱말 카드(선택 필드)', () => {
  const base = () => ({ schema: 1, version: 'v', generatedAt: '2026-11-20T00:00:00Z', questions: [
    { key: 'usage:a', type: 'usage', kind: 'choice', prompt: 'p', answer: 'x', choices: ['x', 'y'], explain: '', source: 'original', easy: true },
  ] });
  const card = { key: 'card:a', word: '겉돌다', title: 't', pos: '동사', meaning: 'm', explain: 'e', tip: 't', examples: ['예'], question: 'usage:a' };
  test('카드가 없어도, 있어도 받는다', () => {
    expect(parsePack(base())!.cards).toBeUndefined();
    expect(parsePack({ ...base(), cards: [card] })!.cards).toEqual([card]);
  });
  test('잘못된 카드만 빼고 묶음은 받는다', () => {
    const p = parsePack({ ...base(), cards: [card, { ...card, key: 'card:b', examples: [] }, null] });
    expect(p!.cards).toEqual([card]);
    expect(parsePack({ ...base(), cards: 'x' })!.cards).toEqual([]);
  });
});

describe('parsePack: 가로세로 퍼즐(선택 필드)', () => {
  const base = () => ({ schema: 1, version: 'v', generatedAt: '2026-11-20T00:00:00Z', questions: [
    { key: 'usage:a', type: 'usage', kind: 'choice', prompt: 'p', answer: 'x', choices: ['x', 'y'], explain: '', source: 'original', easy: true },
  ] });
  const board = { id: 'cw-1', level: 'easy', theme: '학교', rows: 5, cols: 5, intro: '', notes: [], entries: [
    { num: 1, dir: 'across', row: 0, col: 0, answer: '운동화', clue: 'a' },
    { num: 1, dir: 'down', row: 0, col: 0, answer: '운동장', clue: 'b' },
  ] };
  test('맞는 판은 받고, 판 밖으로 나가거나 엇갈린 글자가 다른 판은 뺀다', () => {
    const out = (b: unknown) => parsePack({ ...base(), crosswords: [b] })!.crosswords;
    expect(out(board)).toEqual([board]);
    expect(out({ ...board, entries: [{ ...board.entries[0], col: 3 }] })).toEqual([]);
    expect(out({ ...board, entries: [board.entries[0], { ...board.entries[1], answer: '가동장' }] })).toEqual([]);
    expect(out({ ...board, level: 'x' })).toEqual([]);
  });
  test('해설(notes)이 제목·내용 글자가 아닌 판은 뺀다(다 푼 뒤 화면이 멈추지 않게)', () => {
    const out = (b: unknown) => parsePack({ ...base(), crosswords: [b] })!.crosswords;
    const ok = { ...board, notes: [{ title: '운동화', text: '신' }] };
    expect(out(ok)).toEqual([ok]);
    expect(out({ ...board, notes: [null] })).toEqual([]);
    expect(out({ ...board, notes: [{ text: 1 }] })).toEqual([]);
    expect(out({ ...board, notes: [{ title: 'a' }] })).toEqual([]);
  });
});

test('내장 묶음: 카드·퍼즐이 하나도 빠지지 않고 검사를 통과한다', () => {
  const bundled = require('../../../assets/pack.json');
  const parsed = parsePack(bundled)!;
  expect(parsed.cards!.length).toBe(bundled.cards.length);
  expect(parsed.crosswords!.length).toBe(bundled.crosswords.length);
  expect(parsed.crosswords!.length).toBeGreaterThan(0);
});

test('내장 묶음: 직접 입력하는 정답에 괄호 병기가 없다(적힌 그대로 쳐야 맞는 답이 되지 않게)', () => {
  const bundled: AppPack = require('../../../assets/pack.json');
  expect(bundled.questions.filter(q => q.kind === 'typed' && /[()]/.test(q.answer)).map(q => q.key)).toEqual([]);
});
