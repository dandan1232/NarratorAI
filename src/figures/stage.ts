import {
  DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import type { EmotionType, FigureId, RoomDesign } from '../types';
import { makeFigure } from './model';

export interface Pose {
  emotion?: EmotionType;
  thinking?: boolean;
  speaking?: boolean;
  room?: RoomDesign;
}

type Figure = ReturnType<typeof makeFigure>;

function pose(model: Figure, state: Pose, time: number, wave: number) {
  const { head, smile, mouth, eyes, brows, sleepy, arms, tears } = model;
  const { emotion, speaking, thinking } = state;
  const sad = emotion === 'sad' || emotion === 'anxious' || emotion === 'fearful';
  const frown = sad || emotion === 'angry';
  const excited = emotion === 'excited';
  const happy = excited || emotion === 'happy';
  const surprised = emotion === 'surprised' || emotion === 'fearful';
  const tilt = Math.sin(time * 1.59);
  const waving = wave > 0;
  head.rotation.z = (thinking ? 0.18 : sad ? -0.12 : 0.045) + tilt * 0.027 + wave * 0.095;
  head.rotation.y = 0.065 * Math.sin(time * 1.14) + (thinking ? 0.18 : 0.05);
  head.rotation.x = (sad ? 0.127 : -0.043) + (thinking ? Math.sin(time * 4) * 0.085 : tilt * 0.02);
  head.position.y = 2.54 + tilt * 0.022 + wave * 0.046;
  arms.forEach((arm, i) => {
    const side = i ? 1 : -1;
    const lift = i ? wave * (1.59 + 0.25 * Math.sin(time * 15)) : 0;
    arm.rotation.z = side * (0.437 + lift + (excited && !waving ? 0.93 : 0.045 * tilt));
    arm.rotation.x = -0.21 - (i ? wave * 0.97 : 0);
  });
  sleepy.visible = !thinking && (happy || emotion === 'grateful' || wave > 0.3);
  tears.visible = !thinking && emotion === 'sad' && !waving;
  eyes.forEach((eye, i) => {
    eye.visible = !sleepy.visible;
    const blink = Math.min(1, Math.abs((time % 3.81) - 3.54) * 10);
    eye.scale.y = Math.max(0.058, blink) * (surprised ? 1.16 : thinking ? 0.77 : 1);
    brows[i].rotation.z = (i ? 1 : -1) * (sad ? -0.42 : emotion === 'angry' ? 0.51 : 0.04);
  });
  mouth.visible = !thinking && !!(surprised || happy || waving || speaking || emotion === 'loving');
  mouth.scale.set(surprised ? 0.66 : 1, speaking ? 0.64 + Math.sin(time * 21) * 0.44 : 1, 1);
  smile.visible = !mouth.visible;
  smile.rotation.x = frown ? 0.9 : 0;
  smile.scale.set(thinking ? 0.6 : 1, thinking ? 0.2 : frown ? -0.86 : 1, 1);
}

function release(model: Figure) {
  model.body.removeFromParent();
  const resources = new Set<{ dispose(): void }>();
  model.body.traverse(item => {
    if (item instanceof Mesh) {
      resources.add(item.geometry);
      resources.add(item.material);
    }
  });
  resources.forEach(item => item.dispose());
}

export function createStage(canvas: HTMLCanvasElement, id: FigureId, state: Pose, interior?: typeof import('./room')) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const scene = new Scene();
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  const key = new DirectionalLight('#fff1dc', 2.18);
  key.position.set(-4, 6, 5);
  const rim = new DirectionalLight('#fff0cd', 3.1);
  rim.position.set(3, 4, -4);
  const fill = new DirectionalLight('#ffe9e5', 0.62);
  fill.position.set(4, 1, 4);
  const sky = new HemisphereLight('#fff8f5', '#ffceb9', 1.68);
  scene.add(sky, key, fill, rim);
  let model = makeFigure(id);
  scene.add(model.body);
  let room: ReturnType<typeof import('./room').makeRoom> | undefined;
  function furnish() {
    if (!state.room || !interior) return;
    room?.dispose();
    room = interior.makeRoom(state.room);
    scene.add(room.root);
    const { brightness, color } = interior.roomLight(state.room.scene);
    key.color.copy(color);
    key.intensity = 2.1 * brightness;
    rim.intensity = 2.7 * brightness;
    sky.color.copy(color);
    sky.intensity = 1.52 * brightness;
    fill.intensity = state.room.lamp ? 0.7 : 0.34;
  }
  furnish();

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let lastTime = 0;
  let visible = true;
  let angle = -0.19;
  let wavedAt = -2000;
  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    const waveTime = Math.max(0, (now - wavedAt) / 1400);
    const wave = waveTime < 1 ? Math.min(1, Math.sin(waveTime * Math.PI) * 2) : 0;
    if (!motion.matches || wave) frame = requestAnimationFrame(draw);
    if (now - lastTime < 32 && frame) return;
    lastTime = now;
    model.body.rotation.y = angle;
    room?.tick(motion.matches ? 0 : now / 1000);
    pose(model, state, motion.matches ? 0 : now / 1000, motion.matches && wave ? 1 : wave);
    renderer.render(scene, camera);
  }
  function redraw() {
    lastTime = 0;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, (room ? 1920 : 1100) / Math.max(w, h)));
    renderer.setSize(w, h, false);
    const height = room ? 8.65 : id === 'cloud' ? 4.76 : 4.37;
    const half = Math.max(height / 2, 1.65 * h / w);
    camera.top = half;
    camera.bottom = -half;
    camera.right = half * w / h;
    camera.left = -camera.right;
    if (room) {
      camera.position.set(0, 5.33, 11);
      camera.lookAt(0, 2.38, 0);
      room.fit(camera.right * 2);
      model.body.position.y = 0.055;
    } else {
      camera.position.set(0, height / 2 + 0.58, 10);
      camera.lookAt(0, height / 2 - 0.14, 0);
    }
    camera.updateProjectionMatrix();
    redraw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const visibility = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) redraw();
  });
  visibility.observe(canvas);
  document.addEventListener('visibilitychange', redraw);
  motion.addEventListener('change', redraw);
  resize();
  return {
    update(next: FigureId, pose: Pose) {
      const changed = pose.room !== state.room;
      state = pose;
      if (changed) {
        furnish();
        resize();
      }
      if (next !== id) {
        release(model);
        id = next;
        model = makeFigure(id);
        scene.add(model.body);
        angle = -0.19;
        wavedAt = -2000;
        resize();
      }
      redraw();
    },
    rotate(delta: number) {
      angle += delta;
      redraw();
    },
    greet() {
      angle = -0.19;
      wavedAt = performance.now() - 16;
      redraw();
    },
    dispose() {
      observer.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', redraw);
      motion.removeEventListener('change', redraw);
      cancelAnimationFrame(frame);
      release(model);
      room?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
