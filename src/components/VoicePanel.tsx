import { useEffect, useRef } from 'react';
import { Mic, Pause, Phone, PhoneOff, Play, X } from 'lucide-react';
import { getFigure } from '../figures/catalog';
import { usePendingTurn } from '../hooks/useCompanionSession';
import { useVoiceCall } from '../hooks/useVoiceCall';
import { useAppStore } from '../stores/useAppStore';
import type { Companion } from '../types';
import { FigureStage } from './FigureStage';
import { CompanionAvatar } from './CompanionAvatar';

interface Props {
  mode: 'call' | 'dictate';
  companion: Companion;
  onSend: (text: string) => Promise<string | undefined>;
  onDictation?: (text: string) => void;
  onClose: () => void;
}

export default function VoicePanel({ mode, companion, onSend, onDictation, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useAppStore(state => state.currentSession);
  const muted = useAppStore(state => state.user?.preferences.ttsEnabled === false);
  const { isTyping, sendError } = usePendingTurn(session?.id);
  const call = mode === 'call';
  const voice = useVoiceCall({
    companionId: companion.id, onSend,
    onDictation: text => { onClose(); onDictation?.(text); },
  });
  const { phase, transcript, supported } = voice;
  const figure = getFigure(companion.figure);
  const waiting = phase === 'idle' || phase === 'error';
  const speaking = phase === 'speaking';
  const reply = session?.messages[session.messages.length - 1];
  const problem = !supported ? '这个浏览器不支持语音识别，请使用文字输入。'
    : call && muted ? '语音播放已关闭。请在设置中开启语音播放，再发起通话。'
    : (call && sendError) || voice.error;
  const status = {
    idle: call ? '语音通话' : '语音输入', connecting: '正在连接麦克风', dictating: '正在听写', listening: '正在听你说',
    thinking: '正在思考', speaking: '正在回答', paused: '通话已暂停', error: '语音已暂停',
  }[phase];

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function close() {
    voice.end();
    onClose();
  }

  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="voice-title"
      className="m-auto w-[min(420px,94vw)] max-h-[94dvh] overflow-auto p-0 rounded-[28px] bg-[#fff8ef] text-[#542f23] shadow-2xl dark:bg-gray-800 dark:text-orange-50 backdrop:bg-[#2a1511]/55 backdrop:backdrop-blur-sm">
      <div className="p-5 sm:p-7 text-center">
        <div className="relative flex items-center justify-center h-10">
          <h2 id="voice-title" className="truncate max-w-[75%] text-lg font-semibold">{companion.name} · {call ? '语音通话' : '语音输入'}</h2>
          <button aria-label="关闭语音" onClick={close} className="absolute right-0 p-2 rounded-full hover:bg-orange-200/30"><X size={20} /></button>
        </div>
        {call && figure ? (
          <FigureStage figure={figure.id} speaking={speaking} thinking={phase === 'thinking'}
            emotion={companion.emotionalDepth.state.currentEmotion} className="w-full h-[clamp(104px,30dvh,250px)] my-3" />
        ) : (
          <div className="mx-auto my-5 w-24 h-24 flex items-center justify-center bg-orange-100 rounded-full text-5xl overflow-hidden">
            {call ? <CompanionAvatar companion={companion} /> : <Mic size={36} className="text-orange-800" />}
          </div>
        )}
        <div role="status" className="space-y-2 text-sm leading-relaxed">
          {!waiting && <p className="flex items-center justify-center gap-2 text-base font-semibold">
            <span className={`h-2 w-2 rounded-full ${phase === 'paused' ? 'bg-stone-400' : 'bg-emerald-600 motion-safe:animate-pulse'}`} />{status}
          </p>}
          {problem ? <p className="text-red-800 dark:text-red-200">{problem}</p> : waiting ? (
            <p>语音识别可能使用浏览器的在线服务。{call
              ? '每说完一句，文字会自动发给你配置的模型。伙伴用本机中文语音读完回复后，会继续听你说。'
              : '说完后文字会填入输入框，等你确认再发送。'}</p>
          ) : phase === 'paused' ? <>
            {reply?.role === 'assistant' && !isTyping && <p className="max-h-[17dvh] overflow-auto break-words">{reply.content}</p>}
            <p>麦克风已关闭。{isTyping ? '正在等这次回复。' : '点「继续」将重新打开麦克风。'}</p>
          </> : (
            <div className="max-h-[17dvh] overflow-auto break-words">
              {transcript && <p className="opacity-75">你说「{transcript}」</p>}
              {speaking && reply?.role === 'assistant' && <p className="mt-1">{reply.content}</p>}
            </div>
          )}
        </div>
        <div className="mt-5 flex items-center justify-center gap-3 text-sm font-semibold">
          {waiting && supported && !(call && (muted || sendError)) && (
            <button disabled={call && isTyping} onClick={call ? voice.start : voice.dictate}
              className="flex items-center gap-2 rounded-full bg-orange-700 hover:bg-orange-800 text-white px-6 py-3 disabled:opacity-50">
              {call ? <Phone size={18} /> : <Mic size={18} />}{phase === 'error' ? '重新开始' : call ? '开始通话' : '开始听写'}
            </button>
          )}
          {!waiting && call && (
            <button disabled={phase === 'paused' && (isTyping || !!sendError)} onClick={phase === 'paused' ? voice.resume : voice.pause}
              className="flex items-center gap-2 rounded-full px-5 py-3 bg-orange-100 text-orange-950 disabled:opacity-50">
              {phase === 'paused' ? <><Play size={18} />继续</> : <><Pause size={18} />暂停</>}
            </button>
          )}
          {(!waiting || problem) && (
            <button onClick={close} className="flex items-center gap-2 rounded-full px-5 py-3 bg-red-700 text-white">
              {call && !waiting ? <><PhoneOff size={18} />挂断</> : problem ? '返回' : '取消'}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
