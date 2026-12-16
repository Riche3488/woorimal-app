import * as Notifications from 'expo-notifications';
import { replaceOwnedReminders } from '../reminder';
import { reminderPlans, reminderDestination } from '../../core/reminder';
let requests: Map<string, any>;
beforeEach(() => {
  requests = new Map([['unrelated', {
    identifier: 'unrelated',
    content: {
      title: '다른 알림'
    },
    trigger: {}
  }]]);
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockImplementation(async () => [...requests.values()]);
  (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockImplementation(async id => {
    requests.delete(id);
  });
  (Notifications.scheduleNotificationAsync as jest.Mock).mockImplementation(async request => {
    requests.set(request.identifier, request);
    return request.identifier;
  });
});
const plans = (frequency: 'daily' | 'three-per-week', hour: 8 | 19) => reminderPlans({
  frequency, hour, now: new Date(2026, 11, 16, 5), streak: { days: 0, lastDay: null, freezes: 0 }, dueDays: []
});
const owned = () => [...requests.values()].filter(r => r.identifier !== 'unrelated');
test('dated_one_shot_triggers_and_refresh_reschedules_only_what_changed', async () => {
  const first = plans('daily', 19);
  await replaceOwnedReminders(first);
  expect(owned()).toHaveLength(first.length);
  expect(owned()[0].trigger).toMatchObject({ type: 'date', date: first[0].at, channelId: 'reminder' });
  (Notifications.scheduleNotificationAsync as jest.Mock).mockClear();
  await replaceOwnedReminders(first);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await replaceOwnedReminders([{ ...first[0], body: '바뀐 글' }, ...first.slice(1)]);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect(owned()).toHaveLength(first.length);
});
test('old_repeating_reminders_are_replaced_and_disable_preserves_other_requests', async () => {
  requests.set('woorimal.reminder.daily', { identifier: 'woorimal.reminder.daily', content: { title: '우리말 곳간', data: { owner: 'woorimal.reminder', reminderPlan: 'daily:19' } }, trigger: { type: 'daily' } });
  await replaceOwnedReminders(plans('three-per-week', 8));
  expect(requests.has('woorimal.reminder.daily')).toBe(false);
  expect(owned().length).toBeGreaterThan(0);
  await replaceOwnedReminders([]);
  expect([...requests.keys()]).toEqual(['unrelated']);
});
test('permission_denial_removes_only_owned_requests_and_queued_disable_wins', async () => {
  await replaceOwnedReminders(plans('daily', 19));
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
    granted: false
  });
  await replaceOwnedReminders(plans('daily', 19));
  expect([...requests.keys()]).toEqual(['unrelated']);
  await Promise.all([replaceOwnedReminders(plans('daily', 8)), replaceOwnedReminders([])]);
  expect([...requests.keys()]).toEqual(['unrelated']);
});
test('notification_opens_existing_session_then_due_review_or_home', () => {
  expect(reminderDestination(true, 3)).toBe('/play?mode=resume');
  expect(reminderDestination(false, 3)).toBe('/play?mode=review&count=3');
  expect(reminderDestination(false, 0)).toBe('/');
});
