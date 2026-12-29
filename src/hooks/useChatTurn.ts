import { useEffect, useRef } from 'react';
import { useCompanionSession, usePendingTurn } from './useCompanionSession';
import { useAppStore } from '../stores/useAppStore';
import type {
  ChatSession, Companion, DailyTask, EmotionType, Message, ModelConfig,
  RelationshipDimensions, StructuredTurnResult,
} from '../types';
import {
  calculateAffectionChange, checkAchievements, checkCharacterCardAchievements,
  detectStressSource, detectTaskCompletion, generateSessionSummary,
  getDailyMessageCount, updateEmotionalState,
} from '../utils/characterAnalyzer';
import {
  buildStructuredTurnPrompt, calculateEffectiveDelta, enumDeltaToNumber,
  parseTurnJson, validateStructuredTurnResult,
} from '../utils/turnEngine';
import { mimoClient, MimoMessage } from '../utils/mimo';
import { hasUsableModelConfig } from '../utils/modelConfig';
import { collapseCityFromText } from '../utils/worldSync';

interface TurnInput {
  text: string;
  retry?: Message;
  voice?: boolean;
  imageUrl?: string | null;
  onStart?: () => void;
}

export function useChatTurn() {
  const currentSession = useCompanionSession();
  const sessionId = currentSession?.id;
  const { tryStart, isPending, ...pending } = usePendingTurn(sessionId);
  const { setTurn } = pending;
  const activeSession = useRef(sessionId);
  useEffect(() => {
    activeSession.current = sessionId;
    return () => { activeSession.current = undefined; };
  }, [sessionId]);

  async function sendTurn({ text, retry, voice, imageUrl, onStart }: TurnInput) {
    const content = retry?.content ?? text;
    const { currentSession: session, currentCompanion: companion, modelConfig } = useAppStore.getState();
    if (!sessionId || activeSession.current !== sessionId || session?.id !== sessionId ||
        !companion || session.companionId !== companion.id || !content.trim()) return;

    const userMessage: Message = retry ?? {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      content,
      role: 'user',
      timestamp: Date.now(),
      ...(voice ? { inputMode: 'voice' } : { imageUrl: imageUrl || undefined }),
    };
    if (!tryStart(userMessage)) return;
    onStart?.();

    if (!hasUsableModelConfig(modelConfig)) {
      setTurn({ message: userMessage, error: '请先在设置中填写模型地址、密钥和模型名。' });
      return;
    }

    let received = false;
    try {
      const city = companion.worldState.locationCollapsed ? null : collapseCityFromText(content);
      const cityUpdate = city ? { cityName: city, locationCollapsed: true, location: 'traveling' as const } : null;
      const systemPrompt = buildStructuredTurnPrompt(cityUpdate
        ? { ...companion, worldState: { ...companion.worldState, ...cityUpdate } }
        : companion);
      // 历史不包含开场白和旧附件。本轮只发送当前消息的文字和可选图片。
      const messages: MimoMessage[] = session.messages
        .slice(session.messages[0]?.role === 'assistant' ? 1 : 0)
        .slice(-9)
        .filter(message => !message.omitFromContext)
        .map(({ role, content }) => ({ role, content }));
      messages.push({ role: 'user', content, image: userMessage.imageUrl });

      const raw = await mimoClient.chat(messages, systemPrompt, modelConfig.model, modelConfig);
      if (!isPending(userMessage)) return;
      // 请求期间允许切页或切换伙伴，只向原会话结算。用户已经删除的数据不再写回。
      const state = useAppStore.getState();
      const target = state.companions.find(c => c.id === companion.id);
      const targetSession = state.sessions.find(s => s.id === sessionId && s.companionId === companion.id);
      if (!target || !targetSession) {
        setTurn();
        return;
      }

      let turnResult: StructuredTurnResult;
      try {
        turnResult = validateStructuredTurnResult(parseTurnJson(raw));
      } catch {
        setTurn({ message: userMessage, error: '模型回复格式有误，未能读取。' });
        return;
      }

      const assistantMessage: Message = {
        id: `reply-${userMessage.id}`,
        content: turnResult.visibleText,
        role: 'assistant',
        timestamp: Date.now(),
      };
      received = true;
      state.addMessage(sessionId, userMessage, assistantMessage);
      if (cityUpdate) state.updateWorldState(target.id, cityUpdate);
      const result = settleTurn(target, targetSession, userMessage, assistantMessage, turnResult, modelConfig);
      setTurn();
      // 已离开的页面不再触发朗读、快捷回复或通知。
      if (activeSession.current === sessionId && state.currentSession?.id === sessionId &&
          state.currentCompanion?.id === target.id) return { assistantMessage, ...result };
    } catch (error) {
      if (!isPending(userMessage)) return;
      if (!received) {
        setTurn({ message: userMessage, error: error instanceof DOMException && error.name === 'TimeoutError'
          ? '模型回复超时，请稍后重试。'
          : '没有收到模型回复，请检查网络和模型配置。' });
      } else {
        setTurn({ error: error instanceof DOMException && error.name === 'QuotaExceededError'
          ? '浏览器存储空间不足，本轮可能未保存。请先复制重要内容。'
          : '已收到回复，但部分信息未能保存。' });
      }
    }
  }

  return { currentSession, sendTurn, ...pending };
}

function settleTurn(
  currentCompanion: Companion,
  currentSession: ChatSession,
  userMessage: Message,
  assistantMessage: Message,
  turnResult: StructuredTurnResult,
  modelConfig: ModelConfig,
) {
  const {
    addAffectionPoints, addRevealedFact, addSessionSummary, addEmotionalMemory,
    updateRelationshipDimensions, updateEmotionalState: updateEmotionalStateStore,
    addEmotionalHistoryEntry, unlockAchievement, unlockCharacterCardAchievement,
    completeDailyTask, resetDailyTasks, updateCharacterCard,
  } = useAppStore.getState();
  const sendText = userMessage.content;
  const affectionChange = calculateAffectionChange(
    sendText, assistantMessage.content, currentCompanion.affection.level
  );
  addAffectionPoints(currentCompanion.id, affectionChange);

  const allMessages = [...currentSession.messages, userMessage, assistantMessage];
  const newFacts = turnResult.memoryUpdate.revealedFactsAdd.map((fact, index) => ({
    ...fact,
    id: `fact-${userMessage.id}-${index}`,
    timestamp: Date.now(),
  }));
  newFacts.forEach(fact => addRevealedFact(currentCompanion.id, fact));

  const relationshipDelta: Partial<RelationshipDimensions> = {};
  for (const key of Object.keys(turnResult.stateDelta) as (keyof RelationshipDimensions)[]) {
    const delta = calculateEffectiveDelta(currentCompanion, key, turnResult.stateDelta[key]);
    if (delta !== 0) relationshipDelta[key] = delta;
  }
  if (Object.keys(relationshipDelta).length > 0) {
    updateRelationshipDimensions(currentCompanion.id, relationshipDelta);
  }

  const emotion = turnResult.currentEmotion as EmotionType;
  const intensity = Math.abs(enumDeltaToNumber(turnResult.stressDelta)) >= 10 ? 5 : 3;
  const stressSource = detectStressSource(sendText, currentCompanion.worldState);
  const newEmotionalState = updateEmotionalState(
    currentCompanion.emotionalDepth.state, emotion, intensity, stressSource
  );
  updateEmotionalStateStore(currentCompanion.id, newEmotionalState);
  const trigger = turnResult.shortTermUpdate.emotionTrigger || sendText.slice(0, 50);
  addEmotionalHistoryEntry(currentCompanion.id, { emotion, intensity, trigger, timestamp: Date.now() });

  const memories = turnResult.memoryUpdate.emotionalMemoriesAdd;
  const toRemember = memories.length === 0 && emotion !== 'neutral'
    ? [{ content: trigger, emotion, intensity }]
    : memories;
  toRemember.forEach((memory, index) => {
    addEmotionalMemory(currentCompanion.id, {
      ...memory,
      id: `emo-${userMessage.id}-${index}`,
      timestamp: Date.now(),
    });
  });

  const cardUpdate = turnResult.characterCardUpdate;
  const hasCardUpdate =
    Object.keys(cardUpdate.identity).length > 0 ||
    (cardUpdate.preferences.likes?.length || 0) > 0 ||
    (cardUpdate.preferences.dislikes?.length || 0) > 0 ||
    cardUpdate.innerWorld.length > 0 ||
    cardUpdate.habits.length > 0;
  if (hasCardUpdate) {
    const nextLikes = Array.from(new Set([
      ...currentCompanion.characterCard.preferences.likes,
      ...(cardUpdate.preferences.likes || []),
    ])).slice(-20);
    const nextDislikes = Array.from(new Set([
      ...currentCompanion.characterCard.preferences.dislikes,
      ...(cardUpdate.preferences.dislikes || []),
    ])).slice(-20);
    const nextInnerWorld = Array.from(new Set([
      ...currentCompanion.characterCard.innerWorld,
      ...cardUpdate.innerWorld,
    ])).slice(-20);
    const nextHabits = Array.from(new Set([
      ...currentCompanion.characterCard.habits,
      ...cardUpdate.habits,
    ])).slice(-20);
    const nextIdentity = {
      ...currentCompanion.characterCard.identity,
      ...cardUpdate.identity,
    };

    updateCharacterCard(currentCompanion.id, {
      identity: nextIdentity,
      preferences: {
        likes: nextLikes,
        dislikes: nextDislikes,
      },
      innerWorld: nextInnerWorld,
      habits: nextHabits,
      collectionProgress: {
        identity: Object.keys(nextIdentity).length,
        preferences: nextLikes.length + nextDislikes.length,
        innerWorld: nextInnerWorld.length,
        habits: nextHabits.length,
      },
    });
  }

  const userMessageCount = allMessages.filter(m => m.role === 'user').length;
  void generateSessionSummary(currentSession.id, allMessages, userMessageCount, modelConfig).then(summary => {
    if (!summary) return;
    // 摘要生成期间可能已删除消息或要求忘记，不能将旧请求的结果写回。
    const latest = useAppStore.getState().sessions.find(s => s.id === currentSession.id);
    const stillIncluded = allMessages.slice(-10).filter(m => !m.omitFromContext).every(m =>
      latest?.messages.some(item => item.id === m.id && !item.omitFromContext && item.content === m.content)
    );
    if (stillIncluded) addSessionSummary(currentCompanion.id, summary);
  }).catch(() => console.warn('会话摘要未能保存。'));

  resetDailyTasks(currentCompanion.id);
  const completedTaskIds = detectTaskCompletion(sendText, getDailyMessageCount(allMessages));
  if (userMessage.inputMode === 'voice') completedTaskIds.push('voice');
  let task: DailyTask | undefined;
  for (const taskId of completedTaskIds) {
    const completed = completeDailyTask(currentCompanion.id, taskId);
    if (completed) {
      addAffectionPoints(currentCompanion.id, completed.reward);
      task = completed;
    }
  }

  const updated = useAppStore.getState().companions.find(c => c.id === currentCompanion.id) ?? currentCompanion;
  const newAchievementIds = checkAchievements(updated, userMessageCount);
  newAchievementIds.forEach(id => unlockAchievement(updated.id, id));
  const newCardCategories = checkCharacterCardAchievements(updated);
  newCardCategories.forEach(category => unlockCharacterCardAchievement(updated.id, category));

  return {
    fact: newFacts[0],
    task,
    achievement: updated.achievements.achievements.find(a => a.id === newAchievementIds[0]),
  };
}
