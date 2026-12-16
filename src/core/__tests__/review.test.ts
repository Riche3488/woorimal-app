import { defaultSave, type SaveData } from '../../data/save';
import { shouldAskReview } from '../review';

const today = '2026-12-16';
const day = (d: string, n = 5) => ({ [d]: { day: d, contentIds: Array.from({ length: n }, (_, i) => `q:${i}`), migratedComplete: false } });
const save = (patch: Partial<SaveData> = {}): SaveData => ({
  ...defaultSave(), rounds: 10, activity: { ...day('2026-12-10', 1), ...day('2026-12-14', 2), ...day(today) }, ...patch
});
const ask = (s: SaveData, patch = {}) => shouldAskReview({ save: s, today, justFinished: true, offeringReminder: false, ...patch });

test('사흘 이상 공부하고 10판 이상 푼 사람이 오늘 목표를 채운 판에서 권한다', () => expect(ask(save())).toBe(true));
test('아직 충분히 써 보지 않았거나 목표 전이면 권하지 않는다', () => {
  expect(ask(save({ rounds: 9 }))).toBe(false);
  expect(ask(save({ activity: { ...day('2026-12-14'), ...day(today) } }))).toBe(false);
  expect(ask(save({ activity: { ...day('2026-12-10'), ...day('2026-12-14'), ...day(today, 4) } }))).toBe(false);
});
test('최근 결과 다시 보기이거나 알림을 권하는 중이면 권하지 않는다', () => {
  expect(ask(save(), { justFinished: false })).toBe(false);
  expect(ask(save(), { offeringReminder: true })).toBe(false);
});
test('90일에 한 번, 모두 세 번까지만', () => {
  const asked = (reviewAskedDay: string, reviewAsks: number) => save({ settings: { ...defaultSave().settings, reviewAskedDay, reviewAsks } });
  expect(ask(asked('2026-09-18', 1))).toBe(false); // 89일
  expect(ask(asked('2026-09-17', 1))).toBe(true); // 90일
  expect(ask(asked('2026-01-01', 3))).toBe(false);
});
