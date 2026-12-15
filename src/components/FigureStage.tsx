import { useEffect, useRef, useState } from 'react';
import type { FigureId } from '../types';
import type { createStage, Pose } from '../figures/stage';
import { getFigure } from '../figures/catalog';

interface StageProps extends Pose {
  figure: FigureId;
  className?: string;
  onAvailability?: (available: boolean) => void;
}

export function FigureStage({ figure, emotion, speaking, thinking, room, className, onAvailability }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof createStage>>();
  const [live, setLive] = useState(false);
  const latest = useRef({ figure, emotion, speaking, thinking, room });
  const inRoom = !!room;
  const drag = useRef<{ id: number; start: number; last: number }>();

  useEffect(() => {
    latest.current = { figure, emotion, speaking, thinking, room };
    stage.current?.update(figure, latest.current);
  }, [figure, emotion, speaking, thinking, room]);

  useEffect(() => {
    const el = canvas.current!;
    let cancelled = false;
    const fallback = () => {
      if (cancelled) return;
      setLive(false);
      onAvailability?.(false);
      stage.current?.dispose();
      stage.current = undefined;
    };
    el.addEventListener('webglcontextlost', fallback);
    if (window.WebGL2RenderingContext && el.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })) {
      Promise.all([import('../figures/stage'), inRoom ? import('../figures/room') : undefined]).then(([{ createStage }, interior]) => {
        if (cancelled) return;
        stage.current = createStage(el, latest.current.figure, latest.current, interior);
        setLive(true);
        onAvailability?.(true);
      }).catch(fallback);
    } else fallback();
    return () => {
      cancelled = true;
      el.removeEventListener('webglcontextlost', fallback);
      stage.current?.dispose();
      stage.current = undefined;
    };
  }, [onAvailability, inRoom]);

  const name = getFigure(figure)?.name ?? '伙伴';
  return (
    <div className={`relative select-none ${className ?? ''}`}>
      {!room && <div aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 h-[7%] aspect-[6] -translate-x-1/2 rounded-[50%]"
        style={{ background: 'radial-gradient(ellipse, #793a2161 0%, #98492b26 45%, transparent 70%)' }} />}
      {!live && <img src={`/figures/${figure}.webp`} alt={name} draggable={false}
        className={`absolute w-full object-contain ${room ? 'top-[24%] h-[53%]' : 'inset-0 h-full'}`} />}
      <canvas ref={canvas}
        aria-label={`${name}的 3D 手办，点击挥手，左右拖动或按方向键旋转`}
        role={live ? 'button' : undefined} tabIndex={live ? 0 : -1} aria-hidden={!live}
        className={`relative block h-full w-full ${room ? '' : 'rounded-3xl'} focus-visible:outline-orange-500 ${live ? 'cursor-grab touch-pan-y active:cursor-grabbing' : 'invisible'}`}
        onKeyDown={e => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            stage.current?.rotate(e.key === 'ArrowLeft' ? -0.4 : 0.4);
          } else if (e.key === 'Enter' || e.key === ' ') stage.current?.greet();
          else return;
          e.preventDefault();
        }}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, start: e.clientX, last: e.clientX };
        }}
        onPointerMove={e => {
          const pos = drag.current;
          if (pos?.id !== e.pointerId) return;
          stage.current?.rotate((e.clientX - pos.last) * 5 / e.currentTarget.clientHeight);
          pos.last = e.clientX;
        }}
        onPointerUp={e => {
          if (drag.current?.id !== e.pointerId) return;
          if (Math.abs(e.clientX - drag.current.start) < 5) stage.current?.greet();
          drag.current = undefined;
        }}
        onPointerCancel={() => { drag.current = undefined; }}
      />
    </div>
  );
}
