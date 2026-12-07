import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Row } from '../data';
import { buildModel, partCount, projectEdges, setExplode } from './model';

export type ViewFormat = 'xvl' | 'pdf' | 'web3d';
export const FORMATS: { id: ViewFormat; label: string; note: string }[] = [
  { id: 'xvl', label: 'XVL', note: '軽量3D。断面・分解・寸法の確認ができます' },
  { id: 'pdf', label: 'PDF', note: '図面（三面図）。印刷や社外への受け渡し向け' },
  { id: 'web3d', label: 'Web3D', note: 'ブラウザだけで回して見られます（専用ソフト不要）' },
];

export default function Viewer({ row, format, onFormat, onLook, segClass = '' }: { row: Row; format: ViewFormat; onFormat: (f: ViewFormat) => void; onLook?: () => void; segClass?: string }) {
  const file = String(row['ファイル名']);
  return (
    <div className="viewer">
      <div className="viewer-head">
        <div className={`seg ${segClass}`} role="tablist" aria-label="表示形式">
          {FORMATS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={format === f.id} className={format === f.id ? 'on' : ''} onClick={() => { onFormat(f.id); onLook?.(); }}>{f.label}</button>
          ))}
        </div>
        <span className="muted small">{FORMATS.find((f) => f.id === format)?.note}</span>
      </div>
      {format === 'pdf' ? <Drawing row={row} /> : <Three3D key={file + format} file={file} cad={String(row['CAD'])} tools={format === 'xvl'} onLook={onLook} />}
    </div>
  );
}

function Three3D({ file, cad, tools, onLook }: { file: string; cad: string; tools: boolean; onLook?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ model: THREE.Group } | null>(null);
  const [section, setSection] = useState(false);
  const [explode, setExp] = useState(0);
  const [size, setSize] = useState('');
  const [parts, setParts] = useState(1);
  const [canExplode, setCanExplode] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(tools ? 0xeef2f4 : 0xffffff);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(1, 2, 1.5); scene.add(sun);
    const model = buildModel(file, cad);
    scene.add(model);
    if (tools) {
      for (const m of model.children as THREE.Mesh[]) {
        const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: 0x1b2a33 }));
        m.add(l);
      }
    }
    const box = new THREE.Box3().setFromObject(model);
    const dim = box.getSize(new THREE.Vector3());
    setSize(`${Math.round(dim.x)} × ${Math.round(dim.y)} × ${Math.round(dim.z)} mm`);
    setParts(partCount(model));
    setCanExplode(model.children.some((m) => (m.userData.explode as THREE.Vector3).lengthSq() > 0));
    const r = dim.length() / 2;
    const camera = new THREE.PerspectiveCamera(35, 1, r / 50, r * 20);
    camera.position.set(r * 2.0, r * 1.4, r * 2.6);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = !tools;
    controls.autoRotateSpeed = 1.2;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    let raf = 0;
    const loop = () => { controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
    loop();
    api.current = { model };
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).clippingPlanes = [];
      });
      renderer.dispose(); renderer.domElement.remove(); api.current = null;
    };
  }, [file, cad, tools]);

  useEffect(() => {
    if (!api.current) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    api.current.model.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) { m.clippingPlanes = section ? [plane] : []; m.needsUpdate = true; }
    });
  }, [section]);
  useEffect(() => { if (api.current) setExplode(api.current.model, explode); }, [explode]);

  return (
    <div className="viewer-body">
      <div ref={host} className="canvas-host" aria-label={`${file} の3D表示`} onPointerDown={onLook} onWheel={onLook}>
        {failed && <div className="muted empty">このブラウザでは3D表示を開けませんでした。PDFの図面で確認できます。</div>}
        <span className="canvas-hint">ドラッグで回転・ホイールで拡大</span>
      </div>
      {tools && (
        <div className="viewer-tools">
          <label className="check"><input type="checkbox" checked={section} onChange={(e) => setSection(e.target.checked)} />断面を見る</label>
          {canExplode && (
            <label className="range">分解
              <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExp(Number(e.target.value))} aria-label="分解の量" />
            </label>
          )}
          <span className="grow" />
          <span className="muted small">外形寸法 <b className="mono">{size}</b>・部品 {parts}</span>
        </div>
      )}
    </div>
  );
}

function Drawing({ row }: { row: Row }) {
  const file = String(row['ファイル名']);
  const views = useMemo(() => projectEdges(buildModel(file, String(row['CAD']))), [file, row]);
  // 三面図の配置：正面図（左下）・平面図（左上）・側面図（右下）
  const bounds = (s: number[][]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [a, b, c, d] of s) { x0 = Math.min(x0, a, c); x1 = Math.max(x1, a, c); y0 = Math.min(y0, b, d); y1 = Math.max(y1, b, d); }
    return { x0, y0, w: x1 - x0, h: y1 - y0 };
  };
  const bf = bounds(views.front), bt = bounds(views.top), bs = bounds(views.side);
  const gap = Math.max(bf.w, bf.h) * 0.18;
  const W = bf.w + gap + bs.w, H = bt.h + gap + bf.h;
  const scale = Math.min(520 / W, 300 / H);
  const place = (s: number[][], b: ReturnType<typeof bounds>, ox: number, oy: number) =>
    s.map(([a, c, d, e]) => `M${((a - b.x0) * scale + ox).toFixed(1)} ${((c - b.y0) * scale + oy).toFixed(1)}L${((d - b.x0) * scale + ox).toFixed(1)} ${((e - b.y0) * scale + oy).toFixed(1)}`).join('');
  const ox = 40, oy = 34;
  const frontY = oy + (bt.h + gap) * scale, sideX = ox + (bf.w + gap) * scale;
  const approved = row['状態'] === '承認済';
  return (
    <div className="viewer-body drawing">
      <svg viewBox="0 0 640 440" role="img" aria-label={`${file} の図面`}>
        <rect x="8" y="8" width="624" height="424" fill="#fff" stroke="#1b2a33" strokeWidth="1.5" />
        <path d={place(views.top, bt, ox, oy)} stroke="#1b2a33" strokeWidth="0.6" fill="none" />
        <path d={place(views.front, bf, ox, frontY)} stroke="#1b2a33" strokeWidth="0.6" fill="none" />
        <path d={place(views.side, bs, sideX, frontY)} stroke="#1b2a33" strokeWidth="0.6" fill="none" />
        <text x={ox} y={oy - 10} fontSize="10" fill="#5a6b75">平面図</text>
        <text x={ox} y={frontY - 8} fontSize="10" fill="#5a6b75">正面図</text>
        <text x={sideX} y={frontY - 8} fontSize="10" fill="#5a6b75">側面図</text>
        <g transform="translate(392 348)" fontSize="10" fill="#1b2a33">
          <rect width="232" height="76" fill="#fff" stroke="#1b2a33" />
          <line x1="0" y1="25" x2="232" y2="25" stroke="#1b2a33" /><line x1="0" y1="50" x2="232" y2="50" stroke="#1b2a33" />
          <line x1="58" y1="0" x2="58" y2="76" stroke="#1b2a33" /><line x1="150" y1="25" x2="150" y2="76" stroke="#1b2a33" />
          <text x="6" y="17">品名</text><text x="64" y="17" fontWeight="700">{String(row['品名'])}</text>
          <text x="6" y="42">品番</text><text x="64" y="42">{String(row['品番'])}</text><text x="156" y="42">版 {String(row['版'])}</text>
          <text x="6" y="67">尺度</text><text x="64" y="67">1:{Math.max(1, Math.round(1 / scale))}</text><text x="156" y="67">{approved ? '承認済' : '承認前'}</text>
        </g>
        {!approved && <text x="320" y="230" fontSize="54" fill="#c0392b" opacity="0.12" textAnchor="middle" transform="rotate(-18 320 230)">承認前</text>}
      </svg>
    </div>
  );
}
