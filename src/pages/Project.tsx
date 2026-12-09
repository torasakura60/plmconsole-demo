// プロジェクト管理：ユーザーのスケジュールボードをそのまま組み込み、バーとCADデータ・noteを紐づける
import { useEffect, useRef, useState } from 'react';
import { Row } from '../data';
import { clearPendingProject, openNoteLater, peekPendingProject } from '../nav';
import { addRow, cadOf, FS_PROJECT, noteAccess, projectOf, removeRows, scheduleRows, setScheduleRows, sheet, visibleProjects } from '../store';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

const BOARD_SHEETS = ['一覧', '設定', '非稼働日', '項目マスタ', 'ステータスマスタ'];
type Sel = { id: string; label: string; row: string; cat: string; s: string; e: string };

export default function Project({ data, setData, me, toast, go, hl }: PageProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(data);
  latest.current = data;
  const lastJson = useRef('');
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Sel | null>(null);
  const [error, setError] = useState('');
  const projects = visibleProjects(data, me.userId);
  const [pid, setPid] = useState(() => {
    const p = peekPendingProject(); clearPendingProject();
    // 既定は見本のフロントサスペンション開発。見られないユーザーは、いちばん新しいプロジェクト
    return p || String((projects.find((x) => x['プロジェクトID'] === FS_PROJECT) ?? projects[projects.length - 1])?.['プロジェクトID'] ?? '');
  });
  const pidRef = useRef(pid);
  pidRef.current = pid;
  const pj = projectOf(data, pid);

  // ボードにはそのプロジェクトの行だけを渡す。プロジェクト名もボードの見出しに出す
  const strip = (rows: Row[]) => rows.map(({ プロジェクトID: _omit, ...r }) => r); // eslint-disable-line @typescript-eslint/no-unused-vars
  const boardSheets = (d: typeof data) => {
    const p = projectOf(d, pidRef.current);
    let rows = strip(scheduleRows(d, pidRef.current));
    if (!rows.length && p) rows = [{ スケジュールID: 'R1', 親スケジュールID: '', 種別: '見出し', 担当: '', 対象名: String(p['プロジェクト名']), Status: '' }];
    const set = sheet(d, 'PJ_設定').map((r) => (r['項目'] === 'プロジェクト名' && p ? { ...r, 値: String(p['プロジェクト名']) } : r.項目 === 'プロジェクト開始日' && p ? { ...r, 値: String(p['開始']) } : r));
    return { 一覧: rows, 設定: set, ...Object.fromEntries(BOARD_SHEETS.slice(2).map((n) => [n, sheet(d, `PJ_${n}`)])) };
  };
  const send = (m: object) => frame.current?.contentWindow?.postMessage({ dst: 'schedule-board', ...m }, '*');

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = e.data;
      if (!m || m.src !== 'schedule-board' || e.source !== frame.current?.contentWindow) return;
      if (m.type === 'ready') setReady(true);
      if (m.type === 'error') setError(m.message);
      if (m.type === 'select') setSel(m.id ? m : null);
      if (m.type === 'save') {
        const sh = m.sheets as Record<string, Row[]>;
        // 設定はプロジェクト名を差し込んで渡しているので戻さない（共通のまま）
        const others = Object.fromEntries(BOARD_SHEETS.slice(2).filter((n) => sh[n]).map((n) => [`PJ_${n}`, sh[n]]));
        const next = setScheduleRows(latest.current, pidRef.current, strip(sh['一覧'] ?? []), others);
        lastJson.current = pidRef.current + JSON.stringify(scheduleRows(next, pidRef.current));
        setData(next);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [setData]);

  // ボードに予定を渡す。ボードで変えたもの以外（リセットやExcel読み込み）で変わったときも渡し直す
  const json = pid + JSON.stringify(scheduleRows(data, pid));
  useEffect(() => {
    if (!ready || json === lastJson.current) return;
    lastJson.current = json;
    send({ type: 'load', sheets: boardSheets(data) });
  }, [ready, json]); // eslint-disable-line react-hooks/exhaustive-deps

  // 右の「紐づけ」は細くたたんで、ボードを広く使えるようにする
  const [folded, setFolded] = useState(false);
  const links = sel ? sheet(data, 'PJ_紐づけ').filter((l) => l['項目ID'] === sel.id) : [];
  const notes = sheet(data, 'ノート').filter((n) => noteAccess(n, me.userId) && Number(n['アーカイブ']) !== 1);
  const mineIds = new Set(scheduleRows(data, pid).map((r) => String(r['項目ID'] ?? '')));
  const allLinks = sheet(data, 'PJ_紐づけ').filter((l) => mineIds.has(String(l['項目ID'])));
  const add = (kind: 'CAD' | 'note', target: string) => {
    if (!sel || !target) return;
    setData(addRow(data, 'PJ_紐づけ', { 項目ID: sel.id, 種類: kind, 対象: target }));
    toast(`「${sel.label}」に${kind === 'CAD' ? target : notes.find((n) => n['ページID'] === target)?.['タイトル']}を紐づけました`);
  };

  return (
    <div className="page">
      <div className="page-title">
        <h1>スケジュール</h1><span className="muted">プロジェクトの中の日程を組み、バー（項目）にCADデータやnoteを紐づけます</span>
        <span className="grow" />
        <span className="row nowrap">
          <label htmlFor="sch-pj" className="small">プロジェクト</label>
          <select id="sch-pj" className="input sm" value={pid} onChange={(e) => { setSel(null); setPid(e.target.value); }}>
            {projects.map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}（{p['機種']}）</option>)}
          </select>
        </span>
      </div>
      {!pj && <p className="muted">参加しているプロジェクトがありません。</p>}
      {error && <p className="error" role="alert">スケジュールの読み込みでエラー：{error}</p>}
      <div className="split project">
        <section className="panel board-panel" aria-label="スケジュールボード">
          <iframe ref={frame} title="スケジュールボード" src={`${import.meta.env.BASE_URL}schedule-board.html`} className="board-frame" />
        </section>
        {folded ? (
          <aside className="panel link-panel folded" aria-label="紐づけ（たたんだ状態）">
            <button type="button" className="icon-btn guide-fold" aria-expanded={false} aria-label="紐づけを開く" title="紐づけを開く" onClick={() => setFolded(false)}>«</button>
            <button type="button" className="guide-vert" onClick={() => setFolded(false)}>紐づけ</button>
            {sel && <span className="num" title={`「${sel.label}」の紐づけ ${links.length}件`}>{links.length}</span>}
          </aside>
        ) : (
        <aside className="panel link-panel" aria-label="紐づけ">
          <div className="panel-head row"><b>紐づけ</b><span className="grow" /><button type="button" className="icon-btn guide-fold" aria-expanded={true} aria-label="紐づけをたたむ" title="紐づけをたたむ" onClick={() => setFolded(true)}>»</button></div>
          {!sel ? (
            <div className="detail-body">
              <p className="muted small">ボードのバーをクリックすると、そのバーに紐づいたCADデータとnoteが出ます。</p>
              <b className="small">紐づけのあるバー</b>
              {[...new Set(allLinks.map((l) => String(l['項目ID'])))].map((id) => {
                const r = sheet(data, 'PJ_一覧').find((x) => x['項目ID'] === id);
                return <button key={id} type="button" className="pick" onClick={() => send({ type: 'select', id })}><span>{r?.['ラベル'] || id}</span><span className="muted small">{allLinks.filter((l) => l['項目ID'] === id).length}件</span></button>;
              })}
            </div>
          ) : (
            <div className="detail-body">
              <div>
                <b>{sel.label || '（ラベルなし）'}</b>
                <div className="muted small">{sel.row}・{sel.cat}・<span className="mono">{sel.s ? `${sel.s} 〜 ${sel.e}` : '日付未定'}</span>・<span className="mono">{sel.id}</span></div>
              </div>
              <b className="small">CADデータ</b>
              {links.filter((l) => l['種類'] === 'CAD').map((l) => {
                const c = cadOf(data, String(l['対象']));
                return (
                  <div key={String(l['対象'])} className="link-row">
                    <span className="name"><CadBadge cad={c?.['CAD'] ?? String(l['対象']).split('.').pop()} /><span className="ellipsis">{l['対象']}</span></span>
                    {c ? <StatusPill s={c['状態']} /> : <span className="muted small">未登録</span>}
                    <button type="button" className="x" aria-label="紐づけを外す" onClick={() => setData(removeRows(data, 'PJ_紐づけ', (r) => r === l || (r['項目ID'] === l['項目ID'] && r['対象'] === l['対象'])))}>×</button>
                  </div>
                );
              })}
              <select className={`input sm ${hl('link-cad')}`} aria-label="CADデータを紐づける" value="" onChange={(e) => add('CAD', e.target.value)}>
                <option value="">＋ CADデータを紐づける</option>
                {/* このプロジェクトのCADデータ（TOPアセンブリが先頭）。なければ全体から */}
                {(() => { const own = sheet(data, 'CADデータ').filter((c) => c['プロジェクト'] === pid); const top = String(pj?.['TOPアセンブリ'] ?? ''); return own.length ? [...own.filter((c) => c['ファイル名'] === top), ...own.filter((c) => c['ファイル名'] !== top)] : sheet(data, 'CADデータ'); })().filter((c) => !links.some((l) => l['対象'] === c['ファイル名'])).slice(0, 200).map((c) => <option key={String(c['ファイル名'])} value={String(c['ファイル名'])}>{c['ファイル名']}（{c['品名']}）</option>)}
              </select>
              <b className="small">note</b>
              {links.filter((l) => l['種類'] === 'note').map((l) => {
                const n = sheet(data, 'ノート').find((x) => x['ページID'] === l['対象']);
                const can = n && noteAccess(n, me.userId);
                return (
                  <div key={String(l['対象'])} className="link-row">
                    {can ? <button type="button" className="link" onClick={() => { openNoteLater(String(n!['ページID'])); go('note'); }}>{n!['タイトル']}</button>
                      : <span className="muted small">{n ? '共有されていないnote' : '削除されたnote'}</span>}
                    <span className="grow" />
                    <button type="button" className="x" aria-label="紐づけを外す" onClick={() => setData(removeRows(data, 'PJ_紐づけ', (r) => r['項目ID'] === l['項目ID'] && r['対象'] === l['対象']))}>×</button>
                  </div>
                );
              })}
              <select className="input sm" aria-label="noteを紐づける" value="" onChange={(e) => add('note', e.target.value)}>
                <option value="">＋ noteを紐づける</option>
                {notes.filter((n) => !links.some((l) => l['対象'] === n['ページID'])).map((n) => <option key={String(n['ページID'])} value={String(n['ページID'])}>{n['タイトル']}</option>)}
              </select>
              <p className="muted small">CADデータが承認されても、バーは自動では完了になりません（デモの決まり）。</p>
            </div>
          )}
        </aside>
        )}
      </div>
    </div>
  );
}
