// BOMエディター：CADの構成からEBOMを作り、品目と属性を直して、XMLを出す
import { Fragment, useMemo, useState } from 'react';
import { Row } from '../data';
import { addRow, buildEbom, cadOf, ebomTops, info, localOf, now, removeRows, sheet, syncEbom, updateRow } from '../store';
import { PageProps } from './types';
import { CadBadge } from './Work';

const PROC = ['内製', '購入', '支給'];

function toXml(rows: Row[], top: string, meta: { partNo: string; name: string; version: string; by: string }) {
  const doc = document.implementation.createDocument('urn:plmconsole:ebom:1', 'EBOM', null);
  const root = doc.documentElement;
  const attrs: [string, string][] = [['product', meta.partNo], ['name', meta.name], ['cadFile', top], ['version', meta.version], ['status', '作業中'], ['createdAt', now()], ['createdBy', meta.by]];
  for (const [k, v] of attrs) root.setAttribute(k, v);
  const add = (parent: Element, parentId: string) => {
    rows.filter((r) => r['親行ID'] === parentId && r['差分'] !== 'CADから削除').sort((a, b) => Number(a['並び']) - Number(b['並び'])).forEach((r, i) => {
      const el = doc.createElementNS('urn:plmconsole:ebom:1', 'Item');
      el.setAttribute('seq', String(i + 1));
      el.setAttribute('partNo', String(r['品番'] ?? ''));
      el.setAttribute('name', String(r['品名'] ?? ''));
      el.setAttribute('qty', String(r['員数'] ?? ''));
      el.setAttribute('procurement', String(r['手配区分'] ?? ''));
      if (r['材質']) el.setAttribute('material', String(r['材質']));
      el.setAttribute('source', r['出所'] === '手動' ? 'manual' : 'cad');
      if (r['CADファイル']) el.setAttribute('cadFile', String(r['CADファイル']));
      if (r['種類']) el.setAttribute('itemKind', String(r['種類']));
      if (r['備考']) el.setAttribute('note', String(r['備考']));
      parent.appendChild(el);
      add(el, String(r['行ID']));
    });
  };
  const topRow = rows.find((r) => !r['親行ID']);
  if (topRow) add(root, String(topRow['行ID']));
  const raw = new XMLSerializer().serializeToString(doc);
  // 1要素1行に整える
  let depth = 0;
  const lines = raw.replace(/></g, '>\n<').split('\n').map((l) => {
    if (l.startsWith('</')) depth--;
    const out = '  '.repeat(Math.max(0, depth)) + l;
    if (!l.startsWith('</') && !l.endsWith('/>') && !l.includes('</')) depth++;
    return out;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${lines.join('\n')}\n`;
}

export default function Bom({ data, setData, me, toast }: PageProps) {
  const tops = ebomTops(data);
  const [top, setTop] = useState(tops[0] ?? '');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [xml, setXml] = useState('');
  // mcframeへ構成を送る（デモでは実際には送らない）
  const [sending, setSending] = useState<'' | 'busy' | 'done'>('');
  const [sentAt, setSentAt] = useState('');
  const [onlyDiff, setOnlyDiff] = useState(false);
  const rows = useMemo(() => sheet(data, 'EBOM').filter((r) => r['製品'] === top), [data, top]);
  const topItem = cadOf(data, top) ?? localOf(data, top);
  const registered = !!cadOf(data, top);
  const version = info(data, `EBOM版:${top}`) || '1';
  const made = info(data, `EBOM作成:${top}`);
  const diffs = rows.filter((r) => r['差分']).length;

  const kidsOf = (id: string) => rows.filter((r) => r['親行ID'] === id).sort((a, b) => Number(a['並び']) - Number(b['並び']));
  const topRow = rows.find((r) => !r['親行ID']);
  const set = (id: unknown, patch: Row) => setData(updateRow(data, 'EBOM', (r) => r['製品'] === top && r['行ID'] === id, patch));
  const toggle = (id: string) => { const s = new Set(open); if (s.has(id)) s.delete(id); else s.add(id); setOpen(s); };

  const create = () => {
    const d = buildEbom(data, top, me.userId);
    setData(d);
    const t = sheet(d, 'EBOM').find((r) => r['製品'] === top && !r['親行ID']);
    setOpen(new Set(t ? [String(t['行ID'])] : []));
    setXml('');
    toast(`CADの構成からEBOMを作りました（${sheet(d, 'EBOM').filter((r) => r['製品'] === top).length}行）`);
  };
  const addManual = (parent: Row) => {
    const n = Math.max(0, ...rows.map((r) => Number(String(r['行ID']).replace(/\D/g, '')) || 0)) + 1;
    setData(addRow(data, 'EBOM', { 製品: top, 行ID: `E${String(n).padStart(4, '0')}`, 親行ID: parent['行ID'], 品番: '', 品名: '新しい品目', 員数: 1, 手配区分: '購入', 材質: '', 出所: '手動', CADファイル: '', 構成パス: '', 並び: n }));
    setOpen(new Set(open).add(String(parent['行ID'])));
    toast(`「${parent['品名']}」の下に手動の品目を足しました。品番と品名を入れてください`);
  };

  // CADにない品目（油脂・ラベル・梱包材・書類など）を、場所と中身を決めて足す
  const [adding, setAdding] = useState(false);
  const addItem = (f: Row) => {
    const n = Math.max(0, ...rows.map((r) => Number(String(r['行ID']).replace(/\D/g, '')) || 0)) + 1;
    setData(addRow(data, 'EBOM', { 製品: top, 行ID: `E${String(n).padStart(4, '0')}`, 並び: n, 出所: '手動', CADファイル: '', 構成パス: '', ...f }));
    const parent = rows.find((r) => r['行ID'] === f['親行ID']);
    setOpen(new Set(open).add(String(f['親行ID'])));
    setAdding(false);
    toast(`「${parent?.['品名'] ?? ''}」の下に「${f['品名']}」を追加しました（CADにない品目・手動）`);
  };

  const line = (r: Row, depth: number): JSX.Element => {
    const id = String(r['行ID']);
    const ch = kidsOf(id);
    const isOpen = open.has(id);
    const manual = r['出所'] === '手動';
    const gone = r['差分'] === 'CADから削除';
    if (onlyDiff && !r['差分'] && !manual && !ch.some((c) => c['差分'] || c['出所'] === '手動')) return <Fragment key={id}>{isOpen && ch.map((c) => line(c, depth + 1))}</Fragment>;
    return (
      <Fragment key={id}>
        <tr className={gone ? 'off' : manual ? 'manual' : ''}>
          <td>
            <span className="bom-name" style={{ paddingLeft: depth * 16 }}>
              {ch.length ? <button type="button" className="twist" aria-expanded={isOpen} aria-label={isOpen ? 'たたむ' : '開く'} onClick={() => toggle(id)}>{isOpen ? '▾' : '▸'}</button> : <span className="twist" />}
              {manual ? <input className="cell mono" aria-label="品番" value={String(r['品番'] ?? '')} placeholder="品番" onChange={(e) => set(id, { 品番: e.target.value })} /> : <span className="mono">{r['品番']}</span>}
            </span>
          </td>
          <td>{manual ? <input className="cell" aria-label="品名" value={String(r['品名'] ?? '')} onChange={(e) => set(id, { 品名: e.target.value })} /> : <span className="ellipsis name-cell">{r['品名']}</span>}</td>
          <td><input className="cell num mono" type="number" min={0} aria-label={`${r['品名']}の員数`} value={Number(r['員数'] ?? 0)} onChange={(e) => set(id, { 員数: Number(e.target.value) })} /></td>
          <td><select className="cell" aria-label={`${r['品名']}の手配区分`} value={String(r['手配区分'] ?? '')} onChange={(e) => set(id, { 手配区分: e.target.value })}>{PROC.map((p) => <option key={p}>{p}</option>)}</select></td>
          <td><input className="cell" aria-label={`${r['品名']}の材質`} value={String(r['材質'] ?? '')} onChange={(e) => set(id, { 材質: e.target.value })} /></td>
          <td>
            {manual ? <span className="src manual" title={String(r['備考'] ?? '')}>手動{r['種類'] ? `・${r['種類']}` : ''}</span> : <span className="src cad"><CadBadge cad={cadOf(data, String(r['CADファイル']))?.['CAD'] ?? localOf(data, String(r['CADファイル']))?.['CAD']} />CAD</span>}
            {r['差分'] ? <span className={`diff ${gone ? 'del' : ''}`}>{String(r['差分'])}</span> : null}
          </td>
          <td className="row-acts">
            {ch.length > 0 && !gone && <button type="button" className="btn sm ghost" onClick={() => addManual(r)} title="この下に手動の品目を足す">＋品目</button>}
            {(manual || gone) && <button type="button" className="btn sm ghost" onClick={() => { setData(removeRows(data, 'EBOM', (x) => x['製品'] === top && x['行ID'] === id)); toast('品目を削除しました'); }}>削除</button>}
          </td>
        </tr>
        {isOpen && ch.map((c) => line(c, depth + 1))}
      </Fragment>
    );
  };

  return (
    <div className="page">
      <div className="page-title"><h1>BOMエディター</h1><span className="muted">CADの構成からEBOMを作り、品目や属性を直して、XML作成またはmcframeへ構成を送ります（デモでは実際には送りません）</span></div>
      <section className="panel form-panel">
        <div className="row wrap">
          <div className="field">
            <label htmlFor="bom-top">製品（総組）</label>
            <select id="bom-top" className="input" value={top} onChange={(e) => { setTop(e.target.value); setXml(''); }}>
              {tops.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="bom-meta">
            <span>{topItem?.['品名']}<span className="muted small">・{topItem?.['品番']}</span></span>
            <span className="muted small">{registered ? 'PDMに登録済みの構成から作ります' : 'PDMに未登録のため、ローカルPCの構成から作ります（一般ユーザーの手順1で登録できます）'}</span>
            {made && <span className="muted small">EBOM 版{version}・作業中・作成 {made.split(' ').slice(0, 2).join(' ')}</span>}
            {sentAt && <span className="muted small">mcframeへ連携済み {sentAt}</span>}
          </div>
          <span className="grow" />
          {rows.length === 0
            ? <button type="button" className="btn primary" disabled={!top} onClick={create}>CADの構成からEBOMを作る</button>
            : <>
              <button type="button" className="btn" onClick={() => { const r = syncEbom(data, top); setData(r.data); toast(r.added || r.removed ? `CADの変更を取り込みました（追加${r.added}・削除の印${r.removed}）` : 'CADの構成に変更はありませんでした'); }}>CADの変更を取り込む</button>
              <button type="button" className="btn primary" onClick={() => { setXml(toXml(rows, top, { partNo: String(topItem?.['品番'] ?? ''), name: String(topItem?.['品名'] ?? ''), version, by: me.userId })); toast('XMLを作成しました'); }}>XML作成</button>
              <button type="button" className="btn primary" onClick={() => { setSending('busy'); window.setTimeout(() => { setSending('done'); setSentAt(now().slice(0, 16)); }, 3000); }}>mcframeへ構成を送る</button>
            </>}
        </div>
      </section>

      {rows.length > 0 && topRow && (
        <section className="panel">
          <div className="panel-head">
            <b>EBOM</b><span className="muted small">{rows.length}行・手動 {rows.filter((r) => r['出所'] === '手動').length}{diffs ? `・差分 ${diffs}` : ''}</span>
            <span className="grow" />
            <button type="button" className="btn sm primary" onClick={() => setAdding(true)}>＋ CADにない品目を追加</button>
            <button type="button" className="btn sm" onClick={() => setOpen(new Set(rows.filter((r) => kidsOf(String(r['行ID'])).length).map((r) => String(r['行ID']))))}>すべて開く</button>
            <button type="button" className="btn sm" onClick={() => setOpen(new Set([String(topRow['行ID'])]))}>1階層だけ</button>
            <label className="inline"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />差分と手動だけ</label>
          </div>
          <div className="table-wrap bom-wrap">
            <table className="bom">
              <thead><tr><th>品番</th><th>品名</th><th>員数</th><th>手配区分</th><th>材質</th><th>出所</th><th /></tr></thead>
              <tbody>{line(topRow, 0)}</tbody>
            </table>
          </div>
        </section>
      )}

      {xml && (
        <section className="panel">
          <div className="panel-head">
            <b>XML</b><span className="muted small">自社形式（urn:plmconsole:ebom:1）。承認前でも出せるよう、状態と版を書き込みます</span>
            <span className="grow" />
            <button type="button" className="btn sm" onClick={() => { navigator.clipboard?.writeText(xml).then(() => toast('XMLをコピーしました'), () => toast('コピーできませんでした')); }}>コピー</button>
            <button type="button" className="btn sm" onClick={() => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
              a.download = `EBOM_${topItem?.['品番'] ?? 'product'}_v${version}.xml`;
              a.click(); URL.revokeObjectURL(a.href);
            }}>ダウンロード</button>
          </div>
          <pre className="xml" aria-label="作ったXML">{xml}</pre>
        </section>
      )}
      {adding && topRow && <AddItemDialog places={rows.filter((r) => r === topRow || kidsOf(String(r['行ID'])).length > 0)} topId={String(topRow['行ID'])} onCancel={() => setAdding(false)} onAdd={addItem} />}
      {sending && (
        <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy={sending === 'busy'} aria-labelledby="mc-title">
          <div className="loading-box">
            {sending === 'busy'
              ? <><span className="spinner" aria-hidden="true" /><b id="mc-title">mcframe連携中</b><span className="muted small">EBOM 版{version}（{rows.length}行）の構成を送っています</span></>
              : <><span className="mc-ok" aria-hidden="true">✓</span><b id="mc-title">正しく連携されました</b><button type="button" className="btn primary" onClick={() => setSending('')}>OK</button></>}
          </div>
        </div>
      )}
    </div>
  );
}

const KINDS = ['油脂・ケミカル', 'ラベル・銘板', '梱包材', '取扱説明書・書類', '組立用の副資材', 'その他'];
const SAMPLE: Record<string, { 品名: string; 手配区分: string; 材質: string }> = {
  '油脂・ケミカル': { 品名: 'フォークオイル G10', 手配区分: '購入', 材質: '' },
  'ラベル・銘板': { 品名: '注意ラベル', 手配区分: '購入', 材質: 'PET' },
  '梱包材': { 品名: '梱包箱', 手配区分: '購入', 材質: '段ボール' },
  '取扱説明書・書類': { 品名: '取扱説明書', 手配区分: '内製', 材質: '' },
  '組立用の副資材': { 品名: 'ねじロック剤', 手配区分: '購入', 材質: '' },
  'その他': { 品名: '', 手配区分: '購入', 材質: '' },
};
/** CADにない品目を追加するダイアログ */
function AddItemDialog({ places, topId, onCancel, onAdd }: { places: Row[]; topId: string; onCancel: () => void; onAdd: (f: Row) => void }) {
  const [f, setF] = useState<Row>({ 親行ID: topId, 種類: KINDS[0], 品番: '', ...SAMPLE[KINDS[0]], 員数: 1, 備考: '' });
  const ok = String(f['品名'] ?? '').trim() && Number(f['員数']) > 0;
  const inp = (k: string, label: string, type = 'text') => (
    <div className="field"><label htmlFor={`ai-${k}`}>{label}</label><input id={`ai-${k}`} className="input" type={type} value={String(f[k] ?? '')} onChange={(e) => setF({ ...f, [k]: type === 'number' ? Number(e.target.value) : e.target.value })} /></div>
  );
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="ai-title">
      <div className="modal">
        <div className="modal-head"><h2 id="ai-title">CADにない品目を追加</h2></div>
        <div className="modal-body">
          <p className="muted small">油脂やラベル、梱包材、書類など、CADにはないけれど手配や生産に要る品目をEBOMに足します。CADの変更を取り込んでも消えません。</p>
          <div className="field"><label htmlFor="ai-place">追加する場所（この下に入ります）</label>
            <select id="ai-place" className="input" value={String(f['親行ID'])} onChange={(e) => setF({ ...f, 親行ID: e.target.value })}>
              {places.map((r) => <option key={String(r['行ID'])} value={String(r['行ID'])}>{r['品番']} {r['品名']}</option>)}
            </select>
          </div>
          <div className="field"><span className="lbl">種類</span>
            <div className="chips">{KINDS.map((k) => <button key={k} type="button" className={`chip-btn${f['種類'] === k ? ' on' : ''}`} aria-pressed={f['種類'] === k} onClick={() => setF({ ...f, 種類: k, ...SAMPLE[k] })}>{k}</button>)}</div>
          </div>
          <div className="form-grid">
            {inp('品番', '品番（空欄なら手配時に採番）')}{inp('品名', '品名')}
            {inp('員数', '員数', 'number')}
            <div className="field"><label htmlFor="ai-proc">手配区分</label>
              <select id="ai-proc" className="input" value={String(f['手配区分'])} onChange={(e) => setF({ ...f, 手配区分: e.target.value })}>{PROC.map((p) => <option key={p}>{p}</option>)}</select>
            </div>
            {inp('材質', '材質')}{inp('備考', '備考')}
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className="btn primary" disabled={!ok} onClick={() => onAdd(f)}>追加する</button>
        </div>
      </div>
    </div>
  );
}
