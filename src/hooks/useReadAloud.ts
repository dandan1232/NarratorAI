import { useCallback, useEffect, useRef, useState } from 'react';

const noVoice = '未找到本机中文语音，请在系统里安装中文语音后重试。';
const failed = '暂时无法朗读，请稍后重试。';

interface PlaybackEvents {
  onStart: () => void;
  onFinish: (error: string | null) => void;
}

// 通话在开麦前也做这项检查，避免说完才发现无法收听回复。
function localVoice(synth?: SpeechSynthesis) {
  if (!synth) return '当前浏览器不支持朗读。';
  if (synth.speaking || synth.pending || synth.paused) return '请等待其他朗读结束。';
  try {
    const voices = synth.getVoices();
    if (!voices.length) return '语音列表暂不可用，请稍后重试或检查系统语音设置。';
    // 聊天内容可能包含隐私，仅选用浏览器标记为本机的中文语音。
    const chinese = voices.filter(v => v.localService && /^(zh|cmn)([-_]|$)/i.test(v.lang));
    return chinese.find(v => /[-_](CN|Hans)([-_]|$)/i.test(v.lang)) ?? chinese[0] ?? noVoice;
  } catch {
    return failed;
  }
}

export function useReadAloud(companionId?: string) {
  const synth = typeof window !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'
    ? window.speechSynthesis
    : undefined;
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    setSpeaking(false);
    setError(null);
    if (!active.current) return;
    // cancel 可能同步触发旧请求的 onerror，先撤销它对界面状态的控制。
    active.current = null;
    synth?.cancel();
  }, [synth]);

  useEffect(() => {
    localVoice(synth); // 让异步加载语音列表的浏览器提前准备
    return stop;
  }, [companionId, stop, synth]);

  const play = useCallback((text: string, events?: PlaybackEvents) => {
    const finish = (message: string | null) => {
      active.current = null;
      setSpeaking(false);
      setError(message);
      events?.onFinish(message);
    };
    if (active.current) return;
    if (!synth) return finish('当前浏览器不支持朗读。');
    if (!text.trim()) return finish('还没有可以朗读的回复。');
    const voice = localVoice(synth);
    if (typeof voice === 'string') return finish(voice);
    setError(null);
    try {
      const utterance = new window.SpeechSynthesisUtterance(text.trim());
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.onstart = () => {
        if (active.current !== utterance) return;
        setSpeaking(true);
        events?.onStart();
      };
      utterance.onend = () => {
        if (active.current === utterance) finish(null);
      };
      utterance.onerror = ({ error }) => {
        if (active.current !== utterance) return;
        finish(error === 'voice-unavailable' || error === 'language-unavailable' ? noVoice : failed);
      };
      active.current = utterance;
      synth.speak(utterance);
    } catch {
      finish(failed);
    }
  }, [synth]);

  const toggle = useCallback((text: string) => {
    if (active.current) stop();
    else play(text);
  }, [play, stop]);

  return { speaking, toggle, supported: Boolean(synth), error, stop, play, checkVoice: () => localVoice(synth) };
}
