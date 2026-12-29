import type { Companion, ChatSession } from '../types';

export type MemoryKind = 'revealedFacts' | 'emotionalMemories' | 'sessionSummaries';
export type MemoryTarget = { kind: MemoryKind; id: string; text: string };

// 预览和提交共用匹配规则。只处理本伙伴中含完整原文的记录，不猜测相似语义。
export function planMemoryEdit(
  companion: Companion, sessions: ChatSession[], target: MemoryTarget,
  replacement: string | null, excluded: ReadonlySet<string>,
) {
  const { memory, characterCard: card } = companion;
  const source = memory[target.kind].find(item => item.id === target.id);
  if (!source || !target.text || ('summary' in source ? source.summary : source.content) !== target.text)
    return null;

  const related: { key: string; label: string; text: string }[] = [];
  const include = (key: string, label: string, text: string) => {
    if (!text.includes(target.text)) return false;
    related.push({ key, label, text });
    return !excluded.has(key);
  };
  const rewrite = (text: string) => text.split(target.text).join(replacement ?? '').trim();
  const update = <T extends { id: string; content: string }>(
    items: T[], kind: MemoryKind, label: string,
  ) => items.flatMap(item => {
    if (target.kind === kind && item.id === target.id)
      return replacement === null ? [] : [{ ...item, content: replacement }];
    if (!include(kind + item.id, label, item.content)) return [item];
    const content = rewrite(item.content);
    return content ? [{ ...item, content }] : [];
  });

  const sessionSummaries = memory.sessionSummaries.flatMap(item => {
    const selected = target.kind === 'sessionSummaries' && item.id === target.id;
    if (selected && replacement === null) return [];
    if (!selected && !include('summary:' + item.id, '摘要', item.summary)) return [item];
    const summary = rewrite(item.summary);
    return summary ? [{
      ...item, summary, keyEvents: item.keyEvents.map(rewrite).filter(Boolean),
      emotionTrend: rewrite(item.emotionTrend),
    }] : [];
  });
  const revealedFacts = update(memory.revealedFacts, 'revealedFacts', '事实');
  const emotionalMemories = update(memory.emotionalMemories, 'emotionalMemories', '情绪记忆');

  // 角色卡独立参与提示词。仅核对完整字段，避免短词替换误改角色信息。
  let cardChanged = false;
  const cardValue = (key: string, text?: string) => {
    if (text !== target.text || !include('card:' + key, '角色卡', text)) return text;
    cardChanged = true;
    return replacement;
  };
  const identity = { ...card.identity };
  for (const key of Object.keys(identity)) {
    const value = cardValue('identity:' + key, identity[key]);
    if (value === null) delete identity[key];
    else identity[key] = value;
  }
  const list = (key: string, values: string[]) => values.flatMap((text, i) =>
    cardValue(key + i, text) ?? []);
  const likes = list('likes', card.preferences.likes);
  const dislikes = list('dislikes', card.preferences.dislikes);
  const innerWorld = list('innerWorld', card.innerWorld);
  const habits = list('habits', card.habits);

  // 原聊天仍供本人查看，选中的消息不再发给模型，也不再参与后台摘要。
  const updatedSessions = sessions.map(session => {
    if (session.companionId !== companion.id) return session;
    let changed = false;
    const messages = session.messages.map(message => {
      if (message.omitFromContext ||
          !include(JSON.stringify([session.id, message.id]), '聊天消息', message.content)) return message;
      changed = true;
      return { ...message, omitFromContext: true };
    });
    return changed ? { ...session, messages } : session;
  });
  return {
    related,
    sessions: updatedSessions,
    memory: { ...memory, revealedFacts, emotionalMemories, sessionSummaries },
    characterCard: !cardChanged ? card : {
      ...card, identity, preferences: { likes, dislikes }, innerWorld, habits,
      collectionProgress: {
        identity: Object.keys(identity).length, preferences: likes.length + dislikes.length,
        innerWorld: innerWorld.length, habits: habits.length,
      },
    },
  };
}
