// 문제 제보를 웹과 같은 Firestore(reports)에 바로 쓴다. 앱이 서버에 쓰는 유일한 곳이다.
// 로그인 대신 제보할 때만 Firebase 익명 식별자를 만들고, 하루 상한을 세려고 기기에 이어 둔다.
// Firebase SDK를 넣지 않고 REST로 보낸다. 쓰기 꼴은 웹 config/firebase/firestore.rules의 validReport·validLimit가 정한다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nextReportLimit, type ReportInput, type ReportLimit } from '../core/report';

export const REPORT_AUTH_KEY = 'woorimal.report.auth.v1';
export const REPORT_UID_KEY = 'woorimal.report.uid.v1';
// 웹 사이트에도 공개된 클라이언트 설정값이다(비밀 아님). 권한은 Firestore 규칙이 지킨다.
const API_KEY = 'AIzaSyAN1Irut0heKuufOLrLVyaxnV16XSwvgYk';
const DOCS = 'projects/woorimal-5c39c/databases/(default)/documents';
const FIRESTORE = 'https://firestore.googleapis.com/v1/';
const TIMEOUT_MS = 15_000;

export type ReportErrorCode = 'offline' | 'interval' | 'daily' | 'failed';
export class ReportError extends Error {
  constructor(readonly code: ReportErrorCode, readonly waitSeconds?: number) {
    super(`report/${code}`);
  }
}
type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

async function request(fetchFn: FetchFn, url: string, init: RequestInit = {}): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await fetchFn(url, { ...init, signal: abort.signal });
  } catch {
    throw new ReportError('offline');
  } finally {
    clearTimeout(timer);
  }
}

const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

async function signIn(fetchFn: FetchFn): Promise<{ uid: string; idToken: string }> {
  const saved = await AsyncStorage.getItem(REPORT_AUTH_KEY).catch(() => null);
  if (saved) {
    const res = await request(fetchFn, `https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(saved)}`,
    });
    if (res.ok) {
      const d = await res.json();
      await AsyncStorage.setItem(REPORT_AUTH_KEY, d.refresh_token).catch(() => {});
      await AsyncStorage.setItem(REPORT_UID_KEY, d.user_id).catch(() => {});
      return { uid: d.user_id, idToken: d.id_token };
    }
    // 400은 식별자가 서버에서 지워졌거나 못 쓰게 된 것이다. 그때만 새로 만든다.
    if (res.status !== 400) throw new ReportError('failed');
  }
  const res = await request(fetchFn, `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, json({ returnSecureToken: true }));
  if (!res.ok) throw new ReportError('failed');
  const d = await res.json();
  await AsyncStorage.setItem(REPORT_AUTH_KEY, d.refreshToken).catch(() => {});
  await AsyncStorage.setItem(REPORT_UID_KEY, d.localId).catch(() => {});
  return { uid: d.localId, idToken: d.idToken };
}

// 기기에서 제보를 보낸 적이 있으면 그 익명 번호를 돌려준다(삭제 요청 메일에 채워 운영자가 문서를 찾게 한다).
export async function getReportUid(fetchFn: FetchFn = fetch): Promise<string | null> {
  const uid = await AsyncStorage.getItem(REPORT_UID_KEY).catch(() => null);
  if (uid) return uid;
  const saved = await AsyncStorage.getItem(REPORT_AUTH_KEY).catch(() => null);
  if (!saved) return null;
  try {
    const res = await request(fetchFn, `https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(saved)}`,
    });
    if (!res.ok) return null;
    const d = await res.json();
    if (typeof d.refresh_token === 'string') await AsyncStorage.setItem(REPORT_AUTH_KEY, d.refresh_token).catch(() => {});
    if (typeof d.user_id === 'string') {
      await AsyncStorage.setItem(REPORT_UID_KEY, d.user_id).catch(() => {});
      return d.user_id;
    }
    return null;
  } catch {
    return null;
  }
}

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const documentId = () => Array.from({ length: 20 }, () => ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]).join('');
const str = (stringValue: string) => ({ stringValue });
const int = (n: number) => ({ integerValue: String(n) });
const serverTime = (fieldPath: string) => [{ fieldPath, setToServerValue: 'REQUEST_TIME' }];

export async function sendReport(input: ReportInput, fetchFn: FetchFn = fetch): Promise<void> {
  try {
    const { uid, idToken } = await signIn(fetchFn);
    const headers = { Authorization: `Bearer ${idToken}` };
    const limitName = `${DOCS}/reportLimits/${uid}`;
    const res = await request(fetchFn, FIRESTORE + limitName, { headers });
    if (!res.ok && res.status !== 404) throw new ReportError('failed');
    let limit: ReportLimit | null = null;
    if (res.ok) {
      const f = (await res.json()).fields;
      limit = { lastAtMs: Date.parse(f.lastAt.timestampValue), day: Number(f.day.integerValue), count: Number(f.count.integerValue) };
    }
    // 날 번호는 서버 시각과 맞아야 하므로 기기 시계보다 응답의 Date를 먼저 쓴다.
    const next = nextReportLimit(limit, Date.parse(res.headers.get('date') ?? '') || Date.now());
    if (!next.ok) throw new ReportError(next.reason, next.reason === 'interval' ? next.waitSeconds : undefined);
    const commit = await request(fetchFn, `${FIRESTORE}${DOCS}:commit`, json({
      writes: [{
        update: { name: `${DOCS}/reports/${documentId()}`, fields: { uid: str(uid), kind: str(input.kind), message: str(input.message), target: str(input.target), status: str('received') } },
        updateTransforms: serverTime('createdAt'),
        currentDocument: { exists: false },
      }, {
        update: { name: limitName, fields: { day: int(next.day), count: int(next.count) } },
        updateTransforms: serverTime('lastAt'),
      }],
    }, headers));
    if (!commit.ok) throw new ReportError('failed');
  } catch (error) {
    throw error instanceof ReportError ? error : new ReportError('failed');
  }
}
