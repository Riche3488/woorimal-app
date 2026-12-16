// Play 스토어 리뷰 창을 요청할 때. Google 지침대로 충분히 써 본 사람에게 드물게 요청하고,
// 만족했는지 먼저 묻거나 성적으로 사람을 가르지 않는다. 창을 실제로 보일지는 Google Play가 정한다.
// https://developer.android.com/guide/playcore/in-app-review
import type { SaveData } from '../data/save';
import { dailyProgress } from './activity';
import { dayDiff } from './growth';
export const REVIEW_MIN_DAYS = 3;
export const REVIEW_MIN_ROUNDS = 10;
export const REVIEW_COOLDOWN_DAYS = 90;
export const REVIEW_MAX_ASKS = 3;
// 결과 화면이 방금 끝낸 판의 것인지('최근 결과 보기'로 다시 연 것이 아닌지).
export function justFinished(completedAt: number | undefined, now: number): boolean {
  return completedAt !== undefined && now >= completedAt && now - completedAt < 60_000;
}
export function shouldAskReview({ save, today, justFinished, offeringReminder }: {
  save: SaveData;
  today: string;
  justFinished: boolean;
  offeringReminder: boolean;
}): boolean {
  if (!justFinished || offeringReminder || !dailyProgress(save.activity, today).complete) return false;
  if (save.rounds < REVIEW_MIN_ROUNDS) return false;
  // 공부한 날 수는 최근 30일 기록(activity)에서 센다.
  if (Object.values(save.activity).filter(d => d.contentIds.length > 0 || d.migratedComplete).length < REVIEW_MIN_DAYS) return false;
  const { reviewAskedDay, reviewAsks = 0 } = save.settings;
  return reviewAsks < REVIEW_MAX_ASKS && (!reviewAskedDay || dayDiff(reviewAskedDay, today) >= REVIEW_COOLDOWN_DAYS);
}
