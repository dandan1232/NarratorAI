import type { CareReminder, Companion } from '../types';

export const dueTime = (item: CareReminder) => item.snoozedUntil ?? item.dueAt;

export function earliestReminder(companions: Companion[]) {
  let first: { companion: Companion; reminder: CareReminder } | undefined;
  for (const companion of companions) {
    for (const reminder of companion.careReminders ?? []) {
      if (!first || dueTime(reminder) < dueTime(first.reminder)) first = { companion, reminder };
    }
  }
  return first;
}

// 按本地日历取下一个时间，错过几天也只补一次。
export function nextDailyTime(hour: number, minute: number, now: number) {
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now) next.setDate(next.getDate() + 1);
  return next.getTime();
}

export function handleReminder(items: CareReminder[], id: string, snooze: boolean, now: number) {
  return items.flatMap(item => {
    if (item.id !== id) return [item];
    if (snooze) return [{ ...item, snoozedUntil: now + 10 * 60_000 }];
    if (item.repeat === 'once') return [];
    const original = new Date(item.dueAt);
    const dueAt = nextDailyTime(original.getHours(), original.getMinutes(), now);
    return [{ ...item, dueAt, snoozedUntil: undefined }];
  });
}
