import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Coffee, Moon, Plus, Sun } from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';
import type { CareReminder, Companion } from '../types';
import { dueTime, earliestReminder, handleReminder, nextDailyTime } from '../utils/care';
import { CompanionAvatar } from './CompanionAvatar';

const presets = [
  { icon: Sun, label: '早安', hour: 8, text: '早呀，今天最想把时间留给什么？' },
  { icon: Coffee, label: '歇一歇', hour: 15, text: '陪我歇一会儿吧，喝口水，看看窗外。' },
  { icon: Moon, label: '晚安', hour: 22, text: '今天辛苦啦，睡前想和我分享一件小事吗？' },
];

function localMinute(timestamp: number) {
  const offset = new Date(timestamp).getTimezoneOffset() * 60_000;
  return new Date(timestamp - offset).toISOString().slice(0, 16);
}

function scheduleLabel(item: CareReminder) {
  const format = (at: number) => new Date(at).toLocaleString('zh-CN', {
    month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const next = format(dueTime(item));
  if (item.repeat === 'once') return next;
  return item.snoozedUntil
    ? `每天 ${localMinute(item.dueAt).slice(11)} · 本次推迟到 ${next}`
    : `${next} · 每天重复`;
}

export function CareReminders({ companion }: { companion: Companion }) {
  const section = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const updateCompanion = useAppStore(state => state.updateCompanion);
  const items = companion.careReminders ?? [];
  const [text, setText] = useState('');
  const [time, setTime] = useState(() => localMinute(Date.now() + 10 * 60_000));
  const [daily, setDaily] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (hash === '#care-reminders') section.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  function addReminder() {
    const now = Date.now();
    const dueAt = new Date(time).getTime();
    if (!text.trim()) return setError('请写一句希望伙伴提醒你的话。');
    if (!Number.isFinite(dueAt) || dueAt <= now) return setError('请选择现在之后的时间。');
    if (items.some(item => item.text === text.trim() && item.dueAt === dueAt)) {
      return setError('同一时间已经有这条提醒了。');
    }
    const item: CareReminder = { id: `care-${now}`, text: text.trim(), dueAt, repeat: daily ? 'daily' : 'once' };
    updateCompanion(companion.id, { careReminders: [...items, item] });
    setError('');
    setText('');
    setTime(localMinute(now + 10 * 60_000));
    setDaily(false);
  }

  const field = 'block mt-2 w-full min-w-0 rounded-xl border border-orange-200 px-3 py-2.5 bg-white text-gray-800 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:[color-scheme:dark] focus:ring-2 focus:ring-orange-400';
  return (
    <section id="care-reminders" ref={section} className="glass scroll-mt-16 md:scroll-mt-6 rounded-2xl p-4 sm:p-6 mb-6 text-sm text-gray-700 dark:text-gray-200">
      <h2 className="flex items-center gap-3 text-xl font-semibold text-gray-800 dark:text-gray-100">
        <Bell className="w-5 h-5 text-orange-500" />关心提醒
      </h2>
      <p className="mt-2 leading-relaxed break-words text-gray-600 dark:text-gray-300">
        让{companion.name}按你定的时间提醒你。提醒仅在聊天、伙伴或小屋页面显示，错过了会等你回来。
      </p>

      <form className="mt-4 space-y-4" onSubmit={event => { event.preventDefault(); addReminder(); }}>
        <div className="flex flex-wrap gap-2">
          {presets.map(preset => (
            <button key={preset.label} type="button" onClick={() => {
              setText(preset.text);
              setTime(localMinute(nextDailyTime(preset.hour, 0, Date.now())));
              setDaily(true);
              setError('');
            }} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 bg-orange-50 text-orange-800 hover:bg-orange-100 dark:bg-orange-950/60 dark:text-orange-200 dark:hover:bg-orange-900">
              <preset.icon className="w-4 h-4" />{preset.label}
            </button>
          ))}
        </div>
        <label className="block font-medium">提醒内容
          <input className={field} value={text} maxLength={100} placeholder="比如，记得给家里打个电话。"
            onChange={event => { setText(event.target.value); setError(''); }} />
        </label>
        <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
          <label className="min-w-0 flex-auto font-medium">提醒时间（本地时间）
            <input className={field} type="datetime-local" value={time}
              onChange={event => { setTime(event.target.value); setError(''); }} />
          </label>
          <label className="inline-flex items-center gap-2 py-2.5">
            <input type="checkbox" className="h-4 w-4 accent-orange-600" checked={daily} onChange={event => setDaily(event.target.checked)} />
            每天重复
          </label>
        </div>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <button type="submit" className="flex items-center gap-2 px-5 py-3 rounded-xl bg-orange-700 text-white font-medium hover:bg-orange-800">
          <Plus className="w-4 h-4" />添加提醒
        </button>
      </form>

      <ul aria-live="polite" className="empty:hidden mt-5 border-t border-orange-100 dark:border-gray-600 divide-y divide-orange-100 dark:divide-gray-600">
        {[...items].sort((a, b) => dueTime(a) - dueTime(b)).map(item => (
          <li key={item.id} className="flex items-center gap-3 pt-4 pb-4 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium">{item.text}</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{scheduleLabel(item)}</p>
            </div>
            <button type="button" aria-label={`取消提醒：${item.text}`} onClick={() => {
              updateCompanion(companion.id, { careReminders: items.filter(other => other.id !== item.id) });
            }} className="shrink-0 rounded-lg px-2 py-2.5 text-gray-600 hover:text-red-600 dark:text-gray-300 dark:hover:text-red-300">
              取消提醒
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CareNotice() {
  const navigate = useNavigate();
  const companions = useAppStore(state => state.companions);
  const next = earliestReminder(companions);
  const [quietUntil, setQuietUntil] = useState(0);
  const [readyAt, setReadyAt] = useState<number>();
  const wakeAt = next && Math.max(dueTime(next.reminder), quietUntil);

  useEffect(() => {
    if (wakeAt === undefined) return;
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const delay = wakeAt - Date.now();
      setReadyAt(!document.hidden && delay <= 0 ? wakeAt : undefined);
      if (!document.hidden && delay > 0) timer = window.setTimeout(check, Math.min(delay, 60_000));
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [wakeAt]);

  if (!next || wakeAt !== readyAt) return null;
  const { companion, reminder } = next;

  function respond(action: 'done' | 'later' | 'chat') {
    const now = Date.now();
    // 多个计划同时过期时，给用户留一段安静时间。
    setQuietUntil(now + 60_000);
    const store = useAppStore.getState();
    const careReminders = handleReminder(companion.careReminders ?? [], reminder.id, action === 'later', now);
    store.updateCompanion(companion.id, { careReminders });
    if (action === 'chat') {
      if (store.currentCompanion?.id !== companion.id) {
        store.setCurrentCompanion({ ...companion, careReminders });
        store.setCurrentSession(store.sessions.find(item => item.companionId === companion.id) ?? null);
      }
      navigate('/chat', { state: { careDraft: `刚看到你的提醒「${reminder.text}」，想和你聊聊。` } });
    }
  }

  return (
    <aside aria-label="关心提醒" className="fixed top-16 right-3 left-3 z-40 sm:left-auto sm:w-96 sm:right-5 md:top-5 max-h-[70dvh] overflow-y-auto rounded-2xl bg-orange-50 dark:bg-gray-800 border border-orange-200 dark:border-gray-600 shadow-lg p-4">
      <div role="status" className="flex gap-3">
        <div className="w-12 h-12 shrink-0 rounded-full overflow-hidden flex items-center justify-center text-2xl bg-orange-100">
          <CompanionAvatar companion={companion} />
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900 dark:text-gray-100">{companion.name}</p>
          <p className="text-xs text-orange-800 dark:text-orange-200">你设置的提醒 · {scheduleLabel(reminder)}</p>
          <p className="mt-2 break-words text-gray-800 dark:text-gray-100">{reminder.text}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-sm text-gray-700 dark:text-gray-100">
        <button onClick={() => respond('later')} className="mr-auto px-2 py-2.5 rounded-lg hover:bg-orange-100 dark:hover:bg-gray-700">10 分钟后</button>
        <button onClick={() => respond('done')} className="px-3 py-2.5 rounded-lg bg-white dark:bg-gray-700">知道了</button>
        <button onClick={() => respond('chat')} className="px-4 py-2.5 rounded-lg bg-orange-700 text-white hover:bg-orange-800">聊聊</button>
      </div>
    </aside>
  );
}
