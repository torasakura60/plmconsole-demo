// プロジェクト画面の「ドキュメント」と「試作・試験情報」タブ（設計書 v0.9.3）
import { useMemo, useState } from 'react';
import { DemoData, Row } from '../data';
import { Icon } from '../Icon';
import { addDocFolder, parseGrid, sheet, userName } from '../store';

/** 見本の文書（HTML）を表示する前に、スクリプトやイベント属性を取り除く。読み込んだExcelの中身もここを通る */
function safeHtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((e) => e.remove());
  doc.querySelectorAll('*').forEach((e) => {
    for (const a of [...e.attributes]) {
      if (a.name.startsWith('on') || (['href', 'src'].includes(a.name) && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name);
    }
  });
  return doc.body.firstElementChild?.innerHTML ?? '';
}

function Grid({ value }: { value: unknown }) {
  const g = parseGrid(value);
  if (!g.length) return <p className="muted small">（空のシート）</p>;
  return (
    <div className="table-wrap sheet-grid">
      <table>
        <thead><tr><th className="rowno" />{g[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{g.slice(1).map((r, i) => <tr key={i}><td className="rowno mono">{i + 1}</td>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const kindIcon = (k: unknown) => (k === 'フォルダ' ? '📁' : k === 'シート' ? '📊' : '📄');

export function ProjectDocs({ data, setData, pid, user, edit, toast }: { data: DemoData; setData: (d: DemoData) => void; pid: string; user: string; edit: boolean; toast: (m: string) => void }) {
  const rows = sheet(data, 'PJ_文書').filter((r) => r['プロジェクトID'] === pid);
  const folders = useMemo(() => rows.filter((r) => r['種類'] === 'フォルダ').map((r) => String(r['フォルダ'])).sort(), [rows]);
  const [cur, setCur] = useState(folders[0] ?? '');
  const [view, setView] = useState<Row | null>(null);
  const [newName, setNewName] = useState('');
  const here = rows.filter((r) => r['種類'] !== 'フォルダ' && r['フォルダ'] === cur);
  const subs = folders.filter((f) => f.startsWith(`${cur}/`) && !f.slice(cur.length + 1).includes('/'));
  const count = (f: string) => rows.filter((r) => r['種類'] !== 'フォルダ' && (r['フォルダ'] === f || String(r['フォルダ']).startsWith(`${f}/`))).length;

  return (
    <div className="docs">
      <nav className="doc-tree" aria-label="フォルダ">
        {folders.length === 0 && <p className="muted small pad">フォルダはまだありません。</p>}
        {folders.map((f) => {
          const depth = f.split('/').length - 1;
          return (
            <button key={f} type="button" className={`pick${cur === f ? ' sel' : ''}`} style={{ paddingLeft: 12 + depth * 14 }} onClick={() => setCur(f)}>
              <span className="ellipsis">📁 {f.split('/').pop()}</span><span className="muted small mono">{count(f)}</span>
            </button>
          );
        })}
        {edit && (
          <form className="row nowrap pad" onSubmit={(e) => { e.preventDefault(); const n = newName.trim().replace(/\//g, '・'); if (!n) return; const path = cur ? `${cur}/${n}` : n; setData(addDocFolder(data, pid, path, user)); setCur(path); setNewName(''); toast(`フォルダ「${n}」を作りました`); }}>
            <label htmlFor="new-folder" className="sr-only">新しいフォルダの名前</label>
            <input id="new-folder" className="input sm" placeholder={cur ? `「${cur.split('/').pop()}」の中にフォルダ` : '新しいフォルダ'} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button type="submit" className="btn sm" disabled={!newName.trim()}>作る</button>
          </form>
        )}
      </nav>
      <section className="doc-list" aria-label="ドキュメント">
        <div className="toolbar">
          <b>{cur || 'ドキュメント'}</b><span className="grow" />
          <span className="muted small">保存先：SharePoint（プロジェクトのサイト）</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>名前</th><th>種類</th><th>更新者</th><th>更新日</th></tr></thead>
            <tbody>
              {subs.map((f) => <tr key={f} className="clickable" onClick={() => setCur(f)}><td>📁 {f.split('/').pop()}</td><td>フォルダ</td><td /><td /></tr>)}
              {here.map((r) => (
                <tr key={String(r['文書ID'])} className="clickable" onClick={() => setView(r)}>
                  <td>{kindIcon(r['種類'])} {r['名前']}</td><td>{r['種類']}</td><td>{userName(data, String(r['更新者']))}</td><td className="mono small">{r['更新日']}</td>
                </tr>
              ))}
              {!subs.length && !here.length && <tr><td colSpan={4} className="muted empty">このフォルダはまだ空です。</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {view && (
        <div className="modal-back" role="presentation" onClick={() => setView(null)}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="doc-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h2 id="doc-title">{kindIcon(view['種類'])} {view['名前']}</h2><span className="muted small">{view['フォルダ']}・{userName(data, String(view['更新者']))}・{view['更新日']}</span></div>
            <div className="modal-body">
              {view['種類'] === 'シート' ? <Grid value={view['内容']} /> : <div className="doc-body" dangerouslySetInnerHTML={{ __html: safeHtml(String(view['内容'] ?? '')) }} />}
              <p className="muted small">デモでは見本を表示しています。製品版はSharePointの文書を開きます。</p>
            </div>
            <div className="modal-foot"><button type="button" className="btn" onClick={() => setView(null)}>閉じる</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

const TEST_STEPS = ['依頼済', '装置手配中', '日程確定', '試験中', '結果あり'];
const PROTO_STEPS = ['見積依頼中', '見積回答済', '発注済', '製作中', '一部納品', '納品済'];

export function ProjectTrials({ data, pid }: { data: DemoData; pid: string }) {
  const tests = sheet(data, 'PJ_試験').filter((r) => r['プロジェクトID'] === pid);
  const protos = sheet(data, 'PJ_試作').filter((r) => r['プロジェクトID'] === pid);
  const [res, setRes] = useState<Row | null>(null);
  const qty = protos.reduce((a, r) => a + Number(r['数量'] || 0), 0);
  const got = protos.reduce((a, r) => a + Number(r['納品数'] || 0), 0);
  const yen = (v: unknown) => (v === '' || v == null ? '—' : `${Number(v).toLocaleString('ja-JP')}円`);
  const tiles = [
    { label: '試験の依頼', value: tests.length, unit: '件' },
    { label: '結果あり', value: tests.filter((t) => t['状況'] === '結果あり').length, unit: '件' },
    { label: '装置手配中', value: tests.filter((t) => t['装置手配'] !== '手配済').length, unit: '件' },
    { label: '試作の手配', value: protos.length, unit: '件' },
    { label: '見積依頼中', value: protos.filter((p) => p['状況'] === '見積依頼中').length, unit: '件' },
    { label: '納品数', value: `${got} / ${qty}`, unit: '個' },
  ];
  return (
    <div className="detail-body">
      <div className="tiles six">{tiles.map((t) => <div key={t.label} className="tile"><span className="muted small">{t.label}</span><b className="mono">{t.value}<small>{t.unit}</small></b></div>)}</div>

      <b>試験（試験部への依頼）</b>
      <div className="table-wrap">
        <table>
          <thead><tr><th>試験</th><th>対象</th><th>装置</th><th>日程</th><th>状況</th><th>結果</th></tr></thead>
          <tbody>
            {tests.length === 0 && <tr><td colSpan={6} className="muted empty">試験部への依頼はまだありません。</td></tr>}
            {tests.map((t) => (
              <tr key={String(t['試験ID'])} className={t['結果'] ? 'clickable' : ''} onClick={() => t['結果'] && setRes(t)}>
                <td><b>{t['試験名']}</b><div className="muted small">{t['種類']}・依頼 {t['依頼日']}</div></td>
                <td className="small">{t['対象']}</td>
                <td className="small">{t['装置']}<div><span className={`tag ${t['装置手配'] === '手配済' ? '' : 'warn'}`}>{t['装置手配']}</span></div></td>
                <td className="mono small">{t['開始'] ? `${String(t['開始']).slice(5)} 〜 ${String(t['終了']).slice(5)}` : '未定'}</td>
                <td><Steps steps={TEST_STEPS} cur={String(t['状況'])} /></td>
                <td className="small">{t['判定'] ? <><span className={`status st-${t["判定"] === "合格" ? "承認済" : "承認待ち"}`}>{t["判定"]}</span><div><button type="button" className="link">結果を見る</button></div></> : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <b>試作（試作会社への手配）</b>
      <div className="table-wrap">
        <table>
          <thead><tr><th>品目</th><th>発注先</th><th>数量</th><th>状況</th><th className="right">見積金額</th><th>納期</th><th>納品</th></tr></thead>
          <tbody>
            {protos.length === 0 && <tr><td colSpan={7} className="muted empty">試作の手配はまだありません。</td></tr>}
            {protos.map((p) => (
              <tr key={String(p['試作ID'])}>
                <td><b>{p['品目']}</b><div className="muted small mono">{p['品番']}</div></td>
                <td className="small">{p['発注先']}</td>
                <td className="mono">{p['数量']}</td>
                <td><Steps steps={PROTO_STEPS} cur={String(p['状況'])} /></td>
                <td className="mono right">{yen(p['見積金額'])}</td>
                <td className="mono small">{p['納期'] || '—'}</td>
                <td className="mono">{p['納品数']} / {p['数量']}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {res && (
        <div className="modal-back" role="presentation" onClick={() => setRes(null)}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="res-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h2 id="res-title"><Icon name="check" size={18} /> {res['試験名']}の結果</h2><span className="muted small">{res['対象']}・{res['装置']}・{res['開始']} 〜 {res['終了']}</span></div>
            <div className="modal-body">
              <p><span className={`status st-${res['判定'] === '合格' ? '承認済' : '承認待ち'}`}>{res['判定']}</span> {res['結果']}</p>
              <Grid value={res['結果データ']} />
            </div>
            <div className="modal-foot"><button type="button" className="btn" onClick={() => setRes(null)}>閉じる</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Steps({ steps, cur }: { steps: string[]; cur: string }) {
  const i = steps.indexOf(cur);
  return (
    <span className="steps-mini" title={cur}>
      <span className="dots" aria-hidden="true">{steps.map((s, j) => <i key={s} className={j <= i ? 'on' : ''} />)}</span>
      <span className="small">{cur}</span>
    </span>
  );
}
