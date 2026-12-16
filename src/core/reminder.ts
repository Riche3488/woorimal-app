// 학습 알림: 서버 없이 기기에서 울릴 알림의 날짜와 글을 정한다. 앱을 열거나 공부한 기록이 바뀔 때마다 다시 정한다.
import { addDays, dayDiff, localDay, type Streak } from './growth';
import type { Settings } from '../data/save';
export const REMINDER_HOURS = [8, 12, 19, 21] as const;
export const REMINDER_TITLE = '우리말 곳간';
export const REMINDER_OWNER = 'woorimal.reminder';
export type ReminderSettings = {
  frequency: 'off' | 'daily' | 'three-per-week';
  hour: 8 | 12 | 19 | 21;
};
export type ReminderInput = ReminderSettings & {
  now: Date;
  streak: Streak;
  dueDays: string[]; // 오답노트 문제마다 복습할 날
};
export type ReminderPlan = {
  id: string;
  at: number;
  title: string;
  body: string;
};
// 앱을 열지 않은 채 정해진 주기로 보내는 기간(일). 그 뒤에는 COMEBACK_OFFSETS에만 보내고 멈춘다(안 쓰는 사람을 계속 조르지 않는다).
const REGULAR_DAYS = { daily: 7, 'three-per-week': 14 };
const COMEBACK_OFFSETS = [10, 14, 21, 30];
const AWAY_DAYS = 3;
const allowedOn = (frequency: 'daily' | 'three-per-week', day: string) => {
  if (frequency === 'daily') return true;
  const [y, m, d] = day.split('-').map(Number);
  return [1, 3, 5].includes(new Date(y, m - 1, d).getDay());
};
function reminderBody(day: string, offset: number, streak: Streak, dueDays: string[]): string {
  const due = dueDays.filter(d => d <= day).length;
  const away = streak.lastDay ? dayDiff(streak.lastDay, day) : offset;
  if (away >= AWAY_DAYS) return due ? `오랜만이에요! 복습할 문제 ${due}개부터 가볍게 풀어 볼까요?` : '다람쥐가 곳간에서 기다리고 있어요. 가볍게 한 판 풀어 볼까요?';
  if (due) return `복습할 문제 ${due}개가 있어요. 잊기 전에 풀어 볼까요?`;
  if (away === 1 && streak.days >= 2) return `${streak.days}일 연속으로 공부했어요. 오늘도 이어 볼까요?`;
  return '오늘의 우리말 한 판, 풀어 볼까요?';
}
export function reminderPlans({ frequency, hour, now, streak, dueDays }: ReminderInput): ReminderPlan[] {
  if (frequency === 'off') return [];
  const today = localDay(now);
  const at = REMINDER_HOURS.includes(hour) ? hour : 19;
  const regular = REGULAR_DAYS[frequency];
  const offsets = new Set<number>();
  for (let i = 0; i < regular; i++) if (allowedOn(frequency, addDays(today, i))) offsets.add(i);
  for (let i of COMEBACK_OFFSETS) {
    if (i <= regular) continue;
    while (!allowedOn(frequency, addDays(today, i))) i++;
    offsets.add(i);
  }
  return [...offsets].flatMap(offset => {
    const day = addDays(today, offset);
    const [y, m, d] = day.split('-').map(Number);
    const time = new Date(y, m - 1, d, at).getTime();
    // 오늘 이미 공부한 사람은 부르지 않는다.
    if (time <= now.getTime() || day === streak.lastDay) return [];
    return [{ id: `${REMINDER_OWNER}.${day}`, at: time, title: REMINDER_TITLE, body: reminderBody(day, offset, streak, dueDays) }];
  });
}
// 지금 시각과 가장 가까운 알림 시각. 공부하던 때에 맞춰 권한다.
export function nearestReminderHour(hour: number): ReminderSettings['hour'] {
  const gap = (h: number) => Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour));
  return REMINDER_HOURS.reduce((best, h) => gap(h) < gap(best) ? h : best);
}
export const hourLabel = (h: number) => h < 12 ? `오전 ${h}시` : `오후 ${h === 12 ? 12 : h - 12}시`;
// 하루 목표를 처음 채운 판의 결과 화면에서 한 번만 권한다. 설정에서 켰다가 끈 사람('off')에게도 묻지 않는다.
export function shouldOfferReminder(i: { settings: Settings; goalComplete: boolean; justFinished: boolean; supported: boolean }): boolean {
  return i.supported && i.justFinished && i.goalComplete && !i.settings.reminder && i.settings.reminderFrequency !== 'off' && !i.settings.reminderOffered;
}
export function reminderDestination(active: boolean, due: number): '/play?mode=resume' | '/play?mode=review&count=3' | '/' {
  return active ? '/play?mode=resume' : due ? '/play?mode=review&count=3' : '/';
}
export type ReminderNavigation = {
  action: 'push' | 'replace';
  href: ReturnType<typeof reminderDestination>;
} | {
  action: 'none';
};
// 판 화면(/play)에서 알림을 누르면 판 화면을 하나 더 쌓지 않는다.
// 진행 중인 판이면 그 판이 이미 보이므로 그대로 두고, 아니면 판 화면을 바꾼다.
export function reminderNavigation(pathname: string, active: boolean, due: number): ReminderNavigation {
  const href = reminderDestination(active, due);
  if (pathname === href) return { action: 'none' };
  if (pathname === '/play') return active ? { action: 'none' } : { action: 'replace', href };
  return { action: 'push', href };
}
