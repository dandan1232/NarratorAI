import { useEffect, useMemo, useRef, useState } from 'react';
import type { Companion } from '../types';
import { useAppStore } from '../stores/useAppStore';
import { planMemoryEdit, type MemoryTarget } from '../utils/memoryEdit';

const labels = { revealedFacts: '角色事实', sessionSummaries: '会话摘要', emotionalMemories: '情绪记忆' };

export function MemoryEditor({ companion, target, close }: {
  companion: Companion;
  target: MemoryTarget;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sessions = useAppStore(state => state.sessions);
  const [text, setText] = useState(target.text);
  const [forget, setForget] = useState(false);
  const [excluded, setExcluded] = useState(new Set<string>());
  const [error, setError] = useState('');
  const replacement = forget ? null : text.trim();
  const plan = useMemo(() => planMemoryEdit(companion, sessions, target, null, new Set()),
    [companion, sessions, target]);
  const related = plan?.related ?? [];
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function save() {
    if (!useAppStore.getState().editMemory(companion.id, target, replacement, excluded)) {
      setError('这条记忆已经变化，请关闭后重新查看。');
      return;
    }
    close();
  }

  return (
    <dialog ref={dialog} aria-labelledby="memory-title" onCancel={close}
      className="m-auto w-[min(26rem,92vw)] max-h-[85dvh] rounded-2xl bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-xl backdrop:bg-black/40">
      <div className="p-5 space-y-3 text-sm break-words">
        <h3 id="memory-title" className="text-base font-semibold">
          {companion.name} · {labels[target.kind]}
        </h3>
        {forget ? (
          <p>确认忘记「{target.text}」吗？{target.kind === 'sessionSummaries' && '本条摘要的事件和情绪趋势也会移除。'}</p>
        ) : (
          <label className="block">更正内容
            <textarea value={text} onChange={e => setText(e.target.value)} rows={3}
              className="mt-1 w-full rounded-xl border p-3 dark:bg-gray-900 dark:border-gray-600" />
          </label>
        )}
        <div className="text-xs text-gray-600 dark:text-gray-300 space-y-2">
          {related.length > 0 ? <>
            <p>以下内容含相同原文。勾选后，相关记忆会同步{forget ? '移除相同文字' : '更正'}，聊天消息整条退出近期上下文和后续摘要，聊天原文保留。</p>
            {related.map(item => (
              <label key={item.key} className="flex items-start gap-2 rounded-lg bg-gray-50 dark:bg-gray-700 p-2 cursor-pointer">
                <input type="checkbox" className="mt-0.5 shrink-0" checked={!excluded.has(item.key)}
                  onChange={e => {
                    const next = new Set(excluded);
                    if (e.target.checked) next.delete(item.key);
                    else next.add(item.key);
                    setExcluded(next);
                  }} />
                <span className="min-w-0">{item.label} · {item.text}</span>
              </label>
            ))}
          </> : <p>仅影响这一条，其他摘要和近期上下文保持不变。</p>}
          <p>仅匹配完整原文。未选内容或其他说法仍可能发给模型。已经发出的请求无法撤回。</p>
        </div>
        {(!plan || error) && <p role="alert">{error || '这条记忆已更新，请重新查看。'}</p>}
      </div>
      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 text-sm">
        {!forget && <button className="mr-auto p-2 text-red-600 dark:text-red-400" onClick={() => setForget(true)}>忘记</button>}
        <button className="p-2" onClick={close}>取消</button>
        <button disabled={!plan || (!forget && (!text.trim() || text.trim() === target.text))}
          className={`rounded-xl px-4 py-2 text-white disabled:opacity-40 ${forget ? 'bg-red-600' : 'bg-orange-600'}`}
          onClick={save}>{forget ? '确认忘记' : '保存更正'}</button>
      </div>
    </dialog>
  );
}
