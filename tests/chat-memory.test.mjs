// node --test tests/chat-memory.test.mjs
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
const server = await createServer({
  configFile: false, envFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const { useAppStore: store } = await server.ssrLoadModule('/src/stores/useAppStore.ts');
const { buildStructuredTurnPrompt } = await server.ssrLoadModule('/src/utils/turnEngine.ts');
const { generateSessionSummary } = await server.ssrLoadModule('/src/utils/characterAnalyzer.ts');
const { mimoClient } = await server.ssrLoadModule('/src/utils/mimo.ts');
const marker = 'TEST_PHRASE_7199';
const state = store.getState;
const session = (id, companionId) => ({ id, companionId, messages: [], createdAt: 1, updatedAt: 1 });
const message = (id, content, role = 'user') => ({ id, content, role, timestamp: 1 });

beforeEach(async () => {
  state().reset();
  const a = { id: 'a', name: 'A' };
  state().setCompanions([a, { id: 'b', name: 'B' }]);
  state().setCurrentCompanion(a);
  const first = session('first', 'a');
  state().setSessions([first, session('second', 'a'), session('third', 'b')]);
  state().setCurrentSession(first);
  await store.persist.rehydrate();
  state().addMessage('first', message('user', marker), message('reply', '保留回复', 'assistant'));
  assert.ok(buildStructuredTurnPrompt(state().currentCompanion).includes(marker));
});

function checkDeleted() {
  const { currentSession, sessions, currentCompanion, companions } = state();
  assert.ok(!JSON.stringify([currentSession, sessions]).includes(marker));
  for (const companion of [currentCompanion, ...companions]) {
    assert.ok(!buildStructuredTurnPrompt(companion).includes(marker));
  }
}

test('删除单条消息后，下一轮的普通消息和系统提示不再含原文，刷新后仍有效', async () => {
  state().deleteMessage('first', 'user');
  checkDeleted();
  assert.deepEqual(state().currentSession.messages, [message('reply', '保留回复', 'assistant')]);
  await store.persist.rehydrate();
  checkDeleted();
  assert.match(buildStructuredTurnPrompt(state().currentCompanion), /保留回复/);
});

test('删除整段后清空该会话的上下文，切换到同伙伴的另一段时不会重现', async () => {
  state().deleteSession('first');
  assert.equal(state().currentSession, null);
  state().setCurrentSession(state().sessions[0]);
  await store.persist.rehydrate();
  checkDeleted();
  assert.deepEqual(state().currentCompanion.memory.recentContext, []);
});

test('删除非当前会话的消息或整段时，保留同伙伴其他会话和另一伙伴的同名消息', async () => {
  state().addMessage('second', message('user', '第二段'));
  state().setCurrentCompanion(state().companions[1]);
  state().setCurrentSession(state().sessions[2]);
  state().addMessage('third', message('user', '另一位伙伴'));
  const untouched = state().sessions.slice(1);
  state().deleteMessage('first', 'user');
  state().deleteSession('first');
  await store.persist.rehydrate();
  checkDeleted();
  assert.deepEqual(state().sessions, untouched);
  assert.match(buildStructuredTurnPrompt(state().currentCompanion), /另一位伙伴/);
  state().setCurrentCompanion(state().companions[0]);
  assert.match(buildStructuredTurnPrompt(state().currentCompanion), /第二段/);
});

test('旧版存档已删消息但遗留近期上下文，加载时清理两份副本', async () => {
  const key = store.persist.getOptions().name;
  const data = JSON.parse(storage.get(key));
  data.state.sessions[0].messages.shift();
  data.state.currentSession.messages.shift();
  storage.set(key, JSON.stringify(data));
  await store.persist.rehydrate();
  checkDeleted();
  assert.match(buildStructuredTurnPrompt(state().currentCompanion), /保留回复/);
});

test('忘记一条事实并刷新，相关摘要和近期上下文不再将原文发送给模型', async t => {
  const config = { model: 'mock', baseUrl: 'http://localhost', apiKey: 'test' };
  const chat = t.mock.method(mimoClient, 'chat', async () => JSON.stringify({
    summary: '虚构事实 ' + marker, keyEvents: [marker], emotionTrend: '平静',
  }));
  const a = state().currentCompanion;
  state().updateCharacterCard('a', { habits: [marker, '看书'] });
  state().addRevealedFact('a', { id: 'one', content: marker, category: 'habit', timestamp: 1 });
  state().addRevealedFact('a', { id: 'two', content: '看书', category: 'habit', timestamp: 1 });
  const summary = await generateSessionSummary('first', state().currentSession.messages, 5, config);
  state().addSessionSummary('a', summary);
  const target = { kind: 'revealedFacts', id: 'one', text: marker };
  assert.equal(state().editMemory(a.id, target, null, new Set()), true);
  await store.persist.rehydrate();
  state().addMessage('first', message('next', '下一轮'), message('response', '你好', 'assistant'));
  for (const companion of [state().currentCompanion, state().companions[0]]) {
    const prompt = buildStructuredTurnPrompt(companion);
    assert.ok(!prompt.includes(marker));
    assert.ok(prompt.includes('看书'));
    assert.ok(!JSON.stringify(companion.memory).includes(marker));
  }
  assert.equal(state().currentSession.messages[0].content, marker);
  await generateSessionSummary('first', state().currentSession.messages, 5, config);
  assert.ok(chat.mock.calls[0].arguments[0][0].content.includes(marker));
  assert.ok(!chat.mock.calls[1].arguments[0][0].content.includes(marker));
});

test('更正、忘记仅作用于当前伙伴和选中内容，拒绝空白更正和过期编辑', async () => {
  const target = { kind: 'sessionSummaries', id: 'one', text: marker };
  const summary = { id: 'one', summary: marker, keyEvents: [marker], emotionTrend: '平静', timestamp: 1 };
  state().addSessionSummary('a', summary);
  state().addSessionSummary('b', summary);
  state().addEmotionalMemory('a', { id: 'two', content: '情绪', emotion: 'happy', timestamp: 1 });
  const skip = new Set([JSON.stringify(['first', 'user'])]);
  assert.equal(state().editMemory('a', target, '  ', skip), false);
  state().setCurrentCompanion(state().companions[1]);
  assert.equal(state().editMemory('a', target, null, skip), false);
  state().setCurrentCompanion(state().companions[0]);
  assert.equal(state().editMemory('a', target, '更正后的摘要', skip), true);
  assert.equal(state().editMemory('a', target, null, skip), false);
  assert.equal(state().editMemory('a', { ...target, text: '更正后的摘要' }, null, skip), true);
  await store.persist.rehydrate();
  assert.equal(state().currentCompanion.memory.sessionSummaries.length, 0);
  assert.equal(state().currentCompanion.memory.recentContext[0].content, marker);
  assert.equal(state().currentCompanion.memory.emotionalMemories[0].content, '情绪');
  assert.equal(state().companions[1].memory.sessionSummaries[0].summary, marker);
});
