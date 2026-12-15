import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bell, Blocks, CloudRain, LampDesk, Moon, Phone, Send, Sun } from 'lucide-react';
import { CareNotice } from '../components/CareReminders';
import { CompanionAvatar } from '../components/CompanionAvatar';
import { FigureStage } from '../components/FigureStage';
import VoicePanel from '../components/VoicePanel';
import { figures, getFigure } from '../figures/catalog';
import { useChatTurn } from '../hooks/useChatTurn';
import { usePendingTurn } from '../hooks/useCompanionSession';
import { useTheme } from '../hooks/useTheme';
import { useAppStore } from '../stores/useAppStore';
import type { Companion, RoomDesign } from '../types';
import './room.css';

const initialRoom: RoomDesign = { scene: 'day', lamp: true, decor: 'cat' };
const scenes = [
  { id: 'day', name: '晴日', icon: Sun },
  { id: 'rain', name: '雨天', icon: CloudRain },
  { id: 'night', name: '星夜', icon: Moon },
] as const;
const decorations = {
  cat: { name: '小猫', next: 'bear' },
  bear: { name: '小熊', next: 'plant' },
  plant: { name: '盆栽', next: 'cat' },
} as const;

export default function RoomPage() {
  useTheme();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { currentCompanion, currentSession, isInitialized, updateCompanion } = useAppStore();
  const companion = isInitialized && !params.has('preview') ? currentCompanion : null;
  const preview = getFigure(params.get('preview') ?? '') ?? figures[0];
  const figure = companion ? getFigure(companion.figure) : preview;
  const [design, setDesign] = useState(initialRoom);
  const room = companion ? companion.room ?? initialRoom : design;
  const [live, setLive] = useState<boolean>();
  const { isTyping } = usePendingTurn(companion ? currentSession?.id : undefined);
  const name = companion?.name ?? preview.name;
  const decor = decorations[room.decor] ?? decorations.cat;
  const scene = scenes.find(s => s.id === room.scene) ?? scenes[0];
  const interactive = figure && live !== false;

  function change(changes: Partial<RoomDesign>) {
    const next = { ...room, ...changes };
    if (companion) updateCompanion(companion.id, { room: next });
    else setDesign(next);
  }

  return (
    <main aria-label="陪伴小屋" className="room" data-scene={scene.id}>
      <div className="room-stage" style={live && figure ? undefined : { backgroundImage: `url(/figures/room-${scene.id}.webp)` }}>
        {figure ? (
          <FigureStage figure={figure.id} room={room} className="w-full h-full"
            thinking={isTyping} emotion={companion?.emotionalDepth.state.currentEmotion} onAvailability={setLive} />
        ) : companion && (
          <div className="room-portrait"><CompanionAvatar companion={companion} /></div>
        )}
      </div>

      <header className="room-header">
        <Link className="room-panel room-back" to={companion ? '/chat' : '/'} state={{ figure: figure?.id }}
          aria-label={companion ? '返回聊天' : '返回首页'}>
          <ArrowLeft size={19} /><span className="truncate">{name}的小屋</span>
        </Link>
        <div className="room-panel room-scenes" role="group" aria-label="窗外风景">
          {scenes.map(s => (
            <button key={s.id} aria-pressed={s.id === scene.id} onClick={() => change({ scene: s.id })}>
              <s.icon size={17} />{s.name}
            </button>
          ))}
        </div>
        <div className="room-panel room-tools">
          {interactive ? <>
            <button onClick={() => change({ lamp: !room.lamp })} aria-pressed={room.lamp} aria-label="台灯" title={room.lamp ? '关灯' : '开灯'}>
              <LampDesk size={19} /><span>台灯</span>
            </button>
            <button onClick={() => change({ decor: decor.next })} aria-label="换摆件" title={`当前是${decor.name}，换成${decorations[decor.next].name}`}>
              <Blocks size={18} /><span>换摆件</span>
            </button>
          </> : figure ? <span className="px-3">静态小屋</span>
            : <Link to="/settings#companion-settings">选 3D 形象</Link>}
          {companion && <Link to="/settings#care-reminders" aria-label="关心提醒" title="关心提醒"><Bell size={18} /><span>提醒</span></Link>}
        </div>
      </header>

      {companion ? <>
        <RoomChat key={companion.id} companion={companion} />
        <CareNotice />
      </> : (
        <div className="room-bottom">
          <div className="room-panel room-picker">
            <div className="flex items-center gap-2 sm:gap-3" role="group" aria-label="切换小屋伙伴">
              {figures.map(f => (
                <button key={f.id} aria-label={f.name} title={f.name} aria-pressed={f.id === figure?.id}
                  style={{ background: f.tint }} onClick={() => setParams({ preview: f.id }, { replace: true })}>
                  <img src={`/figures/${f.id}-face.webp`} alt="" />
                </button>
              ))}
            </div>
            <div className="hidden sm:block">
              <p className="text-base font-bold">{name} · {preview.style}</p>
              <p className="text-xs mt-1 text-[#79503d]">{live ? '轻点挥手，拖动旋转' : '创建时保留这间小屋'}</p>
            </div>
            <button className="room-primary" onClick={() => navigate('/setup', {
              state: { figure: preview.id, room, mode: isInitialized ? 'add_companion' : undefined },
            })}>选择{name}<ArrowRight size={18} /></button>
          </div>
        </div>
      )}
    </main>
  );
}

function RoomChat({ companion }: { companion: Companion }) {
  const { currentSession, outgoing, sendError, isTyping, setTurn, sendTurn } = useChatTurn();
  const [draft, setDraft] = useState('');
  const [calling, setCalling] = useState(false);
  const messages = currentSession?.messages ?? [];
  const latest = messages[messages.length - 1];
  const busy = !currentSession || isTyping || !!sendError;
  return (
    <div className="room-bottom">
      <div className="room-panel room-chat">
        <div className="room-message" role={sendError ? 'alert' : 'status'}>
          {sendError ? <>
            {outgoing && <span>「{outgoing.content}」</span>}{sendError}
            {outgoing && <button onClick={() => sendTurn({ text: '', retry: outgoing })}>重试</button>}
            <Link to="/settings">检查设置</Link>
            <button onClick={() => setTurn()}>关闭</button>
          </> : isTyping ? '正在想怎么回答你…' : latest?.content}
        </div>
        <form className="flex items-center gap-2" onSubmit={event => {
          event.preventDefault();
          if (!busy) void sendTurn({ text: draft, onStart: () => setDraft('') });
        }}>
          <button type="button" disabled={busy} aria-label="语音通话" title="语音通话" className="room-phone" onClick={() => setCalling(true)}>
            <Phone size={18} />
          </button>
          <input className="min-w-0 flex-1 bg-transparent p-2 text-base" value={draft} onChange={e => setDraft(e.target.value)}
            aria-label="小屋消息" placeholder={`和${companion.name}聊聊…`} />
          <button className="room-primary" type="submit" disabled={busy || !draft.trim()} aria-label="发送"><Send size={18} /></button>
        </form>
      </div>
      {calling && <VoicePanel mode="call" companion={companion} onClose={() => setCalling(false)}
        onSend={async text => (await sendTurn({ text, voice: true }))?.assistantMessage.content} />}
    </div>
  );
}
