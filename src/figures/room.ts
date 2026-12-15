import {
  CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PointLight, SphereGeometry, SRGBColorSpace, type BufferGeometry, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RoomDesign } from '../types';

const cream = '#fff1ce';
const wood = '#b7693b';
const honey = '#e39957';
const walnut = '#804326';
const leaf = '#4c926c';

// 窗外风景画在同一张纹理上，天气变化时才重绘。
function landscape(scene: RoomDesign['scene']) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;
  const night = scene === 'night';
  const rain = scene === 'rain';
  const sky = ctx.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, night ? '#282858' : rain ? '#63839e' : '#75c8f2');
  sky.addColorStop(0.8, night ? '#b384be' : rain ? '#c1d9de' : '#fff4ce');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 960, 600);
  function disc(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (night) {
    for (let i = 0; i < 90; i++) disc((i * 179) % 960, (i * i * 47) % 370, 1 + i % 3, '#fff7d9');
  }
  if (!rain) {
    for (const r of [95, 72, 52]) disc(673, 124, r, r === 52 ? '#fff9cb' : '#ffe68422');
  }
  for (const [x, y] of [[120, 134], [411, 60], [849, 245], [260, 284]]) {
    for (const [dx, dy, r] of [[-42, 4, 33], [1, -12, 49], [52, 6, 31]]) {
      disc(x + dx, y + dy, r, night ? '#7369a0' : rain ? '#bacad7' : '#fffaf0');
    }
  }
  const hills = night ? ['#685990', '#433f72', '#2c3154'] : rain
    ? ['#84a9b6', '#618593', '#3a6971'] : ['#94cabc', '#6dab92', '#448c76'];
  hills.forEach((color, i) => {
    disc(160 + 520 * (i % 2), 838 + i * 30, 524, color);
    disc(925 - 580 * (i % 2), 832 + i * 16, 468, color);
  });
  for (const [x, y] of [[64, 392], [214, 444], [790, 393], [901, 438]]) {
    ctx.fillStyle = night ? '#925978' : '#f5d6b2';
    ctx.fillRect(x - 44, y, 88, 78);
    ctx.fillStyle = night ? '#312349' : '#ce614a';
    ctx.beginPath();
    ctx.moveTo(x - 57, y);
    ctx.lineTo(x, y - 59);
    ctx.lineTo(x + 57, y);
    ctx.fill();
    ctx.fillStyle = night ? '#ffcf72' : '#7492a5';
    for (const dx of [-28, 10]) ctx.fillRect(x + dx, y + 17, 18, 28);
  }
  for (let i = 0; i < 19; i++) disc(i * 58, 545 + Math.sin(i * 2) * 31, 87, hills[2]);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function makeRoom(design: RoomDesign) {
  const root = new Group();
  const sky = landscape(design.scene);
  const sphere = new SphereGeometry(1, 22, 16);
  const plane = new PlaneGeometry();
  const colors = new Map<string, MeshStandardMaterial>();
  const resources = new Set<BufferGeometry | Material>();
  function group(x: number, y: number, z: number, parent = root) {
    const group = new Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }
  function shape(g: Group, geometry: BufferGeometry, paint: string | Material, x: number, y: number, z: number) {
    if (typeof paint === 'string') {
      if (!colors.has(paint)) colors.set(paint, new MeshStandardMaterial({ color: paint, roughness: 0.88 }));
      paint = colors.get(paint)!;
    }
    const item = new Mesh(geometry, paint);
    item.position.set(x, y, z);
    resources.add(geometry);
    resources.add(paint);
    g.add(item);
    return item;
  }
  function box(g: Group, paint: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.055) {
    return shape(g, new RoundedBoxGeometry(w, h, d, 2, r), paint, x, y, z);
  }
  function oval(g: Group, paint: string | Material, x: number, y: number, z: number, w: number, h = w, d = w, angle = 0) {
    const obj = shape(g, sphere, paint, x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.z = angle;
    return obj;
  }
  function cylinder(g: Group, paint: string | Material, x: number, y: number, z: number, top: number, base: number, h: number) {
    return shape(g, new CylinderGeometry(top, base, h, 44), paint, x, y, z);
  }

  const soft = document.createElement('canvas');
  soft.width = soft.height = 128;
  const ctx = soft.getContext('2d')!;
  const feather = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  feather.addColorStop(0, '#ffffff');
  feather.addColorStop(0.55, '#ffffff70');
  feather.addColorStop(1, '#ffffff00');
  ctx.fillStyle = feather;
  ctx.fillRect(0, 0, 128, 128);
  const fade = new CanvasTexture(soft);
  function shadow(g: Group, x: number, y: number, z: number, w: number, depth: number, opacity = 0.42) {
    const shade = new MeshBasicMaterial({ map: fade, transparent: true, color: '#58240e', opacity, depthWrite: false });
    const patch = shape(g, plane, shade, x, y, z);
    patch.rotation.x = -Math.PI / 2;
    patch.scale.set(w, depth, 1);
  }

  // 墙板、松木地面和编织地毯
  box(root, '#ffe5be', 0, 4.1, -4.35, 55, 9, 0.22);
  box(root, '#bb774d', 0, 0.65, -4.16, 54, 1.4, 0.16);
  box(root, honey, 0, 1.32, -4.04, 54, 0.13, 0.2);
  for (let i = -15; i <= 15; i++) box(root, '#cb8b59', i * 0.67, 0.66, -4.065, 0.62, 1.29, 0.04);
  box(root, wood, 0, -0.2, 2, 54, 0.2, 16);
  for (let i = 0; i < 14; i++) {
    box(root, i % 2 ? '#df995e' : '#eda868', 0, -0.082, -3.58 + i * 0.95, 54, 0.14, 0.95, 0.025);
  }
  const rug = group(0, 0, 0.2);
  for (const [i, color] of ['#c4724b', '#ffcd8d', '#ef8757', '#ffe2b1'].entries()) {
    cylinder(rug, color, 0, 0.004 * i, 0, 2.48 - i * 0.12, 2.48 - i * 0.12, 0.035).scale.z = 0.82;
  }
  shadow(root, 0, 0.04, 0.11, 2.42, 1.49);
  shadow(root, 0, 0.05, 0, 1.33, 0.81, 0.67);

  // 窗框、窗帘和窗台
  const windowFrame = group(0, 3.21, -3.91);
  box(windowFrame, wood, 0, 0, -0.14, 6.12, 4.02, 0.25, 0.12);
  shape(windowFrame, plane, new MeshBasicMaterial({ map: sky }), 0, 0, 0.01).scale.set(5.72, 3.62, 1);
  box(windowFrame, honey, 0, -1.97, 0.14, 6.4, 0.18, 0.64);
  box(windowFrame, cream, 0, 0.68, 0.08, 5.76, 0.094, 0.1);
  box(windowFrame, wood, 0, 2.06, 0.18, 6.84, 0.088, 0.105);
  for (const s of [-1, 1]) {
    box(windowFrame, cream, s * 1.27, 0, 0.08, 0.091, 3.64, 0.095);
    oval(windowFrame, honey, s * 3.42, 2.065, 0.18, 0.116);
    for (let i = 0; i < 4; i++) {
      const x = s * (2.36 + i * 0.25);
      box(windowFrame, i % 2 ? '#ed9967' : '#ffb674', x, 0, 0.31, 0.422, 4.18, 0.33, 0.16).rotation.z = s * 0.08;
      oval(windowFrame, cream, x - s * 0.15, 2.06, 0.214, 0.066, 0.17, 0.09);
    }
  }
  // 在玻璃的一层薄平面内移动雨滴，保持窗框遮挡。
  const drops: Mesh[] = [];
  if (design.scene === 'rain') {
    const glass = new MeshBasicMaterial({ color: '#d8f7ff', transparent: true, opacity: 0.62 });
    for (let i = 0; i < 66; i++) {
      const streak = shape(windowFrame, plane, glass, (i * 2.3197) % 5.2 - 2.6, 0, 0.035);
      streak.scale.set(0.014, 0.074 + (i % 5) * 0.028, 1);
      streak.rotation.z = -0.12;
      drops.push(streak);
    }
  }
  function plant(g: Group, x: number, y: number, z: number, scale: number) {
    const p = group(x, y, z, g);
    p.scale.setScalar(scale);
    cylinder(p, '#f7e1bd', 0, 0.25, 0, 0.39, 0.29, 0.5);
    cylinder(p, '#dc805c', 0, 0.47, 0, 0.424, 0.416, 0.13);
    cylinder(p, walnut, 0, 0.54, 0, 0.34, 0.34, 0.028);
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.56;
      oval(p, i % 2 ? leaf : '#8cbb68', Math.sin(a) * 0.48, 0.56 + Math.cos(a) * 0.5, Math.abs(i) * 0.079, 0.204, 0.57, 0.102, -a);
    }
  }
  plant(windowFrame, -1.78, -1.88, 0.24, 0.55);

  const sofa = group(-4.35, 0, -1.8);
  sofa.rotation.y = 0.23;
  shadow(sofa, 0, 0.02, 0, 5.4, 3);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) cylinder(sofa, walnut, s * 1.41, 0.27, t * 0.56, 0.12, 0.087, 0.49);
  }
  box(sofa, '#548477', 0, 0.554, 0, 3.78, 0.58, 1.7, 0.26);
  box(sofa, '#72ad99', 0, 1.24, -0.62, 3.63, 1.69, 0.74, 0.34);
  box(sofa, '#90c8ac', 0, 0.91, 0.16, 3.11, 0.407, 1.43, 0.2);
  for (const s of [-1, 1]) {
    box(sofa, '#6fa891', s * 1.67, 1, 0, 0.48, 1.09, 1.86, 0.23);
    box(sofa, s === -1 ? '#ffb945' : cream, s * 0.94, 1.48, -0.02, 0.82, 0.82, 0.39, 0.18).rotation.set(-0.25, -s * 0.24, -s * 0.37);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    oval(sofa, '#ffead1', -0.9 + Math.cos(a) * 0.216, 1.49 + Math.sin(a) * 0.216, 0.235, 0.12, 0.125, 0.058);
  }
  oval(sofa, '#fa8a30', -0.9, 1.49, 0.274, 0.134, 0.132, 0.07);

  // 书架、书与窗边灯
  const cabinet = group(4.63, 0, -2.95);
  shadow(cabinet, 0, 0.025, 0.2, 4.45, 2.47);
  box(cabinet, walnut, 0, 1.12, -0.48, 2.83, 2.15, 0.12);
  for (const x of [-1.36, 0, 1.36]) box(cabinet, wood, x, 1.075, 0, 0.14, 2.18, 1.11);
  for (const y of [0.125, 1.055, 2.086]) box(cabinet, honey, 0, y, 0, 2.937, 0.17, 1.154);
  for (let i = 0; i < 5; i++) {
    const h = 0.61 + (i % 3) * 0.09;
    const x = 0.246 + i * 0.204;
    box(cabinet, ['#72918a', cream, '#de7250', '#638caa', '#e8ab51'][i], x, 1.14 + h / 2, 0.04, 0.198, h, 0.76, 0.025);
    box(cabinet, cream, x, 1.29, 0.43, 0.155, 0.056, 0.02);
  }
  for (const [x, y] of [[-0.695, 1.5], [0.695, 0.59], [-0.695, 0.59]]) {
    box(cabinet, '#d39254', x, y, 0.076, 1.16, 0.702, 0.89, 0.08);
    oval(cabinet, walnut, x, y + 0.1, 0.513, 0.21, 0.067, 0.025);
  }
  plant(cabinet, 0.856, 2.171, 0, 0.69);
  const lamp = group(-0.645, 2.169, 0, cabinet);
  cylinder(lamp, honey, 0, 0.099, 0, 0.307, 0.356, 0.189);
  cylinder(lamp, walnut, 0, 0.58, 0, 0.063, 0.079, 0.93);
  const shade = new MeshStandardMaterial({ color: '#ffbe57', emissive: design.lamp ? '#ffcc70' : '#21170a' });
  cylinder(lamp, shade, 0, 1.08, 0, 0.316, 0.585, 0.713);
  cylinder(lamp, cream, 0, 0.733, 0, 0.593, 0.59, 0.052);
  if (design.lamp) {
    const glow = new PointLight('#ffb248', 4.7, 5, 1.5);
    glow.position.set(0, 0.51, 0.38);
    lamp.add(glow);
    shape(lamp, plane, new MeshBasicMaterial({ map: fade, color: '#ffba50', transparent: true, opacity: 0.38, depthWrite: false }), 0, 1, 0.61).scale.set(3.8, 3.8, 1);
  }

  // 小圆凳上的摆件
  const stool = group(2.48, 0, 0.2);
  shadow(stool, 0, 0.04, 0, 2, 1.5);
  cylinder(stool, wood, 0, 0.32, 0, 0.57, 0.624, 0.62);
  cylinder(stool, '#ffc362', 0, 0.656, 0, 0.693, 0.681, 0.189);
  shadow(stool, 0, 0.761, 0, 1.27, 1.03);
  if (design.decor === 'plant') plant(stool, 0, 0.751, 0, 0.83);
  else {
    const pet = group(0, 0.751, 0, stool);
    pet.rotation.y = -0.226;
    const cat = design.decor === 'cat';
    const fur = cat ? '#ffae53' : '#ba703d';
    oval(pet, fur, 0, 0.229, 0, 0.406, 0.286, 0.36);
    oval(pet, fur, 0, 0.639, 0.041, 0.458, 0.398, 0.371);
    for (const s of [-1, 1]) {
      if (cat) cylinder(pet, fur, s * 0.288, 0.988, 0, 0.021, 0.187, 0.336).rotation.z = -s * 0.28;
      else oval(pet, fur, 0.314 * s, 0.936, 0, 0.169);
      oval(pet, cream, s * 0.164, 0.112, 0.221, 0.135, 0.101, 0.127);
      oval(pet, '#351e21', s * 0.181, 0.638, 0.385, 0.042, 0.06, 0.036);
    }
    oval(pet, cream, 0, 0.504, 0.384, 0.174, 0.11, 0.068);
    oval(pet, '#47242a', 0, 0.535, 0.451, 0.053, 0.036, 0.028);
  }

  const art = group(-4.85, 3.59, -3.94);
  box(art, honey, 0, 0, 0, 1.62, 1.93, 0.12);
  box(art, cream, 0, 0, 0.08, 1.45, 1.766, 0.055);
  for (let i = 0; i < 3; i++) {
    const width = 1.15 - i * 0.27;
    box(art, ['#e96844', '#ffbd42', '#77b299'][i], 0, -0.12, 0.132 + i * 0.013, width, 1.224 - i * 0.14, width, width / 2).scale.z = 0.06;
  }
  box(art, cream, 0, -0.421, 0.223, 1.32, 0.612, 0.025);

  return {
    root,
    fit(width: number) {
      const scale = Math.min(1, width / 11);
      const radius = Math.max(1.24, Math.min(2.48, width * 0.31));
      windowFrame.scale.x = Math.max(0.68, scale);
      sofa.scale.setScalar(Math.max(0.58, scale));
      sofa.position.x = -Math.max(1.98, 4.35 * scale);
      art.visible = width > 8.5;
      art.position.x = -4.85 * scale;
      cabinet.scale.setScalar(Math.max(0.51, scale));
      cabinet.position.x = Math.max(1.99, 4.63 * scale);
      stool.scale.setScalar(0.54 + scale * 0.46);
      stool.position.x = radius;
      rug.scale.x = Math.max(0.66, scale);
    },
    tick(time: number) {
      drops.forEach((drop, i) => {
        drop.position.y = 1.68 - (i * 1.411 + time * (2.18 + i % 3)) % 3.36;
      });
    },
    dispose() {
      root.removeFromParent();
      resources.forEach(resource => resource.dispose());
      sky.dispose();
      fade.dispose();
    },
  };
}

export function roomLight(scene: RoomDesign['scene']) {
  const night = scene === 'night';
  const rainy = scene === 'rain';
  return { color: new Color(night ? '#9fa5ff' : rainy ? '#cfddff' : '#fff1dc'), brightness: night ? 0.3 : rainy ? 0.7 : 1 };
}
