import { nearestReminderHour, REMINDER_HOURS, reminderNavigation, reminderPlans, shouldOfferReminder, type ReminderInput } from '../reminder';
import { localDay } from '../growth';
import { defaultSave } from '../../data/save';

// 2026-12-16은 수요일
const at = (h: number) => new Date(2026, 11, 16, h);
const input = (patch: Partial<ReminderInput> = {}): ReminderInput => ({
  frequency: 'daily', hour: 19, now: at(10), streak: { days: 0, lastDay: null, freezes: 0 }, dueDays: [], ...patch
});
const days = (i: ReminderInput) => reminderPlans(i).map(p => localDay(new Date(p.at)).slice(5));

describe('알림 예약 계획', () => {
  test('꺼져 있으면 없다', () => expect(reminderPlans(input({ frequency: 'off' }))).toEqual([]));
  test('매일: 이레 동안 하루 한 번, 그 뒤로는 뜸해지다가 멈춘다', () => {
    expect(days(input())).toEqual(['12-16', '12-17', '12-18', '12-19', '12-20', '12-21', '12-22', '12-26', '12-30', '01-06', '01-15']);
    expect(reminderPlans(input()).every(p => new Date(p.at).getHours() === 19)).toBe(true);
  });
  test('주 3회: 두 주 동안 월·수·금, 그 뒤로도 월·수·금에만 뜸하게', () => {
    expect(days(input({ frequency: 'three-per-week' }))).toEqual(['12-16', '12-18', '12-21', '12-23', '12-25', '12-28', '01-06', '01-15']);
  });
  test('오늘 이미 공부했거나 시각이 지났으면 오늘은 보내지 않는다', () => {
    expect(days(input({ streak: { days: 1, lastDay: '2026-12-16', freezes: 0 } }))[0]).toBe('12-17');
    expect(days(input({ now: at(19) }))[0]).toBe('12-17');
  });
  test('글은 그날 기준 복습 수 → 연속 기록 → 한 판 권하기, 사흘 이상 쉬면 다시 부르는 글', () => {
    const streak = { days: 4, lastDay: '2026-12-16', freezes: 0 };
    const due = reminderPlans(input({ streak, dueDays: ['2026-12-17', '2026-12-18', '2026-12-19'] }));
    expect(due[0].body).toContain('복습할 문제 1개');
    expect(due[1].body).toContain('복습할 문제 2개');
    expect(due[2].body).toMatch(/오랜만이에요.*3개/);
    const plain = reminderPlans(input({ streak }));
    expect(plain[0].body).toContain('4일 연속');
    expect(plain[1].body).not.toContain('연속');
    expect(plain[2].body).toContain('다람쥐');
  });
});

test('지금과 가장 가까운 알림 시각(자정을 넘겨서도)', () => {
  expect([9, 14, 18, 20, 23, 2, 5].map(nearestReminderHour)).toEqual([8, 12, 19, 19, 21, 21, 8]);
});

test('알림 권유는 목표를 채운 판에서 한 번만. 이미 켰거나 일부러 껐으면 묻지 않는다', () => {
  const settings = defaultSave().settings;
  const ok = { settings, goalComplete: true, justFinished: true, supported: true };
  expect(shouldOfferReminder(ok)).toBe(true);
  expect(shouldOfferReminder({ ...ok, goalComplete: false })).toBe(false);
  expect(shouldOfferReminder({ ...ok, justFinished: false })).toBe(false);
  expect(shouldOfferReminder({ ...ok, supported: false })).toBe(false);
  expect(shouldOfferReminder({ ...ok, settings: { ...settings, reminder: true } })).toBe(false);
  expect(shouldOfferReminder({ ...ok, settings: { ...settings, reminderFrequency: 'off' } })).toBe(false);
  expect(shouldOfferReminder({ ...ok, settings: { ...settings, reminderOffered: true } })).toBe(false);
});

test('알림 시각 선택지', () => expect(REMINDER_HOURS).toEqual([8, 12, 19, 21]));

test('알림을 누르면 판 화면 밖에서는 쌓고, 판 화면에서는 같은 판을 겹쳐 열지 않는다', () => {
  expect(reminderNavigation('/', true, 0)).toEqual({ action: 'push', href: '/play?mode=resume' });
  expect(reminderNavigation('/result', false, 2)).toEqual({ action: 'push', href: '/play?mode=review&count=3' });
  expect(reminderNavigation('/play', true, 2)).toEqual({ action: 'none' });
  expect(reminderNavigation('/play', false, 2)).toEqual({ action: 'replace', href: '/play?mode=review&count=3' });
  expect(reminderNavigation('/', false, 0)).toEqual({ action: 'none' });
  expect(reminderNavigation('/settings', false, 0)).toEqual({ action: 'push', href: '/' });
});
