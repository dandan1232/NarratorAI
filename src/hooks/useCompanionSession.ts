import { useEffect } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { create } from 'zustand';
import type { ChatSession, Message } from '../types';
import { getOpeningMessage } from '../utils/characterAnalyzer';

// 切换页面时保留未完成的回合，不把发送失败的消息写入长期记忆或导出文件。
interface PendingTurn { message?: Message; error?: string }
const useTurns = create<Record<string, PendingTurn | undefined>>(() => ({}));

export function usePendingTurn(sessionId?: string) {
  const turn = useTurns(state => sessionId ? state[sessionId] : undefined);
  function setTurn(next?: PendingTurn) {
    if (sessionId) useTurns.setState({ [sessionId]: next });
  }
  // 语音识别结果和手动发送可能在同一次渲染内到达，必须同步检查会话。
  function tryStart(message: Message) {
    if (!sessionId) return false;
    const active = useTurns.getState()[sessionId];
    if (active?.message && !active.error) return false;
    setTurn({ message });
    return true;
  }
  function isPending(message: Message) {
    return !!sessionId && useTurns.getState()[sessionId]?.message === message;
  }
  return {
    outgoing: turn?.message,
    sendError: turn?.error,
    isTyping: !!turn?.message && !turn.error,
    setTurn,
    tryStart,
    isPending,
  };
}

// 普通聊天和驾驶模式共用同一个会话，切换时不显示上个伙伴的消息。
export function useCompanionSession() {
  const companionId = useAppStore(s => s.currentCompanion?.id);
  const session = useAppStore(s => s.currentSession);
  useEffect(() => {
    // 用实时状态检查，避免 StrictMode 重复执行 effect 时创建两次开场白。
    const { currentCompanion, currentSession, sessions, addSession, setCurrentSession } = useAppStore.getState();
    if (!currentCompanion || currentSession?.companionId === currentCompanion.id) return;
    const existing = sessions.find(item => item.companionId === currentCompanion.id);
    if (existing) return setCurrentSession(existing);

    const opening = getOpeningMessage(currentCompanion.openingStrategy);
    const now = Date.now();
    const next: ChatSession = {
      id: `session-${now}`,
      companionId: currentCompanion.id,
      messages: [{
        id: `msg-${now}`, role: 'assistant', timestamp: now,
        content: opening || currentCompanion.greeting,
        emotion: opening ? 'neutral' : 'loving',
      }],
      createdAt: now,
      updatedAt: now,
    };
    addSession(next);
    setCurrentSession(next);
  }, [companionId, session?.companionId]);
  return session?.companionId === companionId ? session : null;
}
