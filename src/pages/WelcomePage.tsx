import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Hand, Home, Moon, Rotate3D, Sun, Check } from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';
import { FigureStage } from '../components/FigureStage';
import { figures, getFigure, moods } from '../figures/catalog';
import { EmotionType, FigureId, User } from '../types';
import './welcome.css';

const newUser: User = {
  id: 'user-1', nickname: '',
  preferences: { theme: 'light', language: 'zh', ttsEnabled: true },
};

export default function WelcomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser, user, companions, isInitialized, currentCompanion } = useAppStore();
  const returning = isInitialized && companions.length > 0;
  const [id, setId] = useState<FigureId>(getFigure(location.state?.figure ?? currentCompanion?.figure)?.id ?? 'chestnut');
  const [emotion, setEmotion] = useState<EmotionType>('neutral');
  const [live, setLive] = useState<boolean>();
  const selected = getFigure(id)!;
  const dark = user?.preferences.theme === 'dark';

  function start() {
    if (!user) setUser(newUser);
    navigate('/setup', { state: { figure: id, mode: isInitialized ? 'add_companion' : undefined } });
  }

  function toggleTheme() {
    const profile = user ?? newUser;
    setUser({ ...profile, preferences: { ...profile.preferences, theme: dark ? 'light' : 'dark' } });
  }

  return (
    <div className="welcome" data-character={id}>
      <div className="welcome-inner">
        <header className="welcome-top">
          <div className="flex items-center gap-3">
            <img src="/shengyue.svg" alt="" width="42" height="42" />
            <span className="text-2xl font-bold">声悦</span>
            <span className="welcome-quiet text-sm font-medium hidden sm:inline">NarratorAI</span>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <button className="flex items-center gap-1.5 text-sm font-bold" onClick={() => navigate('/room?preview=' + id)}>
              <Home size={17} />逛小屋
            </button>
            {returning && <button className="flex items-center gap-2 text-sm font-bold" onClick={() => navigate('/chat')}>
              继续聊天 <ArrowRight size={17} className="hidden sm:inline" />
            </button>}
            <button type="button" className="welcome-theme" aria-label={dark ? '浅色模式' : '深色模式'} onClick={toggleTheme}>
              {dark ? <Sun size={20} /> : <Moon size={19} />}
            </button>
          </div>
        </header>

        <div className="welcome-content">
          <div className="welcome-copy">
            <h1>今天，<br />想和谁<span>聊聊</span>？</h1>
            <p className="welcome-quiet" key={id}>{selected.greeting}</p>
          </div>

          <div className="welcome-scene">
            <div className="welcome-diorama">
              <div className="welcome-sun" aria-hidden />
              <div className="welcome-cloud" aria-hidden />
              <div className="welcome-cloud cloud-right" aria-hidden />
              <div className="welcome-stars" aria-hidden>✦</div>
              <div className="welcome-plinth" aria-hidden />
              <FigureStage figure={id} emotion={emotion} className="welcome-model" onAvailability={setLive} />
              <span className="welcome-hello">嗨，我是{selected.name}！</span>
            </div>
            {live ? (
              <div className="welcome-controls">
                <span><Rotate3D size={16} />拖动旋转</span>
                <span><Hand size={15} />轻点挥手</span>
                <button type="button" onClick={() => {
                  const expressions: EmotionType[] = ['neutral', 'happy', 'surprised', 'sad', 'excited'];
                  setEmotion(expressions[(expressions.indexOf(emotion) + 1) % expressions.length]);
                }}>换表情<span className="sr-only">，当前{moods[emotion]}</span></button>
              </div>
            ) : live === false && <div className="welcome-controls">当前设备显示静态形象</div>}
          </div>

          <div className="welcome-actions">
            <div className="welcome-choices" role="group" aria-label="选择伙伴形象">
              {figures.map(item => (
                <button key={item.id} aria-pressed={id === item.id} onClick={() => { setId(item.id); setEmotion('neutral'); }}>
                  <span style={{ background: item.tint }}>
                    <img alt="" src={`/figures/${item.id}-face.webp`} />
                    {id === item.id && <Check size={21} strokeWidth={3} />}
                  </span>
                  {item.name}
                </button>
              ))}
            </div>
            <button onClick={start} className="welcome-start">
              {returning ? `用${selected.name}的形象创建伙伴` : `选择${selected.name}`} <ArrowRight size={21} />
            </button>
            <p className="welcome-foot welcome-quiet">{isInitialized ? '新伙伴有独立的聊天记录和记忆' : '下一步连接模型，再为伙伴取名、选性格'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
