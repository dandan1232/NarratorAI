import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { planMemoryEdit, type MemoryTarget } from '../utils/memoryEdit';
import {
  AppState, CompanionState, User, Companion, ChatSession, Message, Memory, Voice,
  CharacterCard, AffectionSystem, AffectionLevel, DailyTask, RevealedFact, SessionSummary, EmotionalMemory,
  RelationshipDimensions, RelationshipLevel, EmotionalState, EmotionalHistoryEntry,
  WorldState, ModelConfig
} from '../types';
import {
  createInitialCharacterCard,
  createInitialAffection,
  createInitialMemory,
  createInitialRelationshipSystem,
  createInitialEmotionalDepthSystem,
  getRandomOpeningStrategy,
  createInitialAchievementSystem,
  createInitialWorldState,
  shouldResetDailyTasks,
} from '../utils/characterAnalyzer';

// 好感度等级计算
function calculateAffectionLevel(points: number): AffectionLevel {
  if (points <= 150) return 'stranger';
  if (points <= 300) return 'acquaintance';
  if (points <= 500) return 'friendly';
  if (points <= 700) return 'close';
  if (points <= 900) return 'crush';
  return 'lover';
}

// 迁移旧数据：确保伴侣有所有必需字段
function migrateCompanion(companion: any): Companion {
  // 迁移 emotionalState：补充 stressSources 和 lastStressDecay
  let emotionalDepth = companion.emotionalDepth || createInitialEmotionalDepthSystem();
  if (emotionalDepth.state && !emotionalDepth.state.stressSources) {
    emotionalDepth = {
      ...emotionalDepth,
      state: {
        ...emotionalDepth.state,
        stressSources: [],
        lastStressDecay: emotionalDepth.state.lastStressDecay || Date.now(),
      },
    };
  }

  // 迁移 affection：补充 lastDailyReset
  let affection = companion.affection || createInitialAffection();
  if (affection.lastDailyReset === undefined) {
    affection = { ...affection, lastDailyReset: Date.now() };
  }

  const worldState = {
    ...createInitialWorldState(),
    ...(companion.worldState || {}),
  };

  return {
    ...companion,
    characterCard: companion.characterCard || createInitialCharacterCard(),
    affection,
    memory: {
      ...createInitialMemory(),
      ...(companion.memory || {}),
    },
    relationshipSystem: companion.relationshipSystem || createInitialRelationshipSystem(),
    emotionalDepth,
    openingStrategy: companion.openingStrategy || getRandomOpeningStrategy(),
    achievements: companion.achievements || createInitialAchievementSystem(),
    worldState,
  };
}

// 近期上下文只是会话文字的副本。核对归属和原文，避免会话间消息 ID 重复时误删。
function pruneRecentContext(companion: Companion, sessions: ChatSession[]): Companion {
  const recentContext = companion.memory.recentContext.filter(cached =>
    sessions.some(session => session.companionId === companion.id &&
      session.messages.some(message =>
        !message.omitFromContext && message.id === cached.id && message.timestamp === cached.timestamp &&
        message.role === cached.role && message.content === cached.content
      )
    )
  );
  if (recentContext.length === companion.memory.recentContext.length) return companion;
  return { ...companion, memory: { ...companion.memory, recentContext } };
}

function removeChatData(state: CompanionState, sessionId: string, messageId: string | null) {
  const session = state.sessions.find(s => s.id === sessionId);
  if (!session) return state;
  const updated = messageId === null
    ? null
    : { ...session, messages: session.messages.filter(m => m.id !== messageId) };
  const sessions = updated
    ? state.sessions.map(s => s.id === sessionId ? updated : s)
    : state.sessions.filter(s => s.id !== sessionId);
  const sync = (c: Companion) => c.id === session.companionId ? pruneRecentContext(c, sessions) : c;
  return {
    sessions,
    currentSession: state.currentSession?.id === sessionId ? updated : state.currentSession,
    companions: state.companions.map(sync),
    currentCompanion: state.currentCompanion && sync(state.currentCompanion),
  };
}

interface AppStore extends AppState, CompanionState {
  // User actions
  setUser: (user: User) => void;
  updateUserPreferences: (preferences: Partial<User['preferences']>) => void;

  // Companion actions
  setCompanions: (companions: Companion[]) => void;
  addCompanion: (companion: Companion) => void;
  updateCompanion: (id: string, updates: Partial<Companion>) => void;
  deleteCompanion: (id: string) => void;
  setCurrentCompanion: (companion: Companion | null) => void;

  // Chat actions
  setSessions: (sessions: ChatSession[]) => void;
  addSession: (session: ChatSession) => void;
  updateSession: (id: string, updates: Partial<ChatSession>) => void;
  deleteSession: (id: string) => void;
  setCurrentSession: (session: ChatSession | null) => void;
  addMessage: (sessionId: string, ...messages: Message[]) => void;
  updateMessage: (sessionId: string, messageId: string, updates: Partial<Message>) => void;
  deleteMessage: (sessionId: string, messageId: string) => void;

  // Memory actions
  setMemories: (memories: Memory[]) => void;
  addMemory: (memory: Memory) => void;
  deleteMemory: (id: string) => void;

  // Voice actions
  setVoices: (voices: Voice[]) => void;
  addVoice: (voice: Voice) => void;
  deleteVoice: (id: string) => void;

  // App actions
  setCurrentView: (view: AppState['currentView']) => void;
  setInitialized: (initialized: boolean) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  updateModelConfig: (config: Partial<ModelConfig>) => void;
  reset: () => void;

  // Phase 1: CyberPersona 设计理念
  // 角色卡相关
  updateCharacterCard: (companionId: string, updates: Partial<CharacterCard>) => void;
  addRevealedFact: (companionId: string, fact: RevealedFact) => void;

  // 好感度相关
  addAffectionPoints: (companionId: string, points: number) => void;
  completeDailyTask: (companionId: string, taskId: string) => DailyTask | undefined;
  resetDailyTasks: (companionId: string) => void;

  // 记忆相关
  addSessionSummary: (companionId: string, summary: SessionSummary) => void;
  addEmotionalMemory: (companionId: string, memory: EmotionalMemory) => void;
  editMemory: (companionId: string, target: MemoryTarget, replacement: string | null, excluded: ReadonlySet<string>) => boolean;

  // Phase 2: 深化体验
  // 关系系统相关
  updateRelationshipDimensions: (companionId: string, updates: Partial<RelationshipDimensions>) => void;

  // 情绪深度系统相关
  updateEmotionalState: (companionId: string, updates: Partial<EmotionalState>) => void;
  addEmotionalHistoryEntry: (companionId: string, entry: EmotionalHistoryEntry) => void;

  // 世界观相关
  updateWorldState: (companionId: string, updates: Partial<WorldState>) => void;

  // 成就系统相关
  unlockAchievement: (companionId: string, achievementId: string) => void;
  unlockCharacterCardAchievement: (companionId: string, category: string) => void;
}

const initialState: AppState & {
  companions: Companion[];
  currentCompanion: Companion | null;
  sessions: ChatSession[];
  currentSession: ChatSession | null;
  memories: Memory[];
  voices: Voice[];
  isLoading: boolean;
  error: string | null;
} = {
  user: null,
  isInitialized: false,
  currentView: 'welcome',
  modelConfig: {
    baseUrl: '',
    apiKey: '',
    model: '',
    apiFormat: 'mimo',
  },
  companions: [],
  currentCompanion: null,
  sessions: [],
  currentSession: null,
  memories: [],
  voices: [],
  isLoading: false,
  error: null,
};

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      // User actions
      setUser: (user) => set({ user }),
      updateUserPreferences: (preferences) =>
        set((state) => ({
          user: state.user
            ? { ...state.user, preferences: { ...state.user.preferences, ...preferences } }
            : null,
        })),

      // Companion actions
      setCompanions: (companions) => set({ companions }),
      addCompanion: (companion) =>
        set((state) => ({ companions: [...state.companions, companion] })),
      updateCompanion: (id, updates) =>
        set((state) => ({
          companions: state.companions.map((c: Companion) => (c.id === id ? { ...c, ...updates } : c)),
          currentCompanion:
            state.currentCompanion?.id === id
              ? { ...state.currentCompanion, ...updates }
              : state.currentCompanion,
        })),
      deleteCompanion: (id) =>
        set((state) => ({
          companions: state.companions.filter((c: Companion) => c.id !== id),
          currentCompanion: state.currentCompanion?.id === id ? null : state.currentCompanion,
        })),
      setCurrentCompanion: (companion) => set({ currentCompanion: companion }),

      // Chat actions
      setSessions: (sessions) => set({ sessions }),
      addSession: (session) =>
        set((state) => ({ sessions: [...state.sessions, session] })),
      updateSession: (id, updates) =>
        set((state) => ({
          sessions: state.sessions.map((s: ChatSession) => (s.id === id ? { ...s, ...updates } : s)),
          currentSession:
            state.currentSession?.id === id
              ? { ...state.currentSession, ...updates }
              : state.currentSession,
        })),
      deleteSession: (id) => set((state) => removeChatData(state, id, null)),
      setCurrentSession: (session) => set({ currentSession: session }),
      addMessage: (sessionId, ...messages) =>
        set((state) => {
          const session = state.sessions.find((s: ChatSession) => s.id === sessionId);
          if (!session) return state;
          const updatedMessages = [...session.messages, ...messages];
          // 模型只读取近期文字，避免把图片在伙伴记忆中再存一份。
          const updatedRecentContext = updatedMessages.slice(-10).filter(m => !m.omitFromContext).map(({ id, role, content, timestamp }) => ({
            id, role, content, timestamp,
          }));

          return {
            sessions: state.sessions.map((s: ChatSession) =>
              s.id === sessionId
                ? { ...s, messages: updatedMessages, updatedAt: Date.now() }
                : s
            ),
            currentSession:
              state.currentSession?.id === sessionId
                ? {
                    ...state.currentSession,
                    messages: updatedMessages,
                    updatedAt: Date.now(),
                  }
                : state.currentSession,
            companions: state.companions.map((c: Companion) =>
              session && c.id === session.companionId
                ? {
                    ...c,
                    memory: {
                      ...c.memory,
                      recentContext: updatedRecentContext,
                    },
                  }
                : c
            ),
            currentCompanion:
              state.currentCompanion && session && state.currentCompanion.id === session.companionId
                ? {
                    ...state.currentCompanion,
                    memory: {
                      ...state.currentCompanion.memory,
                      recentContext: updatedRecentContext,
                    },
                  }
                : state.currentCompanion,
          };
        }),
      updateMessage: (sessionId, messageId, updates) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  messages: s.messages.map((m: Message) =>
                    m.id === messageId ? { ...m, ...updates } : m
                  ),
                }
              : s
          ),
          currentSession:
            state.currentSession?.id === sessionId
              ? {
                  ...state.currentSession,
                  messages: state.currentSession.messages.map((m: Message) =>
                    m.id === messageId ? { ...m, ...updates } : m
                  ),
                }
              : state.currentSession,
        })),
      deleteMessage: (sessionId, messageId) =>
        set((state) => removeChatData(state, sessionId, messageId)),

      // Memory actions
      setMemories: (memories) => set({ memories }),
      addMemory: (memory) =>
        set((state) => ({ memories: [...state.memories, memory] as Memory[] })),
      deleteMemory: (id) =>
        set((state) => ({ memories: state.memories.filter((m: Memory) => m.id !== id) })),

      // Voice actions
      setVoices: (voices) => set({ voices }),
      addVoice: (voice) => set((state) => ({ voices: [...state.voices, voice] })),
      deleteVoice: (id) =>
        set((state) => ({ voices: state.voices.filter((v: Voice) => v.id !== id) })),

      // App actions
      setCurrentView: (view) => set({ currentView: view }),
      setInitialized: (initialized) => set({ isInitialized: initialized }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),
      updateModelConfig: (config) =>
        set((state) => ({
          modelConfig: {
            ...state.modelConfig,
            ...config,
          },
        })),
      reset: () => set(initialState),

      // Phase 1: CyberPersona 设计理念
      // 角色卡相关
      updateCharacterCard: (companionId, updates) =>
        set((state) => ({
          companions: state.companions.map((c: Companion) =>
            c.id === companionId
              ? { ...c, characterCard: { ...c.characterCard, ...updates } }
              : c
          ),
          currentCompanion:
            state.currentCompanion?.id === companionId
              ? { ...state.currentCompanion, characterCard: { ...state.currentCompanion.characterCard, ...updates } }
              : state.currentCompanion,
        })),

      addRevealedFact: (companionId, fact) =>
        set((state) => ({
          companions: state.companions.map((c: Companion) => {
            if (c.id !== companionId) return c;
            if (c.memory.revealedFacts.length >= 30) return c;
            return {
              ...c,
              memory: {
                ...c.memory,
                revealedFacts: [...c.memory.revealedFacts, fact],
              },
            };
          }),
          currentCompanion:
            state.currentCompanion?.id === companionId
              ? state.currentCompanion.memory.revealedFacts.length >= 30
                ? state.currentCompanion
                : {
                    ...state.currentCompanion,
                    memory: {
                      ...state.currentCompanion.memory,
                      revealedFacts: [...state.currentCompanion.memory.revealedFacts, fact],
                    },
                  }
              : state.currentCompanion,
        })),

      // 好感度相关
      addAffectionPoints: (companionId, points) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const newPoints = Math.min(1000, Math.max(0, companion.affection.points + points));
          const newLevel = calculateAffectionLevel(newPoints);

          const updatedAffection: AffectionSystem = {
            ...companion.affection,
            points: newPoints,
            level: newLevel,
            lastInteraction: Date.now(),
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, affection: updatedAffection } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, affection: updatedAffection }
                : state.currentCompanion,
          };
        }),

      completeDailyTask: (companionId, taskId) => {
        const affection = get().companions.find(c => c.id === companionId)?.affection;
        if (!affection) return;
        const task = affection.dailyTasks.find(t => t.id === taskId);
        if (!task || task.completed) return;

        const completedTask = { ...task, completed: true };
        get().updateCompanion(companionId, {
          affection: {
            ...affection,
            dailyTasks: affection.dailyTasks.map(t => t.id === taskId ? completedTask : t),
          },
        });
        return completedTask;
      },

      resetDailyTasks: (companionId) => {
        const affection = get().companions.find(c => c.id === companionId)?.affection;
        if (!affection || !shouldResetDailyTasks(affection.lastDailyReset)) return;
        get().updateCompanion(companionId, {
          affection: {
            ...affection,
            dailyTasks: affection.dailyTasks.map(t => ({ ...t, completed: false })),
            lastDailyReset: Date.now(),
          },
        });
      },

      // 记忆相关
      editMemory: (companionId, target, replacement, excluded) => {
        const state = get();
        const companion = state.currentCompanion;
        if (!companion || companion.id !== companionId || replacement?.trim() === '') return false;
        const plan = planMemoryEdit(companion, state.sessions, target, replacement?.trim() ?? null, excluded);
        if (!plan) return false;
        const { memory, characterCard, sessions } = plan;
        const updated = pruneRecentContext({ ...companion, memory, characterCard }, sessions);
        set({
          companions: state.companions.map(c => c.id === companionId ? updated : c),
          currentCompanion: updated,
          sessions,
          currentSession: sessions.find(s => s.id === state.currentSession?.id) ?? state.currentSession,
        });
        return true;
      },
      addSessionSummary: (companionId, summary) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          // 保持最近 5 次会话摘要
          const updatedSummaries = [...companion.memory.sessionSummaries, summary]
            .sort((a, b) => a.timestamp - b.timestamp)
            .slice(-5);

          const updatedMemory = {
            ...companion.memory,
            sessionSummaries: updatedSummaries,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, memory: updatedMemory } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, memory: updatedMemory }
                : state.currentCompanion,
          };
        }),

      addEmotionalMemory: (companionId, memory) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          // 保持长期情绪记忆的可控上限
          const updatedMemories = [...companion.memory.emotionalMemories, memory].slice(-100);

          const updatedMemory = {
            ...companion.memory,
            emotionalMemories: updatedMemories,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, memory: updatedMemory } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, memory: updatedMemory }
                : state.currentCompanion,
          };
        }),

      // Phase 2: 深化体验
      // 关系系统相关
      updateRelationshipDimensions: (companionId, updates) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const newDimensions = { ...companion.relationshipSystem.dimensions };
          (Object.keys(updates) as Array<keyof RelationshipDimensions>).forEach((key) => {
            const delta = updates[key] ?? 0;
            newDimensions[key] = Math.max(0, Math.min(100, newDimensions[key] + delta));
          });

          // 计算整体关系等级
          const avg = (newDimensions.trust + newDimensions.security + newDimensions.closeness + newDimensions.neediness + newDimensions.possessiveness) / 5;
          let overallLevel: RelationshipLevel = 'frozen';
          if (avg >= 81) overallLevel = 'full';
          else if (avg >= 61) overallLevel = 'high';
          else if (avg >= 41) overallLevel = 'medium';
          else if (avg >= 21) overallLevel = 'low';

          const updatedRelationshipSystem = {
            ...companion.relationshipSystem,
            dimensions: newDimensions,
            overallLevel,
            lastUpdate: Date.now(),
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, relationshipSystem: updatedRelationshipSystem } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, relationshipSystem: updatedRelationshipSystem }
                : state.currentCompanion,
          };
        }),

      // 情绪深度系统相关
      updateEmotionalState: (companionId, updates) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const updatedState = { ...companion.emotionalDepth.state, ...updates };

          const updatedEmotionalDepth = {
            ...companion.emotionalDepth,
            state: updatedState,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, emotionalDepth: updatedEmotionalDepth } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, emotionalDepth: updatedEmotionalDepth }
                : state.currentCompanion,
          };
        }),

      addEmotionalHistoryEntry: (companionId, entry) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          // 保持最近 50 条情绪历史
          const updatedHistory = [...companion.emotionalDepth.history, entry].slice(-50);

          const updatedEmotionalDepth = {
            ...companion.emotionalDepth,
            history: updatedHistory,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, emotionalDepth: updatedEmotionalDepth } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, emotionalDepth: updatedEmotionalDepth }
                : state.currentCompanion,
          };
        }),

      // 世界观相关
      updateWorldState: (companionId, updates) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const updatedWorldState = { ...companion.worldState, ...updates };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, worldState: updatedWorldState } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, worldState: updatedWorldState }
                : state.currentCompanion,
          };
        }),

      // 成就系统相关
      unlockAchievement: (companionId, achievementId) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const updatedAchievements = companion.achievements.achievements.map((a) =>
            a.id === achievementId ? { ...a, unlocked: true, unlockedAt: Date.now() } : a
          );

          const totalPoints = updatedAchievements
            .filter((a) => a.unlocked)
            .reduce((sum, a) => sum + a.reward, 0);

          const updatedAchievementSystem = {
            ...companion.achievements,
            achievements: updatedAchievements,
            totalPoints,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, achievements: updatedAchievementSystem } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, achievements: updatedAchievementSystem }
                : state.currentCompanion,
          };
        }),

      unlockCharacterCardAchievement: (companionId, category) =>
        set((state) => {
          const companion = state.companions.find((c: Companion) => c.id === companionId);
          if (!companion) return state;

          const updatedAchievements = companion.achievements.characterCardAchievements.map((a) =>
            a.category === category ? { ...a, unlocked: true, unlockedAt: Date.now() } : a
          );

          const updatedAchievementSystem = {
            ...companion.achievements,
            characterCardAchievements: updatedAchievements,
          };

          return {
            companions: state.companions.map((c: Companion) =>
              c.id === companionId ? { ...c, achievements: updatedAchievementSystem } : c
            ),
            currentCompanion:
              state.currentCompanion?.id === companionId
                ? { ...state.currentCompanion, achievements: updatedAchievementSystem }
                : state.currentCompanion,
          };
        }),
    }),
    {
      name: 'narrator-ai-storage',
      partialize: (state) => ({
        user: state.user,
        companions: state.companions,
        currentCompanion: state.currentCompanion,
        sessions: state.sessions,
        currentSession: state.currentSession,
        memories: state.memories,
        voices: state.voices,
        isInitialized: state.isInitialized,
        modelConfig: state.modelConfig,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && !state.modelConfig) {
          state.modelConfig = initialState.modelConfig;
        } else if (state?.modelConfig) {
          const hasBaseUrl = Boolean(state.modelConfig.baseUrl?.trim());
          const hasApiKey = Boolean(state.modelConfig.apiKey?.trim());
          const hasModel = Boolean(state.modelConfig.model?.trim());
          state.modelConfig = {
            ...initialState.modelConfig,
            ...state.modelConfig,
            baseUrl: state.modelConfig.baseUrl?.trim() || '',
            apiKey: state.modelConfig.apiKey?.trim() || '',
            model: hasBaseUrl && hasApiKey && hasModel ? state.modelConfig.model.trim() : '',
          };
        }
        if (state?.companions) {
          // 旧版本删除消息后可能留下缓存，刷新时也要在首次请求前剔除。
          const restore = (c: Companion) => pruneRecentContext(migrateCompanion(c), state.sessions);
          state.companions = state.companions.map(restore);
          if (state.currentCompanion) {
            state.currentCompanion = restore(state.currentCompanion);
          }
        }
      },
    }
  )
);
