import AsyncStorage from '@react-native-async-storage/async-storage';
import { getReportUid, REPORT_AUTH_KEY, REPORT_UID_KEY, sendReport } from '../report';

const input = { kind: 'data' as const, message: '정답이 틀렸어요', target: '[앱] meaning:1 · 정답 가' };
const NOW = Date.UTC(2026, 11, 22, 3);
const DAY = Math.floor(NOW / 86400000);
type Reply = { status?: number; body?: unknown };
const calls: { url: string; init?: RequestInit }[] = [];

function server(replies: Record<string, Reply>) {
  calls.length = 0;
  return async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const hit = Object.entries(replies).find(([part]) => url.includes(part));
    if (!hit) throw new Error(`예상 밖 요청 ${url}`);
    const { status = 200, body = {} } = hit[1];
    return { ok: status < 400, status, headers: { get: () => new Date(NOW).toUTCString() }, json: async () => body } as unknown as Response;
  };
}
const signUp = { 'accounts:signUp': { body: { idToken: 'ID', refreshToken: 'R1', localId: 'u1' } } };
const limitDoc = (count: number, agoMs: number) => ({ body: { fields: { lastAt: { timestampValue: new Date(NOW - agoMs).toISOString() }, day: { integerValue: String(DAY) }, count: { integerValue: String(count) } } } });

beforeEach(() => AsyncStorage.clear());

test('처음 보낼 때 익명 식별자를 만들고, 제보와 제한 문서를 서버 규칙에 맞는 꼴로 한 번에 쓴다', async () => {
  await sendReport(input, server({ ...signUp, 'reportLimits/u1': { status: 404 }, 'documents:commit': {} }));
  const commit = calls.at(-1)!;
  expect((commit.init!.headers as Record<string, string>).Authorization).toBe('Bearer ID');
  const [report, limit] = JSON.parse(commit.init!.body as string).writes;
  expect(report.update.name).toMatch(/\/documents\/reports\/[A-Za-z0-9]{20}$/);
  expect(report.update.fields).toEqual({ uid: { stringValue: 'u1' }, kind: { stringValue: 'data' }, message: { stringValue: input.message }, target: { stringValue: input.target }, status: { stringValue: 'received' } });
  expect(report.updateTransforms).toEqual([{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]);
  expect(report.currentDocument).toEqual({ exists: false });
  expect(limit.update.name).toMatch(/\/reportLimits\/u1$/);
  expect(limit.update.fields).toEqual({ day: { integerValue: String(DAY) }, count: { integerValue: '1' } });
  expect(limit.updateTransforms).toEqual([{ fieldPath: 'lastAt', setToServerValue: 'REQUEST_TIME' }]);
  expect(await AsyncStorage.getItem(REPORT_AUTH_KEY)).toBe('R1');
  expect(await AsyncStorage.getItem(REPORT_UID_KEY)).toBe('u1');
});

test('다음부터는 같은 식별자를 다시 쓴다', async () => {
  await AsyncStorage.setItem(REPORT_AUTH_KEY, 'R1');
  await sendReport(input, server({ 'securetoken': { body: { id_token: 'ID2', refresh_token: 'R2', user_id: 'u1' } }, 'reportLimits/u1': limitDoc(2, 60_000), 'documents:commit': {} }));
  expect(calls.some(c => c.url.includes('signUp'))).toBe(false);
  expect(JSON.parse(calls.at(-1)!.init!.body as string).writes[1].update.fields.count).toEqual({ integerValue: '3' });
  expect(await AsyncStorage.getItem(REPORT_AUTH_KEY)).toBe('R2');
});

test('저장한 식별자가 서버에서 지워졌으면(400) 새로 만든다', async () => {
  await AsyncStorage.setItem(REPORT_AUTH_KEY, 'OLD');
  await sendReport(input, server({ securetoken: { status: 400 }, ...signUp, 'reportLimits/u1': { status: 404 }, 'documents:commit': {} }));
  expect(await AsyncStorage.getItem(REPORT_AUTH_KEY)).toBe('R1');
  expect(await AsyncStorage.getItem(REPORT_UID_KEY)).toBe('u1');
});

test('30초 안에 다시 보내거나 하루 10건을 넘으면 쓰지 않고 이유를 알린다', async () => {
  await expect(sendReport(input, server({ ...signUp, 'reportLimits/u1': limitDoc(1, 10_000) }))).rejects.toMatchObject({ code: 'interval', waitSeconds: 20 });
  await expect(sendReport(input, server({ ...signUp, 'reportLimits/u1': limitDoc(10, 60_000), securetoken: { body: { id_token: 'ID', refresh_token: 'R', user_id: 'u1' } } }))).rejects.toMatchObject({ code: 'daily' });
  expect(calls.some(c => c.url.includes(':commit'))).toBe(false);
});

test('연결이 안 되면 offline, 서버가 거절하면 failed', async () => {
  await expect(sendReport(input, async () => { throw new TypeError('Network request failed'); })).rejects.toMatchObject({ code: 'offline' });
  await expect(sendReport(input, server({ ...signUp, 'reportLimits/u1': { status: 404 }, 'documents:commit': { status: 403 } }))).rejects.toMatchObject({ code: 'failed' });
});

test('getReportUid: 제보한 적이 없으면 null, 있으면 저장된 uid를 돌려주고 옛 저장만 있으면 토큰으로 복구한다', async () => {
  await expect(getReportUid()).resolves.toBeNull();
  await AsyncStorage.setItem(REPORT_UID_KEY, 'u-saved');
  await expect(getReportUid()).resolves.toBe('u-saved');

  await AsyncStorage.clear();
  await AsyncStorage.setItem(REPORT_AUTH_KEY, 'R1');
  await expect(getReportUid(server({ securetoken: { body: { id_token: 'ID2', refresh_token: 'R2', user_id: 'u-legacy' } } }))).resolves.toBe('u-legacy');
  expect(await AsyncStorage.getItem(REPORT_UID_KEY)).toBe('u-legacy');
});
