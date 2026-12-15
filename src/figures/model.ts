import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, Matrix3, Mesh, MeshStandardMaterial,
  SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import type { FigureId } from '../types';

type Point = [number, number, number];

const cream = '#fff5df';
const skin = '#ffceae';
const ink = '#411f27';
const palettes = {
  chestnut: { hair: '#71321f', fringe: '#8c4024', highlight: '#cc7641', outfit: '#f47b24', trim: '#bc491c' },
  cloud: { hair: '#c86576', fringe: '#ed8c96', highlight: '#ffc3bd', outfit: '#bb93ea', trim: '#875ec6' },
  mint: { hair: '#1c2937', fringe: '#2a4052', highlight: '#557389', outfit: '#4ac6ad', trim: '#227d7a' },
};

// 以脚底为原点，局部关节分别控制头、眼睛、嘴和手臂。
export function makeFigure(id: FigureId) {
  const cat = id === 'chestnut';
  const bunny = id === 'cloud';
  const bear = id === 'mint';
  const { hair, fringe, highlight, outfit, trim } = palettes[id];
  const sphere = new SphereGeometry(1, 32, 24);
  const small = new SphereGeometry(1, 16, 12);
  const paints = new Map<string, MeshStandardMaterial>();

  function group(parent: Group, x = 0, y = 0, z = 0) {
    const part = new Group();
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }

  function mesh(parent: Group, geometry: BufferGeometry, color: string) {
    let paint = paints.get(color);
    if (!paint) {
      paint = new MeshStandardMaterial({ color, vertexColors: true, roughness: color === ink ? 0.27 : 0.72 });
      paints.set(color, paint);
    }
    const part = new Mesh(geometry === sphere || geometry === small ? geometry.clone() : geometry, paint);
    parent.add(part);
    return part;
  }

  function oval(parent: Group, color: string, x: number, y: number, z: number, w: number, h = w, d = w, angle = 0) {
    const part = mesh(parent, Math.max(w, h, d) > 0.16 ? sphere : small, color);
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.z = angle;
    return part;
  }

  function line(parent: Group, color: string, r: number, ...points: Point[]) {
    const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
    mesh(parent, new TubeGeometry(curve, 20, r, 8, false), color);
    for (const p of [points[0], points[points.length - 1]]) oval(parent, color, ...p, r);
  }

  // 弯曲的发束，近发梢逐渐收细。
  function lock(parent: Group, color: string, pos: Point, size: Point, angle: number, curl: number) {
    const shape = sphere.clone();
    const v = shape.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const y = v.getY(i);
      v.setX(i, v.getX(i) * (1 + y * 0.3) + curl * y * y);
      v.setZ(i, v.getZ(i) - 0.5 * y * y);
    }
    shape.computeVertexNormals();
    const part = mesh(parent, shape, color);
    part.position.set(...pos);
    part.scale.set(...size);
    part.rotation.z = angle;
  }

  const body = new Group();
  const head = group(body, 0, 2.54);
  const arms: Group[] = [];
  const eyes: Group[] = [];
  const brows: Group[] = [];

  // 针织衫、背带裤和厚底鞋
  oval(body, skin, 0, 1.58, 0, 0.26, 0.3, 0.24);
  oval(body, bear ? '#34485d' : trim, 0, 0.75, 0, 0.54, 0.32, 0.41);
  oval(body, bear ? outfit : cream, 0, 1.16, 0, 0.56, 0.53, 0.44);
  oval(body, bear ? trim : cream, 0, 1.42, -0.12, 0.67, 0.28, 0.51);
  if (bear) {
    oval(body, outfit, 0, 0.93, 0, 0.59, 0.29, 0.44);
    oval(body, trim, 0, 0.79, 0, 0.56, 0.1, 0.42);
    line(body, cream, 0.018, [0, 0.8, 0.426], [0, 1.04, 0.45], [0, 1.4, 0.4]);
  } else {
    oval(body, outfit, 0, 0.91, 0.025, 0.59, 0.35, 0.46);
    oval(body, outfit, 0, 1.09, 0.413, 0.405, 0.24, 0.075);
    if (bunny) oval(body, outfit, 0, 0.74, 0.02, 0.68, 0.21, 0.5);
  }
  for (const s of [-1, 1]) {
    const foot = group(body, s * 0.276, 0, 0);
    foot.rotation.y = s * 0.12;
    oval(foot, cream, 0, 0.43, 0, 0.166, 0.31, 0.178);
    oval(foot, bear ? '#34485d' : outfit, 0, 0.61, 0, 0.239, 0.19, 0.27);
    oval(foot, cream, 0, 0.103, 0.067, 0.246, 0.105, 0.342);
    oval(foot, outfit, 0, 0.194, 0.042, 0.236, 0.16, 0.32);
    oval(foot, cream, 0, 0.164, 0.223, 0.218, 0.118, 0.187);
    oval(foot, cream, 0, 0.293, 0.215, 0.105, 0.026, 0.038);

    const arm = group(body, s * 0.47, 1.374, 0);
    arms.push(arm);
    const sleeve = bear ? outfit : cream;
    oval(arm, sleeve, 0, -0.222, 0, 0.219, 0.361, 0.218);
    oval(arm, bear ? trim : '#f7dcb9', 0, -0.468, 0, 0.188, 0.098, 0.186);
    oval(arm, skin, 0, -0.59, 0.034, 0.147, 0.148, 0.15);
    oval(arm, skin, -s * 0.1, -0.577, 0.127, 0.068, 0.099, 0.065);
    if (!bear) {
      line(body, outfit, 0.068, [s * 0.315, 1.16, 0.37], [s * 0.38, 1.35, 0.304], [s * 0.41, 1.5, 0.17]);
      oval(body, '#ffca45', s * 0.303, 1.21, 0.446, 0.052, 0.052, 0.034);
    } else {
      line(body, cream, 0.019, [s * 0.195, 1.44, 0.34], [s * 0.14, 1.25, 0.422], [s * 0.156, 1.095, 0.435]);
    }
  }
  if (cat) {
    oval(body, cream, 0, 0.935, 0.486, 0.1, 0.073, 0.027);
    for (const i of [-1, 0, 1]) oval(body, cream, i * 0.101, 1.066 - Math.abs(i) * 0.035, 0.484, 0.039, 0.05, 0.025, -i * 0.35);
  }
  if (bunny) {
    for (const s of [-1, 1]) oval(body, '#ff819e', s * 0.09, 1.038, 0.487, 0.102, 0.083, 0.045, s * 0.31);
    oval(body, '#ffb4b7', 0, 1.038, 0.53, 0.065);
  }

  // 后发、脸颊、眼睛与可切换的表情部件
  oval(head, hair, 0, cat ? 0.015 : 0.135, -0.213, 1.237, cat ? 1.21 : 1.13, 1.061);
  oval(head, skin, 0, -0.068, 0.099, 1.103, 0.96, 0.982);
  const smile = group(head, 0, -0.449, 1.004);
  line(smile, '#883c34', 0.021, [-0.112, 0, -0.009], [0, -0.055, -0.018], [0.112, 0, -0.009]);
  const mouth = group(head, 0, -0.482, 0.986);
  mouth.rotation.x = 0.43;
  oval(mouth, '#772f30', 0, 0, 0, 0.122, 0.099, 0.043);
  oval(mouth, '#ff7b7d', 0, -0.05, 0.028, 0.083, 0.044, 0.02);
  oval(head, '#ffba96', 0, -0.312, 1.046, 0.056, 0.04, 0.049);
  const sleepy = group(head);
  const tears = group(head);
  for (const s of [-1, 1]) {
    oval(head, skin, 1.038 * s, -0.255, 0.14, 0.17, 0.204, 0.147);
    oval(head, '#fc9984', 1.102 * s, -0.255, 0.25, 0.076, 0.114, 0.041);
    const cheek = oval(head, '#ff9690', s * 0.656, -0.371, 0.835, 0.151, 0.081, 0.034);
    cheek.rotation.set(0.374, s * 0.586, s * 0.09);
    const eye = group(head, s * 0.437, -0.187, 0.984);
    eye.rotation.y = s * 0.29;
    eye.rotation.x = 0.1;
    eyes.push(eye);
    oval(eye, ink, 0, 0, 0, 0.136, 0.183, 0.062);
    oval(eye, bear ? '#439d9c' : '#aa5730', 0, -0.099, 0.041, 0.085, 0.052, 0.014);
    oval(eye, '#ffffff', -0.04, 0.071, 0.058, 0.051);
    oval(eye, cream, 0.052, -0.071, 0.062, 0.02);
    if (!bear) line(eye, ink, 0.016, [s * 0.077, 0.107, 0.027], [s * 0.126, 0.125, 0.01], [s * 0.15, 0.157, 0]);
    line(sleepy, ink, 0.021, [s * 0.306, -0.222, 1.043], [s * 0.437, -0.136, 1.013], [s * 0.572, -0.208, 0.941]);
    const brow = group(head, s * 0.438, 0.134, 0.974);
    brow.rotation.y = s * 0.39;
    line(brow, hair, 0.02, [-0.104, 0, 0], [0, 0.031, 0], [0.104, 0, 0]);
    brows.push(brow);
    oval(tears, '#88d5ef', s * 0.489, -0.389, 0.93, 0.043, 0.069, 0.036);
  }

  // 额发与配饰。整套手办都是独立几何体，可以从侧面或背面查看。
  oval(head, fringe, 0, 0.557, -0.024, 1.177, 0.752, 1.047);
  for (const s of [-1, 1]) {
    lock(head, fringe, [s * 0.956, 0.2, 0.48], [0.214, bear ? 0.54 : 0.82, 0.246], s * 0.193, -s * 0.35);
    if (cat) {
      lock(head, hair, [s * 1.005, -0.162, 0.163], [0.309, 0.835, 0.474], 0, -s * 0.18);
      // 圆角三角猫耳
      const ear = group(head, s * 0.829, 0.954, -0.02);
      ear.rotation.z = -s * 0.42;
      const outer = oval(ear, fringe, 0, 0.09, 0.025, 0.381, 0.49, 0.249);
      const vertices = outer.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const taper = 1 - 0.59 * vertices.getY(i);
        vertices.setX(i, vertices.getX(i) * taper);
        vertices.setZ(i, vertices.getZ(i) * Math.sqrt(taper));
      }
      outer.geometry.computeVertexNormals();
      const inner = mesh(ear, outer.geometry.clone(), '#ffac91');
      inner.scale.set(0.221, 0.308, 0.133);
      inner.position.set(0, 0.066, 0.185);
    } else if (bunny) {
      const ear = group(head, s * 0.473, 1.217, -0.058);
      ear.rotation.z = s < 0 ? 0.45 : -0.16;
      oval(ear, cream, 0, 0, 0, 0.285, 0.737, 0.239);
      oval(ear, '#ff9da6', 0, 0.097, 0.117, 0.159, 0.51, 0.137);
      oval(head, hair, s * 1.039, -0.414, -0.336, 0.416, 0.483, 0.466);
      oval(head, trim, s * 1.169, -0.75, -0.274, 0.24, 0.124, 0.259);
      lock(head, fringe, [s * 1.155, -1.018, -0.318], [0.229, 0.327, 0.226], -s * 0.07, s * 0.32);
    } else {
      oval(head, outfit, s * 0.842, 0.917, -0.119, 0.362, 0.355, 0.258);
      oval(head, cream, s * 0.842, 0.923, 0.026, 0.251, 0.25, 0.155);
      const pad = group(head, s * 1.146, -0.168, 0.052);
      pad.rotation.y = -s * 0.26;
      oval(pad, trim, 0, 0, 0, 0.23, 0.428, 0.409);
      oval(pad, outfit, s * 0.125, 0, 0, 0.194, 0.376, 0.373);
      oval(pad, cream, s * 0.243, 0, 0, 0.098, 0.267, 0.271);
      oval(pad, outfit, s * 0.313, 0, 0, 0.043, 0.172, 0.172);
    }
  }
  if (bear) {
    line(head, trim, 0.085, [-1.205, 0, 0], [-1.154, 0.58, 0], [-0.772, 1.09, 0], [0, 1.302, 0], [0.772, 1.09, 0], [1.154, 0.58, 0], [1.205, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const x = i * 0.367 - 0.74;
      lock(head, fringe, [x, 0.617, 0.89 - 0.45 * x * x], [0.326, i % 2 ? 0.544 : 0.471, 0.239], -0.559, -0.159);
    }
  } else {
    lock(head, fringe, [-0.503, 0.619, 0.79], [0.421, 0.611, 0.258], -0.734, -0.183);
    lock(head, fringe, [-0.083, 0.679, 0.919], [0.326, 0.493, 0.223], -0.312, -0.085);
    lock(head, fringe, [0.421, 0.693, 0.825], [0.384, 0.664, 0.274], 0.684, 0.105);
    const clip = group(head, 0.834, 0.377, 0.814);
    clip.rotation.set(-0.26, 0.56, -0.272);
    if (bunny) {
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4;
        oval(clip, cream, 0.118 * Math.sin(a), 0.118 * Math.cos(a), 0, 0.082, 0.106, 0.071, -a);
      }
      oval(clip, '#ffc541', 0, 0, 0.043, 0.082);
    } else {
      for (const y of [0, 0.136]) {
        line(clip, y ? '#ffca33' : cream, 0.047, [-0.141, y, 0.059], [0.141, y, 0.059]);
      }
    }
  }
  oval(head, highlight, -0.585, 0.755, 1.025, 0.105, 0.033, 0.019, 0.54);
  oval(head, highlight, -0.409, 0.845, 1.059, 0.048, 0.029, 0.019, 0.54);

  arms.forEach((arm, i) => { arm.rotation.z = i ? 0.43 : -0.43; });
  shadeContacts(body);
  return { body, head, eyes, sleepy, mouth, smile, brows, arms, tears };
}

// 只在创建手办时估算一次相邻零件的遮光，避免逐帧计算阴影。
function shadeContacts(root: Group) {
  root.updateMatrixWorld();
  const parts: Mesh[] = [];
  root.traverse(part => { if (part instanceof Mesh) parts.push(part); });
  const nearby = parts.filter(p => p.scale.x > 0.15 && p.geometry.type === 'SphereGeometry')
    .map(p => ({
      center: p.getWorldPosition(new Vector3()),
      radius: Math.cbrt(p.scale.x * p.scale.y * p.scale.z),
      part: p,
    }));
  const pos = new Vector3(), n = new Vector3(), ray = new Vector3();
  for (const part of parts) {
    const { position, normal } = part.geometry.attributes;
    const colors = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    const matrix = new Matrix3().getNormalMatrix(part.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      pos.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      n.fromBufferAttribute(normal, i).applyNormalMatrix(matrix);
      let shade = 0;
      for (const { center, radius, part: other } of nearby) {
        if (other === part) continue;
        ray.subVectors(center, pos);
        const d = ray.length();
        if (d > radius * 2.3) continue;
        const facing = Math.max(0, n.dot(ray) / Math.max(d, 0.001) + 0.29);
        shade += facing * Math.max(0, 1 - d / (radius * 2.3)) ** 2;
      }
      const light = Math.exp(-1.42 * Math.min(shade, 0.96));
      colors.setXYZ(i, 0.08 + light * 0.92, light, light);
    }
    part.geometry.setAttribute('color', colors);
  }
}
