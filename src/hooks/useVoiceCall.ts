import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useReadAloud } from './useReadAloud';

export type VoicePhase = 'idle' | 'connecting' | 'dictating' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'error';
interface Options {
  companionId?: string;
  onSend: (text: string) => Promise<string | undefined>;
  onDictation: (text: string) => void;
}

// lib.dom 提供了识别结果的类型，但没有覆盖各浏览器的识别器构造函数。
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: () => void;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
}
interface SpeechWindow extends Window {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
}
interface Turn {
  dictating: boolean;
  mic?: Recognition;
  timer?: number;
}

const noSpeech = '没有听清，请靠近麦克风后重试。';
const recognitionErrors: Record<string, string> = {
  'not-allowed': '无法使用麦克风，请检查网站和系统的麦克风权限。',
  'service-not-allowed': '浏览器未允许语音识别，请检查设置或换用文字输入。',
  'audio-capture': '无法连接麦克风，请检查设备是否可用。',
  'no-speech': noSpeech,
  'network': '语音识别服务连接失败，请检查网络或换用文字输入。',
  'language-not-supported': '当前浏览器不支持中文语音识别。',
};

export function useVoiceCall({ companionId, onSend, onDictation }: Options) {
  const browser = typeof window !== 'undefined' ? window as SpeechWindow : undefined;
  const Recognition = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
  const { play, stop, checkVoice } = useReadAloud(companionId);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = useRef<Turn | null>(null);
  const callbacks = useRef({ onSend, onDictation });

  // 续听时要用最新的会话与模型设置，不能一直使用首次接通时的回调。
  useLayoutEffect(() => {
    callbacks.current = { onSend, onDictation };
  }, [onSend, onDictation]);

  const release = useCallback(() => {
    const turn = active.current;
    if (!turn) return;
    active.current = null;
    window.clearTimeout(turn.timer);
    turn.mic?.abort();
    stop();
  }, [stop]);

  const end = useCallback(() => {
    release();
    setPhase('idle');
    setTranscript('');
    setError(null);
  }, [release]);

  const pause = useCallback(() => {
    if (!active.current) return;
    if (active.current.dictating) return end();
    release();
    setPhase('paused');
    setTranscript('');
  }, [end, release]);

  useLayoutEffect(() => {
    end();
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pause);
      release();
    };
  }, [companionId, end, pause, release]);

  function listen(dictating: boolean) {
    if (active.current) return;
    const turn: Turn = { dictating };
    active.current = turn;
    setTranscript('');
    setError(null);

    const fail = (message: string) => {
      if (active.current !== turn) return;
      release();
      setError(message);
      setPhase('error');
    };
    if (document.hidden) return pause();
    if (!Recognition) return fail('当前浏览器不支持语音识别，请换用文字输入。');
    if (!dictating) {
      const voice = checkVoice();
      if (typeof voice === 'string') return fail(voice);
    }

    const reply = async (text: string) => {
      setPhase('thinking');
      const message = await callbacks.current.onSend(text);
      if (active.current !== turn || document.hidden) return;
      if (!message?.trim()) return fail('没有收到回复，请检查聊天页的提示。');
      turn.timer = window.setTimeout(() => fail('朗读没有启动，请检查系统语音设置。'), 10_000);
      play(message, {
        onStart() {
          window.clearTimeout(turn.timer);
          setPhase('speaking');
        },
        onFinish(problem) {
          window.clearTimeout(turn.timer);
          if (problem) return fail(problem);
          // 等扬声器尾音消退后再开麦，避免把伙伴的回复发回去。
          turn.timer = window.setTimeout(() => {
            if (active.current !== turn || document.hidden) return;
            active.current = null;
            listen(false);
          }, 400);
        },
      });
    };

    try {
      const mic = new Recognition();
      turn.mic = mic;
      const listening = () => active.current === turn && turn.mic === mic;
      mic.lang = 'zh-CN';
      mic.continuous = false;
      mic.interimResults = true;
      mic.onstart = () => {
        if (!listening()) return;
        if (document.hidden) return pause();
        window.clearTimeout(turn.timer);
        setPhase(dictating ? 'dictating' : 'listening');
        turn.timer = window.setTimeout(() => fail(noSpeech), 30_000);
      };
      mic.onresult = ({ results }) => {
        if (!listening() || document.hidden) return;
        const parts = Array.from(results);
        const text = parts.map(part => part[0]?.transcript).join('').trim();
        setTranscript(text);
        if (!parts.length || !parts.every(part => part.isFinal)) return;
        // 先关麦，重复结果和 abort 引发的异步事件都不能再次发送。
        turn.mic = undefined;
        window.clearTimeout(turn.timer);
        mic.abort();
        if (!text) return fail(noSpeech);
        if (dictating) {
          end();
          callbacks.current.onDictation(text);
        } else {
          void reply(text).catch(() => fail('未能完成本轮对话，请稍后重试。'));
        }
      };
      mic.onerror = ({ error }) => {
        if (listening()) fail(recognitionErrors[error] ?? '语音识别已中断，请重试。');
      };
      mic.onend = () => { if (listening()) fail(noSpeech); };
      setPhase('connecting');
      turn.timer = window.setTimeout(() => fail('连接麦克风超时，请检查麦克风权限后重试。'), 60_000);
      mic.start();
    } catch (cause) {
      fail(cause instanceof DOMException && cause.name === 'NotAllowedError'
        ? recognitionErrors['not-allowed'] : '无法开启语音识别，请检查麦克风和浏览器设置。');
    }
  }

  return {
    phase, transcript, error, supported: Boolean(Recognition),
    start: () => listen(false), pause, resume: () => { if (phase === 'paused') listen(false); },
    end, dictate: () => listen(true),
  };
}
