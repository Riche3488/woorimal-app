// 문제 묶음: 앱에 내장한 assets/pack.json과, 내려받아 둔 최신 묶음(문서 폴더) 중 하나를 쓴다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { APP_PACK_COMPAT, PACK_BASE_URL, acceptUpdate, choosePack, parsePack } from '../core/pack';
import type { AppPack } from '../core/types';

export type PackCache = { read(): Promise<string | null>; write(text: string): Promise<void> };

type FetchFn = (url: string) => Promise<Response>;
const WEB_CACHE_KEY = 'woorimal.pack.v1';
// 받아 보니 쓸 수 없던(지금 것보다 오래됐거나 문제 수가 크게 준) 묶음. 앱을 켤 때마다 같은 묶음을 다시 받지 않게 적어 둔다.
// 판단은 지금 묶음에 달렸으므로 두 버전을 함께 적는다: 앱 업데이트로 내장 묶음이 바뀌면 다시 판단한다.
const REJECTED_KEY = 'woorimal.pack.rejected.v1';

// 임시 파일에 다 쓴 뒤 이름을 바꿔, 쓰다 끊겨도 기존 캐시가 깨지지 않게 한다.
export const fileCache: PackCache = {
  async read() {
    if (Platform.OS === 'web') return AsyncStorage.getItem(WEB_CACHE_KEY);
    const { File, Paths }: typeof import('expo-file-system') = require('expo-file-system');
    const file = new File(Paths.document, 'pack.json');
    return file.exists ? file.text() : null;
  },
  async write(text) {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(WEB_CACHE_KEY, text);
      return;
    }
    const { File, Paths }: typeof import('expo-file-system') = require('expo-file-system');
    const tmp = new File(Paths.document, 'pack.json.tmp');
    if (tmp.exists) tmp.delete();
    tmp.create();
    await tmp.write(text);
    const target = new File(Paths.document, 'pack.json');
    if (target.exists) target.delete();
    await tmp.move(target);
  },
};

export async function loadPack(cache: PackCache = fileCache): Promise<AppPack> {
  const bundled = parsePack(require('../../assets/pack.json'));
  if (!bundled) throw new Error('내장 문제 묶음(assets/pack.json)이 올바르지 않습니다');
  let cached: AppPack | null = null;
  try {
    const text = await cache.read();
    cached = text ? parsePack(JSON.parse(text)) : null;
  } catch {
    cached = null;
  }
  return choosePack(bundled, cached);
}

export async function refreshPack(current: AppPack, fetchFn: FetchFn = fetch, cache: PackCache = fileCache): Promise<AppPack | null> {
  try {
    const head = await fetchFn(`${PACK_BASE_URL}version.json`);
    if (!head.ok) return null;
    const info = await head.json();
    if (info?.schema !== 1 || typeof info.version !== 'string' || info.version === current.version) return null;
    if (typeof info.minApp === 'number' && info.minApp > APP_PACK_COMPAT) return null;
    const pair = `${current.version}:${info.version}`;
    if (await AsyncStorage.getItem(REJECTED_KEY) === pair) return null;
    const res = await fetchFn(`${PACK_BASE_URL}pack.json`);
    if (!res.ok) return null;
    const text = await res.text();
    const next = parsePack(JSON.parse(text));
    if (!next) return null;
    if (!acceptUpdate(current, next)) {
      // 배포가 막 바뀌는 중이면 version.json과 다른 묶음이 올 수 있다. 그때는 적지 않고 다음에 다시 본다.
      if (next.version === info.version) await AsyncStorage.setItem(REJECTED_KEY, pair);
      return null;
    }
    await cache.write(text);
    return next;
  } catch {
    return null;
  }
}
