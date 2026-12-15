import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import VoicePanel from '../components/VoicePanel';
import { CompanionAvatar } from '../components/CompanionAvatar';
import { FigureStage } from '../components/FigureStage';
import { getFigure, moods } from '../figures/catalog';
import { useReadAloud } from '../hooks/useReadAloud';
import { useChatTurn } from '../hooks/useChatTurn';
import { useAppStore } from '../stores/useAppStore';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Mic,
  Phone,
  Home,
  Image,
  Smile,
  MoreVertical,
  Volume2,
  Square,
  Box,
  Shirt,
  ChevronDown,
  Copy,
  Trash2,
  X,
} from 'lucide-react';
import { Message, RevealedFact } from '../types';
import { useSticker } from '../hooks/useSticker';
import { getWorldState, calculateStressDecay, getDailyMessageCount } from '../utils/characterAnalyzer';
import { fetchWttrWeather } from '../utils/worldSync';
import { AffectionDisplay } from '../components/AffectionDisplay';
import { RelationshipPanel } from '../components/RelationshipPanel';
import { CollectionToast } from '../components/CollectionToast';
import { AchievementToast } from '../components/AchievementToast';
import { TaskToast } from '../components/TaskToast';

// 日期格式化
function formatDateLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0);
  const days = Math.floor(diff / 86400000);
  if (days === 0) return '今天';
  if (days === 1) return '昨天';
  if (days < 7) return `${days}天前`;
  return date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}

// 判断是否需要显示日期分隔线
function shouldShowDateSeparator(current: Message, previous: Message | undefined): boolean {
  if (!previous) return true;
  const currDate = new Date(current.timestamp).toDateString();
  const prevDate = new Date(previous.timestamp).toDateString();
  return currDate !== prevDate;
}

// 快捷回复生成
function getQuickReplies(lastMessage: string): string[] {
  const replies: string[] = [];
  const lower = lastMessage.toLowerCase();

  if (lower.includes('?') || lower.includes('？') || lower.includes('吗') || lower.includes('呢') || lower.includes('什么') || lower.includes('怎么') || lower.includes('为什么')) {
    replies.push('嗯嗯，说得对', '让我想想', '继续说说');
  } else if (lower.includes('开心') || lower.includes('高兴') || lower.includes('哈哈') || lower.includes('笑')) {
    replies.push('哈哈哈', '你好可爱', '继续说');
  } else if (lower.includes('难过') || lower.includes('伤心') || lower.includes('哭') || lower.includes('委屈')) {
    replies.push('抱抱你', '别难过', '我在这里');
  } else if (lower.includes('想你') || lower.includes('喜欢') || lower.includes('爱') || lower.includes('宝贝')) {
    replies.push('我也想你', '么么哒', '你最好了');
  } else {
    replies.push('继续说', '然后呢？', '换个话题');
  }

  return replies.slice(0, 3);
}

const starters = [
  { label: '听我说说', draft: '今天我想先说说心里话，你能先听我说完吗？' },
  { label: '轻松聊聊', draft: '我想放松一下，你来挑个有趣的轻松话题吧。' },
  { label: '一起想办法', draft: '我有件事拿不定主意，想和你一起理一理。' },
];

// 常用表情
const EMOJI_LIST = [
  '😊', '😂', '🥰', '😍', '🤗', '😘', '💕', '🥺',
  '😭', '🤣', '😌', '😏', '🤔', '😮', '😢', '😤',
  '🥰', '😴', '🫣', '🤭', '😋', '🤪', '😎', '🥺',
  '👍', '👋', '🤝', '💪', '❤️', '🔥', '⭐', '🎉',
  '☕', '🌙', '☀️', '🌸', '🎵', '📱', '💬', '✅',
];

export default function ChatPage() {
  const [inputText, setInputText] = useState('');
  const [voiceMode, setVoiceMode] = useState<'call' | 'dictate' | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const lastCareKey = useRef<string>();
  const [hideFigure, setHideFigure] = useState(false);
  const [live, setLive] = useState(false);
  const [newFact, setNewFact] = useState<RevealedFact | null>(null);
  const [showPanel, setShowPanel] = useState(false);
  const [newAchievement, setNewAchievement] = useState<{ name: string; icon: string; reward: number } | null>(null);
  const [newTask, setNewTask] = useState<{ name: string; reward: number } | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ messageId: string; x: number; y: number; content: string } | null>(null);
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null); // base64 data URL
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { getStickerForText } = useSticker();
  const { currentSession, outgoing, sendError, isTyping, setTurn, sendTurn } = useChatTurn();

  const {
    user, currentCompanion, updateMessage, deleteMessage, updateWorldState,
    updateEmotionalState: updateEmotionalStateStore, resetDailyTasks,
  } = useAppStore();

  const { speaking, toggle, stop, play, error: voiceError } = useReadAloud(currentCompanion?.id);
  const canRead = user?.preferences.ttsEnabled !== false;

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
    };
  }, [stop]);

  useEffect(() => {
    const text = location.state?.careDraft;
    if (typeof text !== 'string' || lastCareKey.current === location.key) return;
    lastCareKey.current = location.key;
    setInputText(draft => draft ? draft + '\n' + text : text);
    navigate('/chat', { replace: true, state: null });
    inputRef.current?.focus();
  }, [location, navigate]);

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!showScrollBtn) {
      scrollToBottom();
    }
  }, [currentSession?.messages, outgoing, sendError, showScrollBtn, scrollToBottom]);

  // Detect scroll position for scroll-to-bottom button
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
      setShowScrollBtn(!isNearBottom);
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu]);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = inputRef.current;
    if (textarea) {
      textarea.style.height = '48px';
      if (inputText) textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
    }
  }, [inputText]);

  // Update world state (time, season) on mount and trigger stress decay
  useEffect(() => {
    if (!currentCompanion) return;

    const newWorldState = getWorldState();
    // Preserve user-set weather and location, update auto-detected fields
    updateWorldState(currentCompanion.id, {
      timeOfDay: newWorldState.timeOfDay,
      hour: newWorldState.hour,
      season: newWorldState.season,
      dayOfWeek: newWorldState.dayOfWeek,
      festival: newWorldState.festival,
    });

    if (currentCompanion.worldState.locationCollapsed && currentCompanion.worldState.cityName) {
      fetchWttrWeather(currentCompanion.worldState.cityName).then((weatherResult) => {
        if (!weatherResult) return;
        updateWorldState(currentCompanion.id, {
          weather: weatherResult.weather,
        });
      });
    }

    // Stress decay
    const { stressLevel, lastStressDecay } = calculateStressDecay(
      currentCompanion.emotionalDepth.state.stressLevel,
      currentCompanion.emotionalDepth.state.lastStressDecay,
      Date.now()
    );
    if (stressLevel !== currentCompanion.emotionalDepth.state.stressLevel) {
      updateEmotionalStateStore(currentCompanion.id, {
        stressLevel,
        lastStressDecay,
      });
    }

    // 每日任务重置（凌晨 3:00 后）
    resetDailyTasks(currentCompanion.id);
  }, [currentCompanion?.id, currentCompanion?.worldState?.cityName]);

  const handleSend = async (text?: string, retry?: Message, voice = false): Promise<string | undefined> => {
    const result = await sendTurn({
      text: text ?? (voice ? '' : inputText),
      retry,
      voice,
      imageUrl: pendingImage,
      onStart: () => {
        if (!retry && !voice) {
          setInputText('');
          setPendingImage(null);
        }
        setQuickReplies([]);
      },
    });
    if (!result) return;
    const { assistantMessage, task, fact, achievement } = result;
    setQuickReplies(getQuickReplies(assistantMessage.content));
    if (!voice && retry?.inputMode !== 'voice' && currentSession) {
      if (canRead && user?.preferences.readChatReplies && !document.hidden && !document.querySelector('dialog[open]')) {
        play(assistantMessage.content);
      }
      void getStickerForText(assistantMessage.content).then(stickerUrl => {
        if (stickerUrl) updateMessage(currentSession.id, assistantMessage.id, { stickerUrl });
      }).catch(() => console.warn('表情包未能保存。'));
    }
    if (fact) {
      setNewFact(fact);
      setTimeout(() => setNewFact(null), 3000);
    }
    if (achievement) {
      setNewAchievement(achievement);
      setTimeout(() => setNewAchievement(null), 3000);
    }
    if (task) {
      setNewTask(task);
      setTimeout(() => setNewTask(null), 3000);
    }
    return assistantMessage.content;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleContextMenu = (e: React.MouseEvent, message: Message) => {
    e.preventDefault();
    setContextMenu({
      messageId: message.id,
      x: e.clientX,
      y: e.clientY,
      content: message.content,
    });
  };

  const handleCopyText = () => {
    if (contextMenu) {
      navigator.clipboard.writeText(contextMenu.content);
      setContextMenu(null);
    }
  };

  const handleDeleteMsg = () => {
    if (contextMenu && currentSession) {
      deleteMessage(currentSession.id, contextMenu.messageId);
      setContextMenu(null);
    }
  };

  const insertEmoji = (emoji: string) => {
    const textarea = inputRef.current;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newText = inputText.slice(0, start) + emoji + inputText.slice(end);
      setInputText(newText);
      // 光标移到表情后面
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + emoji.length;
        textarea.focus();
      }, 0);
    } else {
      setInputText(inputText + emoji);
    }
    setShowEmojiPicker(false);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setPendingImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openVoice = (mode: 'call' | 'dictate') => {
    stop();
    setVoiceMode(mode);
  };

  if (!currentCompanion) {
    return (
      <div className="h-full flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-gradient-to-br from-orange-200 to-amber-200 dark:from-orange-800 dark:to-amber-800 flex items-center justify-center">
            <Smile className="w-12 h-12 text-orange-400 dark:text-orange-300" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
            选择一个伙伴开始聊天
          </h2>
          <p className="text-gray-600 dark:text-gray-400">
            从左侧选择一个陪伴伙伴，或者创建一个新的
          </p>
        </motion.div>
      </div>
    );
  }

  const figure = getFigure(currentCompanion.figure);
  const showFigure = !!figure && !hideFigure && !showPanel;
  const emotion = currentCompanion.emotionalDepth.state.currentEmotion;
  const history = currentSession?.messages ?? [];
  const visibleMessages = outgoing && !history.some(item => item.id === outgoing.id) ? [...history, outgoing] : history;
  const toggleVoice = () => toggle([...history].reverse().find(item => item.role === 'assistant')?.content ?? '');

  return (
    <div className="h-full relative flex">
      {voiceMode && <VoicePanel mode={voiceMode} companion={currentCompanion}
        onSend={text => handleSend(text, undefined, true)} onClose={() => setVoiceMode(null)}
        onDictation={text => {
          setInputText(draft => draft + text);
          requestAnimationFrame(() => inputRef.current?.focus());
        }} />}
      {/* Main Chat Area */}
      <div className={`min-w-0 flex-1 flex flex-col ${showFigure ? 'xl:mr-[330px]' : ''}`}>
        {/* Chat Header */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="py-3 pl-16 pr-2 md:px-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl border-b border-white/20 dark:border-gray-700/50 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex min-w-0 items-center gap-2 md:gap-4">
              <Link to="/settings#companion-settings" title="更换形象" className="shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-orange-200 to-amber-200 dark:from-orange-800 dark:to-amber-800 flex items-center justify-center text-2xl overflow-hidden">
                <CompanionAvatar companion={currentCompanion} />
              </Link>
              <div className="min-w-0">
                <h2 className="font-semibold truncate text-gray-800 dark:text-gray-100">
                  {currentCompanion.name}
                </h2>
                <div className="hidden min-[445px]:block"><AffectionDisplay affection={currentCompanion.affection} /></div>
                <span className="block min-[445px]:hidden text-xs text-gray-500 dark:text-gray-300 truncate">好感 {currentCompanion.affection.points}</span>
              </div>
            </div>

            <div className="flex items-center md:gap-2 shrink-0 text-gray-600 dark:text-gray-300">
              <button title="语音通话" aria-label="语音通话" onClick={() => openVoice('call')}
                disabled={isTyping || !currentSession || !!sendError}
                className="flex items-center gap-1.5 p-2 rounded-xl text-orange-800 bg-orange-100 hover:bg-orange-200 dark:text-orange-200 dark:bg-orange-900/50 disabled:opacity-50">
                <Phone size={19} /><span className="hidden lg:inline text-sm">语音通话</span>
              </button>
              {figure ? (
                <button title={showFigure ? '收起 3D 伙伴' : '显示 3D 伙伴'} aria-expanded={showFigure}
                  onClick={() => { setHideFigure(showFigure); setShowPanel(false); }}
                  className={`p-2 rounded-lg ${showFigure ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' : ''}`}>
                  <Box size={20} />
                </button>
              ) : (
                <Link to="/settings#companion-settings" title="选择 3D 形象" className="p-2 flex items-center gap-1 text-sm"><Box size={20} /><span className="hidden sm:inline">选择形象</span></Link>
              )}
              {canRead && <button title={speaking ? '停止朗读' : '朗读最新回复'} onClick={toggleVoice} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                {speaking ? <Square className="w-5 h-5 text-orange-600" /> : <Volume2 className="w-5 h-5" />}
              </button>}
              <button
                onClick={() => setShowPanel(!showPanel)}
                className={`p-2 rounded-lg transition-colors ${
                  showPanel ? 'bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400'
                }`}
                title="关系档案"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
            </div>
          </div>
        </motion.div>

        {voiceError && <p role="status" className="p-2 text-center text-sm bg-amber-50 text-amber-900">{voiceError}</p>}

        {showFigure && (
          <aside className="flex items-center justify-center gap-3 px-2 py-1 border-white/50 bg-white/40 dark:bg-slate-900/40 xl:border-l xl:absolute xl:inset-y-0 xl:right-0 xl:w-[330px] xl:flex-col xl:gap-6">
            <FigureStage figure={figure.id} emotion={emotion} thinking={isTyping} speaking={speaking}
              onAvailability={setLive}
              className="h-[clamp(80px,21dvh,190px)] w-[45%] max-w-[195px] xl:max-w-none xl:w-full xl:h-[min(50dvh,410px)]" />
            <div className="flex flex-col gap-2 items-center text-sm">
              <p role="status" className="flex items-center gap-2 font-medium text-gray-800 dark:text-gray-100">
                <span className="w-2 h-2 bg-emerald-500 rounded-full" />
                {speaking ? '正在朗读' : isTyping ? '正在思考' : `心情 · ${moods[emotion] ?? '平静'}`}
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-400">{live ? '轻点挥手 · 拖动旋转' : '静态形象'}</p>
              <div className="flex gap-1 text-orange-800 dark:text-orange-300">
                <Link to="/room" className="flex items-center gap-1 p-1.5 rounded-xl bg-orange-100 dark:bg-orange-900/50">
                  <Home size={16} />小屋
                </Link>
                <Link to="/settings#companion-settings" className="flex items-center gap-1 p-1.5 rounded-xl hover:bg-orange-100 dark:hover:bg-gray-700">
                  <Shirt size={16} />更换形象
                </Link>
              </div>
            </div>
          </aside>
        )}

        {/* Messages Area */}
        <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-3 md:p-6 space-y-4 relative">
          <AnimatePresence>
            {visibleMessages.map((message: Message, index: number) => {
              const prevMessage = index > 0 ? visibleMessages[index - 1] : undefined;
              const showDate = shouldShowDateSeparator(message, prevMessage);

              return (
                <div key={message.id}>
                  {/* Date Separator */}
                  {showDate && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center justify-center my-4"
                    >
                      <div className="px-4 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-xs text-gray-500 dark:text-gray-400">
                        {formatDateLabel(message.timestamp)}
                      </div>
                    </motion.div>
                  )}

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`flex ${
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {message.role === 'assistant' ? (
                      <div className="flex items-start gap-2 max-w-[86%]">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-200 to-amber-200 dark:from-orange-800 dark:to-amber-800 flex items-center justify-center text-lg shrink-0 overflow-hidden">
                          <CompanionAvatar companion={currentCompanion} />
                        </div>
                        <div className="message-stack min-w-0">
                          <div className="flex items-center gap-2 mb-1 px-1">
                            <span className="truncate text-sm font-medium text-gray-600 dark:text-gray-300">
                              {currentCompanion.name}
                            </span>
                            <span className="text-xs text-gray-400 dark:text-gray-500">
                              {new Date(message.timestamp).toLocaleTimeString('zh-CN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div
                            className="message-bubble assistant cursor-pointer select-text"
                            onContextMenu={(e) => handleContextMenu(e, message)}
                          >
                            <p className="whitespace-pre-wrap">{message.content}</p>

                            {message.imageUrl && (
                              <div className="mt-2">
                                <img
                                  src={message.imageUrl}
                                  alt="图片"
                                  className="max-w-[240px] max-h-[240px] rounded-lg shadow-sm"
                                />
                              </div>
                            )}

                            {message.audioUrl && (
                              <div className="mt-2">
                                <audio controls preload="none" aria-label="播放语音" className="w-full" src={message.audioUrl} />
                              </div>
                            )}
                          </div>
                          {message.stickerUrl && (
                            <div className="mt-2 inline-flex max-w-[220px] rounded-2xl rounded-tl-md bg-white dark:bg-gray-800 p-2 shadow-sm border border-gray-100 dark:border-gray-700">
                              <img
                                src={message.stickerUrl}
                                alt="表情包"
                                className="max-w-[180px] max-h-[180px] rounded-xl object-contain"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="message-stack flex w-fit max-w-[86%] flex-col items-end gap-1">
                        <div
                          className="message-bubble user cursor-pointer select-text"
                          onContextMenu={message === outgoing ? undefined : (e) => handleContextMenu(e, message)}
                        >
                          <p className="whitespace-pre-wrap">{message.content}</p>

                          {message.imageUrl && (
                            <div className="mt-2">
                              <img
                                src={message.imageUrl}
                                alt="图片"
                                className="max-w-[240px] max-h-[240px] rounded-lg shadow-sm"
                              />
                            </div>
                          )}
                        </div>

                        <div className="px-1 text-xs text-gray-400 dark:text-gray-500">
                          {new Date(message.timestamp).toLocaleTimeString('zh-CN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    )}
                  </motion.div>
                </div>
              );
            })}
          </AnimatePresence>

          {/* Typing Indicator */}
          {isTyping && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex justify-start"
            >
              <div className="flex items-start gap-2 max-w-[86%]">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-200 to-amber-200 dark:from-orange-800 dark:to-amber-800 flex items-center justify-center text-lg shrink-0 overflow-hidden">
                  <CompanionAvatar companion={currentCompanion} />
                </div>
                <div className="message-stack min-w-0">
                  <div className="mb-1 px-1">
                    <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                      {currentCompanion.name}
                    </span>
                  </div>
                  <div className="message-bubble assistant">
                    <div className="flex items-center gap-2">
                      <div className="typing-indicator">
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {sendError && (
            <div role="alert" className="text-sm text-center text-red-800 bg-red-50 rounded-xl px-3 py-2">
              {sendError}
              {outgoing && <button className="underline p-1" onClick={() => handleSend(undefined, outgoing)}>重试</button>}
              <Link to="/settings" className="underline p-1">检查设置</Link>
              <button className="underline p-1" onClick={() => setTurn()}>关闭</button>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {history.length === 1 && history[0].role === 'assistant' && !outgoing && !inputText && (
          <div role="group" aria-label="选择开场白，填入输入框" className="flex gap-2 px-3 pb-3 sm:px-6 overflow-x-auto shrink-0">
            {starters.map(item => (
              <button key={item.label} title={item.draft}
                onClick={() => { setInputText(item.draft); inputRef.current?.focus(); }}
                className="whitespace-nowrap rounded-full border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900 hover:bg-orange-100 dark:bg-gray-800 dark:border-gray-600 dark:text-orange-200 sm:text-sm">
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Quick Replies */}
        <AnimatePresence>
          {quickReplies.length > 0 && !isTyping && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="px-3 sm:px-6 pb-2 flex gap-2 overflow-x-auto shrink-0"
            >
              {quickReplies.map((reply, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(reply)}
                  className="whitespace-nowrap px-3 py-2 rounded-full text-xs sm:text-sm bg-orange-50 dark:bg-orange-900/20 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-700 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition-colors"
                >
                  {reply}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Area */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="p-2 sm:p-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl border-t border-white/20 dark:border-gray-700/50 transition-colors"
        >
          <div className="flex items-end gap-1 sm:gap-4 max-w-4xl mx-auto">
            <div className="flex-1 min-w-0 relative">
              <div className="flex items-end rounded-2xl border-2 border-orange-200 bg-white transition-colors focus-within:border-orange-400 dark:border-gray-600 dark:bg-gray-700 dark:focus-within:border-orange-500">
                <textarea
                  ref={inputRef}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyPress}
                  placeholder="想说点什么？"
                  className="min-w-0 flex-1 resize-none bg-transparent px-4 py-3 text-gray-900 outline-none placeholder-gray-400 dark:text-gray-100 dark:placeholder-gray-500"
                  rows={1}
                  style={{ minHeight: '48px', maxHeight: '120px' }}
                />

                <div className="flex items-center gap-1 pb-2 pr-3">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    title="发送图片"
                  >
                    <Image className="w-5 h-5 text-gray-400" />
                  </button>
                  <button
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      showEmojiPicker ? 'bg-orange-100 dark:bg-orange-900/40' : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                    title="表情"
                  >
                    <Smile className={`w-5 h-5 ${showEmojiPicker ? 'text-orange-500' : 'text-gray-400'}`} />
                  </button>
                </div>
              </div>

              {/* Emoji Picker */}
              <AnimatePresence>
                {showEmojiPicker && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    className="absolute bottom-full right-0 z-30 mb-2 w-[292px] max-w-[calc(100vw-2rem)] p-3 rounded-2xl bg-white dark:bg-gray-800 shadow-xl border border-gray-200 dark:border-gray-700"
                  >
                    <div className="absolute -bottom-1.5 right-5 w-3 h-3 rotate-45 bg-white dark:bg-gray-800 border-r border-b border-gray-200 dark:border-gray-700" />
                    <div className="grid grid-cols-8 gap-1">
                      {EMOJI_LIST.map((emoji, i) => (
                        <button
                          key={i}
                          onClick={() => insertEmoji(emoji)}
                          className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-lg"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => openVoice('dictate')}
                className="p-3 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                title="语音输入" aria-label="语音输入"
              >
                <Mic className="w-5 h-5" />
              </button>

              <button
                onClick={() => handleSend()}
                aria-label="发送"
                disabled={isTyping || !inputText.trim()}
                className={`p-3 rounded-xl transition-all duration-200 ${
                  !isTyping && inputText.trim()
                    ? 'bg-gradient-to-r from-orange-500 to-amber-600 text-white hover:shadow-lg'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed'
                }`}
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="hidden sm:block mt-2 text-center">
            <p className="text-xs text-gray-400">
              按 Enter 发送，Shift + Enter 换行
            </p>
          </div>
        </motion.div>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageSelect}
        />

        {/* Image Preview */}
        <AnimatePresence>
          {pendingImage && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="mx-4 mb-2 relative inline-block"
            >
              <img
                src={pendingImage}
                alt="待发送图片"
                className="max-h-32 rounded-xl border border-gray-200 dark:border-gray-600"
              />
              <button
                onClick={() => setPendingImage(null)}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collection Toast */}
        <CollectionToast
          fact={newFact}
          onDismiss={() => setNewFact(null)}
        />

        {/* Achievement Toast */}
        <AchievementToast
          achievement={newAchievement}
          onDismiss={() => setNewAchievement(null)}
        />

        <TaskToast
          task={newTask}
          onDismiss={() => setNewTask(null)}
        />
      </div>

      {/* Scroll to Bottom Button */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={scrollToBottom}
            className="fixed bottom-24 right-8 w-10 h-10 rounded-full bg-white dark:bg-gray-700 shadow-lg border border-gray-200 dark:border-gray-600 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors z-20"
          >
            <ChevronDown className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Context Menu */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed z-50 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 py-1 min-w-[140px]"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={handleCopyText}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <Copy className="w-4 h-4" />
              复制文本
            </button>
            <button
              onClick={handleDeleteMsg}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              删除消息
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Relationship Panel */}
      <AnimatePresence>
        {showPanel && currentCompanion && (
          <RelationshipPanel
            companion={currentCompanion}
            userMessageCount={getDailyMessageCount(currentSession?.messages ?? [])}
            onClose={() => setShowPanel(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
