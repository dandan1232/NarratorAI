import { useState, useRef, useEffect, useCallback } from 'react';
import { CompanionAvatar } from '../components/CompanionAvatar';
import { FigureStage } from '../components/FigureStage';
import VoicePanel from '../components/VoicePanel';
import { getFigure } from '../figures/catalog';
import { useChatTurn } from '../hooks/useChatTurn';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../stores/useAppStore';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Mic, Send, Home } from 'lucide-react';
import { Message } from '../types';
import { TaskToast } from '../components/TaskToast';
import { AFFECTION_LEVEL_NAMES } from '../utils/characterAnalyzer';

const emotionEmoji: Record<string, string> = {
  happy: '😊', sad: '😢', angry: '😠', surprised: '😲', fearful: '😨',
  neutral: '😐', loving: '🥰', excited: '🤩', anxious: '😰', grateful: '🙏',
};

function getQuickReplies(lastMessage: string): string[] {
  const replies: string[] = [];
  const lower = lastMessage.toLowerCase();
  if (lower.includes('?') || lower.includes('？') || lower.includes('吗') || lower.includes('什么')) {
    replies.push('嗯嗯', '继续说', '然后呢');
  } else if (lower.includes('开心') || lower.includes('哈哈')) {
    replies.push('哈哈', '真好', '继续说');
  } else if (lower.includes('难过') || lower.includes('伤心')) {
    replies.push('抱抱', '别难过', '我在这');
  } else if (lower.includes('想你') || lower.includes('爱')) {
    replies.push('我也想你', '么么', '你最好了');
  } else {
    replies.push('继续说', '然后呢', '好的');
  }
  return replies.slice(0, 3);
}

export default function DrivePage() {
  const navigate = useNavigate();
  const [inputText, setInputText] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [callOpen, setCallOpen] = useState(false);
  const [showSelector, setShowSelector] = useState(false);
  const [newTask, setNewTask] = useState<{ name: string; reward: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { companions, currentCompanion, setCurrentCompanion, resetDailyTasks } = useAppStore();
  const { currentSession, isTyping, sendError, outgoing, sendTurn } = useChatTurn();

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [currentSession?.messages, scrollToBottom]);


  // Daily reset check
  useEffect(() => {
    if (!currentCompanion) return;
    resetDailyTasks(currentCompanion.id);
  }, [currentCompanion?.id]);

  const handleSend = async (text?: string, retry?: Message, voice = false): Promise<string | undefined> => {
    const result = await sendTurn({
      text: text ?? (voice ? '' : inputText),
      retry,
      voice,
      onStart: () => {
        if (!retry && !voice) {
          setInputText('');
          setShowInput(false);
        }
        setQuickReplies([]);
      },
    });
    if (!result) return;
    const { assistantMessage, task } = result;
    setQuickReplies(getQuickReplies(assistantMessage.content));
    if (task) {
      setNewTask(task);
      setTimeout(() => setNewTask(null), 3000);
    }
    return assistantMessage.content;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectCompanion = (companion: typeof companions[0]) => {
    setCurrentCompanion(companion);
    setQuickReplies([]);
    setShowSelector(false);
  };

  // Companion Selector Screen
  if (showSelector || !currentCompanion) {
    return (
      <div className="h-screen flex flex-col bg-gray-950 text-white select-none overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 shrink-0">
          <button
            onClick={() => {
              if (currentCompanion) setShowSelector(false);
              else navigate('/chat');
            }}
            className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="text-xl font-bold">选择伙伴</h1>
          <button
            onClick={() => navigate('/chat')}
            className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
          >
            <Home className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-8">
          {companions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <p className="text-xl mb-4">还没有伙伴</p>
              <button onClick={() => navigate('/chat')} className="px-6 py-3 bg-orange-500 rounded-xl text-lg text-white">
                去创建
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
              {companions.map((c) => (
                <motion.button
                  key={c.id}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleSelectCompanion(c)}
                  className={`flex flex-col items-center gap-3 p-5 rounded-2xl border-2 transition-all ${
                    currentCompanion?.id === c.id
                      ? 'border-orange-400 bg-orange-500/10'
                      : 'border-white/10 bg-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center overflow-hidden shadow-lg">
                    <div className="flex h-full w-full items-center justify-center text-4xl"><CompanionAvatar companion={c} /></div>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold">{c.name}</p>
                    <p className="text-sm text-gray-400 mt-1">{AFFECTION_LEVEL_NAMES[c.affection.level]}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const lastAssistantMsg = [...(currentSession?.messages || [])].reverse().find((m) => m.role === 'assistant');
  const currentEmotion = currentCompanion.emotionalDepth.state.currentEmotion;
  const figure = getFigure(currentCompanion.figure);

  return (
    <div className="h-screen flex flex-col bg-gray-950 text-white select-none overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 shrink-0">
        <button
          onClick={() => setShowSelector(true)}
          className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        <button
          onClick={() => setShowSelector(true)}
          className="flex items-center gap-2 text-lg hover:bg-white/10 px-3 py-2 rounded-xl transition-colors"
        >
          <span className="text-2xl">{emotionEmoji[currentEmotion] || '😐'}</span>
          <span className="text-gray-400">{AFFECTION_LEVEL_NAMES[currentCompanion.affection.level]}</span>
        </button>
        <button
          onClick={() => navigate('/chat')}
          className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <Home className="w-6 h-6" />
        </button>
      </div>

      {/* Center Area */}
      <div className="flex-1 flex flex-col items-center justify-start px-6 overflow-y-auto [&>*]:shrink-0 before:my-auto after:my-auto">
        {figure ? (
          <FigureStage figure={figure.id} emotion={currentEmotion} thinking={isTyping} className="w-full max-w-sm h-[clamp(128px,30dvh,320px)] mb-2" />
        ) : (
          <div className="mb-4 w-28 h-28 rounded-full bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center text-6xl overflow-hidden shadow-lg shadow-orange-500/20">
            <CompanionAvatar companion={currentCompanion} />
          </div>
        )}

        {/* Name */}
        <h1 className="text-2xl font-bold mb-6">{currentCompanion.name}</h1>
        {sendError && (
          <div role="alert" className="mb-4 text-center text-amber-200">
            {sendError}
            {outgoing && <button className="p-2 underline" onClick={() => handleSend(undefined, outgoing)}>重试</button>}
            <button className="p-2 underline" onClick={() => navigate('/chat')}>返回聊天查看</button>
          </div>
        )}

        {/* Latest Message */}
        <div className="w-full max-w-lg mb-6">
          <AnimatePresence mode="wait">
            {isTyping ? (
              <motion.div
                key="typing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-center"
              >
                <div className="flex items-center justify-center gap-2 text-gray-400">
                  <div className="flex gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-lg">思考中...</span>
                </div>
              </motion.div>
            ) : lastAssistantMsg ? (
              <motion.div
                key={lastAssistantMsg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-white/5 backdrop-blur rounded-2xl px-6 py-4 border border-white/10"
              >
                <p className="text-xl leading-relaxed text-center">{lastAssistantMsg.content}</p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Quick Replies */}
        <AnimatePresence>
          {quickReplies.length > 0 && !isTyping && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="flex gap-3 mb-6"
            >
              {quickReplies.map((reply, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(reply)}
                  className="px-6 py-3 rounded-full text-lg bg-white/10 hover:bg-orange-500/30 border border-white/20 hover:border-orange-400 transition-all"
                >
                  {reply}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Input Area */}
      <div className="px-6 pb-8 pt-4 shrink-0">
        <AnimatePresence>
          {showInput ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex items-center gap-3"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="输入消息..."
                autoFocus
                className="min-w-0 flex-1 px-5 py-4 rounded-2xl bg-white/10 border border-white/20 text-white text-lg placeholder-gray-500 focus:outline-none focus:border-orange-400"
              />
              <button
                onClick={() => handleSend()}
                disabled={isTyping || !inputText.trim()}
                className={`p-4 rounded-2xl transition-all ${
                  inputText.trim()
                    ? 'bg-orange-500 hover:bg-orange-600'
                    : 'bg-white/10 text-gray-500'
                }`}
              >
                <Send className="w-6 h-6" />
              </button>
              <button
                onClick={() => { setShowInput(false); setInputText(''); }}
                className="p-4 rounded-2xl bg-white/10 hover:bg-white/20 text-gray-400 transition-colors"
              >
                ✕
              </button>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center gap-3"
            >
              <button
                aria-label="语音通话"
                title="语音通话"
                onClick={() => setCallOpen(true)}
                disabled={!currentSession || isTyping || !!(sendError && outgoing)}
                className="w-20 h-20 rounded-full flex items-center justify-center transition-all bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/30 enabled:hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Mic className="w-9 h-9" />
              </button>
              <button
                onClick={() => { setShowInput(true); setTimeout(() => inputRef.current?.focus(), 100); }}
                className="text-gray-500 text-sm hover:text-gray-300 transition-colors"
              >
                点击输入文字
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <TaskToast
        task={newTask}
        onDismiss={() => setNewTask(null)}
      />
      {callOpen && (
        <VoicePanel
          mode="call"
          companion={currentCompanion}
          onSend={text => handleSend(text, undefined, true)}
          onClose={() => setCallOpen(false)}
        />
      )}
    </div>
  );
}
