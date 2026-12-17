import * as THREE from 'three';
import { ARENA, TEAMS } from '../sim/constants.js';

const A = ARENA;
const W = A.halfWidth * 2;
const L = A.halfLength * 2;
const PX = 6; // texture pixels per unit

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

function add(parent, geo, mat, x, y, z, { cast = false, receive = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function fieldTexture() {
  const w = W * PX;
  const h = L * PX;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  const bands = 14;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? '#5ac85c' : '#4fb952';
    g.fillRect(0, (i * h) / bands, w, h / bands + 1);
  }
  // Canvas top is the -z end (Blue's goal).
  const tint = (y0, y1, rgb) => {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, `rgba(${rgb},0.25)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
  };
  tint(0, h * 0.3, '47,140,255');
  tint(h, h * 0.7, '255,138,31');

  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 6;
  const inset = 8;
  g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  g.beginPath();
  g.moveTo(inset, h / 2);
  g.lineTo(w - inset, h / 2);
  g.stroke();
  g.beginPath();
  g.arc(w / 2, h / 2, 13 * PX, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(w / 2, h / 2, 8, 0, Math.PI * 2);
  g.fill();

  const goalBox = (bw, bd) => {
    g.strokeRect(w / 2 - (bw * PX) / 2, inset, bw * PX, bd * PX);
    g.strokeRect(w / 2 - (bw * PX) / 2, h - inset - bd * PX, bw * PX, bd * PX);
  };
  goalBox(A.goalHalfWidth * 2 + 14, 18);
  goalBox(A.goalHalfWidth * 2 + 4, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4aa8f5');
  gr.addColorStop(0.6, '#9fd8ff');
  gr.addColorStop(1, '#dff3ff');
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGoal(group, side, team) {
  const z = side * A.halfLength;
  const gw = A.goalHalfWidth;
  const gh = A.goalHeight;
  const gd = A.goalDepth;
  const frame = lambert(TEAMS[team].color);

  const post = new THREE.CylinderGeometry(0.4, 0.4, gh, 8);
  add(group, post, frame, -gw, gh / 2, z, { cast: true });
  add(group, post, frame, gw, gh / 2, z, { cast: true });
  add(group, new THREE.CylinderGeometry(0.4, 0.4, gw * 2 + 0.8, 8).rotateZ(Math.PI / 2), frame, 0, gh, z, { cast: true });

  const net = netTexture();
  const netMat = (rx, ry) => {
    const t = net.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return new THREE.MeshBasicMaterial({
      map: t, color: TEAMS[team].color, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    });
  };
  const back = add(group, new THREE.PlaneGeometry(gw * 2, gh), netMat(gw, gh / 2), 0, gh / 2, z + side * gd);
  back.rotation.y = side > 0 ? Math.PI : 0;
  for (const sx of [-1, 1]) {
    const s = add(group, new THREE.PlaneGeometry(gd, gh), netMat(gd / 2, gh / 2), sx * gw, gh / 2, z + (side * gd) / 2);
    s.rotation.y = Math.PI / 2;
  }
  const roof = add(group, new THREE.PlaneGeometry(gw * 2, gd), netMat(gw, gd / 2), 0, gh, z + (side * gd) / 2);
  roof.rotation.x = Math.PI / 2;

  const floor = add(
    group,
    new THREE.PlaneGeometry(gw * 2, gd).rotateX(-Math.PI / 2),
    lambert(new THREE.Color(TEAMS[team].color).lerp(new THREE.Color(0xffffff), 0.35)),
    0, 0.01, z + (side * gd) / 2,
    { receive: true },
  );
  return floor;
}

function buildWalls(group) {
  const glass = new THREE.MeshLambertMaterial({
    color: 0xe6f6ff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false,
  });
  const H = A.height;

  for (const sx of [-1, 1]) {
    const wall = add(group, new THREE.PlaneGeometry(L, H), glass, sx * A.halfWidth, H / 2, 0);
    wall.rotation.y = Math.PI / 2;
  }
  const sideW = A.halfWidth - A.goalHalfWidth;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      add(group, new THREE.PlaneGeometry(sideW, H), glass, sx * (A.goalHalfWidth + sideW / 2), H / 2, sz * A.halfLength);
    }
    add(group, new THREE.PlaneGeometry(A.goalHalfWidth * 2, H - A.goalHeight), glass, 0, (H + A.goalHeight) / 2, sz * A.halfLength);
  }

  // Solid trim: kickboards along the bottom, rails along the top, corner posts.
  const board = lambert(0xf1f4fa);
  const rail = lambert(0x3b4256);
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.8, 1.6, L), board, sx * (A.halfWidth + 0.4), 0.8, 0, { receive: true });
    add(group, new THREE.BoxGeometry(0.8, 0.8, L + 1.6), rail, sx * (A.halfWidth + 0.4), H, 0);
  }
  for (const [sz, team] of [[-1, 0], [1, 1]]) {
    const teamMat = lambert(TEAMS[team].color);
    for (const sx of [-1, 1]) {
      add(group, new THREE.BoxGeometry(sideW, 1.6, 0.8), teamMat, sx * (A.goalHalfWidth + sideW / 2), 0.8, sz * (A.halfLength + 0.4));
      add(group, new THREE.BoxGeometry(1, H, 1), teamMat, sx * (A.halfWidth + 0.4), H / 2, sz * (A.halfLength + 0.4));
    }
    add(group, new THREE.BoxGeometry(W + 1.6, 0.8, 0.8), teamMat, 0, H, sz * (A.halfLength + 0.4));
    add(group, new THREE.BoxGeometry(A.goalHalfWidth * 2, 0.8, 0.8), teamMat, 0, A.goalHeight + 0.4, sz * (A.halfLength + 0.4));
  }
}

/** Stands with a bouncing crowd (one instanced mesh). */
function buildStands(group) {
  const tiers = 3;
  const standMats = [lambert(0xdfe6f0), lambert(0xc9d3e2), lambert(0xb7c3d6)];
  const people = [];
  const endZ = A.halfLength + A.goalDepth + 3;

  for (let i = 0; i < tiers; i++) {
    const h = 2 + i * 2;
    for (const sx of [-1, 1]) {
      const x = sx * (A.halfWidth + 4 + i * 4);
      add(group, new THREE.BoxGeometry(4, h, L + 8 + i * 8), standMats[i], x, h / 2, 0);
      for (let z = -A.halfLength; z <= A.halfLength; z += 2.6) people.push([x + (Math.random() - 0.5), h, z + Math.random()]);
    }
    for (const sz of [-1, 1]) {
      const z = sz * (endZ + i * 4);
      add(group, new THREE.BoxGeometry(W + 8 + i * 8, h, 4), standMats[i], 0, h / 2, z);
      for (let x = -A.halfWidth; x <= A.halfWidth; x += 2.6) people.push([x + Math.random(), h, z + (Math.random() - 0.5)]);
    }
  }

  const palette = [0x2f8cff, 0xff8a1f, 0xffd54a, 0xff5c8a, 0x7ad35a, 0xffffff, 0x9b6bff, 0x2f8cff, 0xff8a1f];
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.4, 0.8), lambert(0xffffff), people.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  people.forEach(([x, h, z], i) => {
    o.position.set(x, h + 0.7, z);
    o.rotation.y = Math.atan2(-x, -z); // face the pitch
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(palette[i % palette.length]));
  });
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  const phase = people.map(() => Math.random() * Math.PI * 2);
  let excite = 0;
  return {
    cheer() { excite = 1; },
    update(time, dt) {
      if (dt <= 0) return;
      excite = Math.max(0, excite - dt * 0.3);
      people.forEach(([x, h, z], i) => {
        const jump = excite > 0
          ? Math.abs(Math.sin(time * 9 + phase[i])) * 1.2 * excite
          : Math.abs(Math.sin(time * 1.6 + phase[i])) * 0.12;
        o.position.set(x, h + 0.7 + jump, z);
        o.rotation.y = Math.atan2(-x, -z);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildScenery(scene) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), lambert(0x86d16f));
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  scene.add(ground);

  // Trees (two instanced meshes: crowns and trunks).
  const count = 70;
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(4, 9, 7), lambert(0x3fa34d), count);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 0.8, 3, 6), lambert(0x8b5a3c), count);
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.08;
    const r = 150 + Math.random() * 70;
    const s = 0.7 + Math.random() * 0.8;
    const x = Math.cos(a) * r * 0.9;
    const z = Math.sin(a) * r * 1.15;
    o.position.set(x, 1.5 * s, z);
    o.scale.setScalar(s);
    o.rotation.set(0, Math.random() * 6, 0);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    o.position.y = (3 + 4.5) * s;
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
  }
  scene.add(crowns, trunks);

  // Clouds drift by slowly turning the whole layer.
  const clouds = new THREE.Group();
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lambert(0xffffff, { emissive: 0x9aa6b8 }), 48);
  let n = 0;
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 180 + Math.random() * 120;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const cy = 70 + Math.random() * 50;
    for (let k = 0; k < 4; k++) {
      o.position.set(cx + (k - 1.5) * 9, cy + Math.random() * 4, cz + Math.random() * 6);
      o.scale.set(9 + Math.random() * 6, 6 + Math.random() * 4, 8 + Math.random() * 4);
      o.rotation.set(Math.random(), Math.random(), 0);
      o.updateMatrix();
      puffs.setMatrixAt(n++, o.matrix);
    }
  }
  clouds.add(puffs);
  scene.add(clouds);
  return clouds;
}

export function buildArena(scene) {
  const arena = new THREE.Group();
  scene.add(arena);

  const field = add(arena, new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: fieldTexture() }), 0, 0, 0, { receive: true });
  field.name = 'field';

  buildWalls(arena);
  buildGoal(arena, -1, 0);
  buildGoal(arena, 1, 1);
  const crowd = buildStands(arena);
  const clouds = buildScenery(scene);
  return { crowd, clouds };
}
