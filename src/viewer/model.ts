// デモ用の3D形状：実際のCADデータは持たないので、ファイル名から部品らしい形を組み立てる
import * as THREE from 'three';

const MAT = {
  metal: new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.55, roughness: 0.38, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3b4650, metalness: 0.4, roughness: 0.55, side: THREE.DoubleSide }),
  accent: new THREE.MeshStandardMaterial({ color: 0x2f8ea3, metalness: 0.25, roughness: 0.45, side: THREE.DoubleSide }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x24292e, metalness: 0.05, roughness: 0.9, side: THREE.DoubleSide }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }),
};
type MatName = keyof typeof MAT;

/** 部品を1つ置く。explode は分解表示で動く向き */
function part(g: THREE.Group, geo: THREE.BufferGeometry, mat: MatName, pos: [number, number, number], explode: [number, number, number] = [0, 0, 0], rot?: [number, number, number]) {
  const m = new THREE.Mesh(geo, MAT[mat]);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.userData.base = m.position.clone();
  m.userData.explode = new THREE.Vector3(...explode);
  g.add(m);
  return m;
}

const cylX = (r: number, len: number, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
const cylY = (r: number, len: number, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg);
const tube = (ro: number, ri: number, len: number) => {
  const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI * 2, false);
  const h = new THREE.Path(); h.absarc(0, 0, ri, 0, Math.PI * 2, true); s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, -len / 2, 0);
};
const plateWithHoles = (w: number, h: number, t: number, holes: [number, number, number][]) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.lineTo(-w / 2, -h / 2);
  for (const [x, y, r] of holes) { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -t / 2);
};

function roller(g: THREE.Group, x: number, y: number, z: number, len: number, r: number, ex: [number, number, number]) {
  part(g, cylX(r, len), 'metal', [x, y, z], ex);
  part(g, cylX(r * 0.35, len + 40), 'dark', [x, y, z], ex);
}

function conveyor(g: THREE.Group) {
  const L = 1200, W = 600, H = 700;
  for (const s of [-1, 1]) {
    part(g, plateWithHoles(L, 120, 8, [[-L / 2 + 60, 0, 12], [L / 2 - 60, 0, 12], [0, 0, 12]]), 'accent', [0, H, s * (W / 2 + 20)], [0, 0, s * 260]);
    for (const x of [-L / 2 + 80, L / 2 - 80]) part(g, new THREE.BoxGeometry(50, H - 60, 50), 'dark', [x, (H - 60) / 2, s * (W / 2 + 20)], [0, -180, s * 260]);
  }
  for (let i = 0; i < 7; i++) {
    const x = -L / 2 + 80 + (i * (L - 160)) / 6;
    const end = i === 0 || i === 6;
    roller(g, 0, 0, 0, W, end ? 45 : 30, [0, 0, 0]);
    const r = g.children.slice(-2);
    for (const m of r) { m.position.set(x, H + (end ? 0 : 15), 0); m.userData.base = m.position.clone(); m.rotation.y = Math.PI / 2; m.userData.explode = new THREE.Vector3(0, 220, 0); }
  }
  part(g, new THREE.BoxGeometry(L - 40, 6, W - 30), 'rubber', [0, H + 48, 0], [0, 420, 0]);
  part(g, new THREE.BoxGeometry(L - 40, 6, W - 30), 'rubber', [0, H - 48, 0], [0, -120, 0]);
  part(g, new THREE.BoxGeometry(160, 200, 10), 'gold', [L / 2 - 80, H - 40, W / 2 + 120], [260, 0, 200]);
  part(g, cylX(70, 220), 'dark', [L / 2 - 80, H - 40, W / 2 + 240], [400, 0, 320], [0, Math.PI / 2, 0]);
}

function bracket(g: THREE.Group, cad: string) {
  part(g, plateWithHoles(180, 120, 12, [[-55, -25, 9], [55, -25, 9], [-55, 30, 9], [55, 30, 9]]).rotateX(-Math.PI / 2), 'gold', [0, 0, 0], [0, -60, 0]);
  part(g, plateWithHoles(180, 140, 12, [[0, 10, 38], [-60, 50, 6], [60, 50, 6]]), 'gold', [0, 76, -54], [0, 40, -80]);
  for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(10, 60, 60).translate(0, 0, 0), 'gold', [s * 85, 30, -30], [s * 80, 0, 0], [Math.PI / 4, 0, 0]);
  if (cad.includes('CATIA')) part(g, cylY(4, 1), 'gold', [0, -6, 0]);
}

function forkTube(g: THREE.Group, x: number, ex: number) {
  part(g, tube(30, 24, 520), 'metal', [x, 520, 0], [ex, 220, 0]);
  part(g, tube(38, 30, 420), 'dark', [x, 210, 0], [ex, -120, 0]);
  part(g, cylY(42, 40), 'dark', [x, 0, 18], [ex, -260, 0]);
  part(g, cylY(34, 18), 'rubber', [x, 432, 0], [ex, 60, 0]);
}

function spring(g: THREE.Group) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 600; i++) { const t = i / 600; pts.push(new THREE.Vector3(Math.cos(t * Math.PI * 18) * 26, t * 360, Math.sin(t * Math.PI * 18) * 26)); }
  part(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 4.5, 10), 'accent', [0, 0, 0]);
}

function bolt(g: THREE.Group) {
  part(g, cylY(12, 10, 6), 'dark', [0, 50, 0], [0, 60, 0]);
  part(g, cylY(6, 90), 'metal', [0, 0, 0]);
}

function generic(g: THREE.Group) {
  part(g, plateWithHoles(160, 100, 40, [[-40, 0, 14], [40, 0, 14]]), 'metal', [0, 0, 0]);
}

/** ファイル名とCADからデモ用の形を作る */
export function buildModel(file: string, cad = ''): THREE.Group {
  const g = new THREE.Group();
  const f = file.toUpperCase();
  if (f.includes('CONVEYOR_UNIT')) conveyor(g);
  else if (f.includes('ROLLER')) roller(g, 0, 0, 0, 600, 45, [0, 0, 0]);
  else if (f.includes('FRAME_SIDE')) part(g, plateWithHoles(1200, 120, 8, [[-540, 0, 12], [540, 0, 12], [0, 0, 12], [-270, 30, 6], [270, 30, 6]]), 'accent', [0, 0, 0]);
  else if (f.includes('BELT')) { part(g, new THREE.BoxGeometry(1160, 6, 570), 'rubber', [0, 48, 0]); part(g, new THREE.BoxGeometry(1160, 6, 570), 'rubber', [0, -48, 0]); for (const s of [-1, 1]) part(g, tube(51, 45, 570).rotateX(Math.PI / 2), 'rubber', [s * 580, 0, 0]); }
  else if (f.includes('BRACKET') || f.includes('CLAMP') || f.includes('BRIDGE')) bracket(g, cad);
  else if (f.includes('SPRING')) spring(g);
  else if (f.includes('BOLT') || f.includes('NUT') || f.includes('SCREW')) bolt(g);
  else if (f.includes('SUSPENSION') || f.includes('FORK') || f.includes('ASSY')) {
    forkTube(g, -110, -120); forkTube(g, 110, 120);
    part(g, new THREE.BoxGeometry(320, 40, 90), 'gold', [0, 820, 0], [0, 220, 0]);
    part(g, new THREE.BoxGeometry(300, 30, 80), 'gold', [0, 700, 0], [0, 120, 0]);
    part(g, cylY(18, 180), 'dark', [0, 770, -40], [0, 160, -120]);
  } else if (f.includes('TUBE')) { part(g, tube(38, 30, 420), 'dark', [0, 0, 0]); part(g, cylY(42, 40), 'dark', [0, -210, 18]); part(g, plateWithHoles(70, 50, 14, [[0, 0, 9]]), 'dark', [0, -210, 60]); }
  else generic(g);
  // 原点を形の中心へ
  const box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(new THREE.Vector3());
  for (const m of g.children) { m.position.sub(c); m.userData.base = m.position.clone(); }
  return g;
}

export function partCount(g: THREE.Group) {
  return g.children.length;
}

/** 分解表示：0〜1 */
export function setExplode(g: THREE.Group, k: number) {
  for (const m of g.children) m.position.copy((m.userData.base as THREE.Vector3).clone().addScaledVector(m.userData.explode as THREE.Vector3, k));
}

/** 図面用：エッジを3方向に投影した線分 */
export function projectEdges(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const segs: { front: number[][]; top: number[][]; side: number[][] } = { front: [], top: [], side: [] };
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const m of g.children as THREE.Mesh[]) {
    const e = new THREE.EdgesGeometry(m.geometry, 30);
    const p = e.getAttribute('position');
    for (let i = 0; i < p.count; i += 2) {
      a.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(p, i + 1).applyMatrix4(m.matrixWorld);
      segs.front.push([a.x, -a.y, b.x, -b.y]);
      segs.top.push([a.x, a.z, b.x, b.z]);
      segs.side.push([a.z, -a.y, b.z, -b.y]);
    }
    e.dispose();
  }
  return segs;
}
