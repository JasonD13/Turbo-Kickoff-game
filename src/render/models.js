import * as THREE from 'three';
import { BALL } from '../sim/constants.js';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

function part(parent, geo, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/**
 * A chunky low-poly car. Origin is the centre of the physics hitbox, so the
 * ground is at y = -0.55. Returns the parts the view animates.
 */
export function createCarModel(color) {
  const root = new THREE.Group(); // position + yaw + pitch
  const flip = new THREE.Group(); // dodge flips spin this
  const body = new THREE.Group(); // lean when turning
  root.add(flip);
  flip.add(body);

  const paint = lambert(color);
  const accent = lambert(new THREE.Color(color).multiplyScalar(0.7));
  const dark = lambert(0x262c3a);
  const white = lambert(0xf4f6fb);
  const glass = lambert(0x9fd8ff, { emissive: 0x1d4466 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const tail = new THREE.MeshBasicMaterial({ color: 0xff4d4d });

  part(body, box(2.2, 0.5, 3.8), paint, 0, 0.08, 0);
  part(body, box(2.26, 0.22, 3.4), accent, 0, -0.12, 0); // side skirts
  part(body, box(1.7, 0.55, 1.8), paint, 0, 0.6, -0.35); // cabin
  part(body, box(1.6, 0.42, 0.06), glass, 0, 0.6, 0.57, false); // windscreen
  part(body, box(1.74, 0.32, 1.25), glass, 0, 0.63, -0.4, false); // side windows
  part(body, box(1.55, 0.3, 0.06), glass, 0, 0.62, -1.27, false); // rear window
  part(body, box(0.5, 0.03, 1.6), white, 0, 0.345, 1.1, false); // bonnet stripe
  part(body, box(0.5, 0.03, 1.8), white, 0, 0.885, -0.35, false); // roof stripe
  part(body, box(2.0, 0.3, 0.3), dark, 0, -0.05, 1.95); // front bumper
  part(body, box(2.0, 0.3, 0.25), dark, 0, -0.05, -1.95); // rear bumper
  part(body, box(0.45, 0.16, 0.06), lamp, -0.65, 0.12, 1.92, false);
  part(body, box(0.45, 0.16, 0.06), lamp, 0.65, 0.12, 1.92, false);
  part(body, box(0.4, 0.14, 0.06), tail, -0.7, 0.15, -1.92, false);
  part(body, box(0.4, 0.14, 0.06), tail, 0.7, 0.15, -1.92, false);
  // spoiler
  part(body, box(0.12, 0.35, 0.12), dark, -0.7, 0.5, -1.7);
  part(body, box(0.12, 0.35, 0.12), dark, 0.7, 0.5, -1.7);
  part(body, box(2.2, 0.1, 0.55), accent, 0, 0.72, -1.75);
  // exhausts
  const pipe = new THREE.CylinderGeometry(0.16, 0.16, 0.3, 8).rotateX(Math.PI / 2);
  part(body, pipe, dark, -0.45, -0.05, -2.1);
  part(body, pipe, dark, 0.45, -0.05, -2.1);

  // Wheels: pivot (steering) -> spinner (rolling) -> tyre mesh.
  const tyreGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.42, 12).rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.44, 6).rotateZ(Math.PI / 2);
  const spinners = [];
  const pivots = [];
  for (const [x, z, front] of [[-1.12, 1.3, true], [1.12, 1.3, true], [-1.12, -1.3, false], [1.12, -1.3, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.07, z);
    const spinner = new THREE.Group();
    pivot.add(spinner);
    part(spinner, tyreGeo, dark, 0, 0, 0);
    part(spinner, hubGeo, white, 0, 0, 0, false);
    flip.add(pivot);
    spinners.push(spinner);
    if (front) pivots.push(pivot);
  }

  return { root, flip, body, spinners, pivots, spin: 0, pitch: 0, lean: 0 };
}

/** Low-poly football: white with dark pentagon patches. */
export function createBallModel() {
  const geo = new THREE.IcosahedronGeometry(BALL.radius, 2);
  const pos = geo.attributes.position;
  const t = (1 + Math.sqrt(5)) / 2;
  const corners = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
    [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((c) => new THREE.Vector3(...c).normalize());

  const colors = new Float32Array(pos.count * 3);
  const light = new THREE.Color(0xf7f7f2);
  const darkC = new THREE.Color(0x2b2f3a);
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.x += pos.getX(i + k), c.y += pos.getY(i + k), c.z += pos.getZ(i + k);
    c.normalize();
    const nearCorner = corners.some((v) => v.dot(c) > 0.95);
    const col = nearCorner ? darkC : light;
    for (let k = 0; k < 3; k++) col.toArray(colors, (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = true;
  return mesh;
}

/** Boost pad: a base plate plus an orb (big) or a glowing disc (small). */
export function createPadModel(big) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(big ? 2.4 : 1.3, big ? 2.6 : 1.4, 0.16, big ? 10 : 8),
    lambert(0x3b4256),
  );
  base.position.y = 0.08;
  base.receiveShadow = true;
  g.add(base);

  const glowMat = new THREE.MeshBasicMaterial({ color: big ? 0xffa21f : 0xffd54a });
  const glow = big
    ? new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), glowMat)
    : new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 8), glowMat);
  glow.position.y = big ? 1.6 : 0.2;
  g.add(glow);
  return { group: g, glow, big, baseY: glow.position.y };
}
