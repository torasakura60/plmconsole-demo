// プロジェクト管理：ユーザーのスケジュールボードをそのまま組み込み、バーとCADデータ・noteを紐づける
import { useEffect, useRef, useState } from 'react';
import { Row } from '../data';
import { openNoteLater } from '../nav';
import { addRow, cadOf, noteAccess, removeRows, setSheets, sheet } from '../store';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

const BOARD_SHEETS = ['一覧', '設定', '非稼働日', '項目マスタ', 'ステータスマスタ'];
type Sel = { id: string; label: string; row: string; cat: string; s: string; e: string };

export default function Project({ data, setData, me, toast, go }: PageProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(data);
  latest.current = data;
  const lastJson = useRef('');
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Sel | null>(null);
  const [error, setError] = useState('');

  const boardSheets = (d: typeof data) => Object.fromEntries(BOARD_SHEETS.map((n) => [n, sheet(d, `PJ_${n}`)]));
  const send = (m: object) => frame.current?.contentWindow?.postMessage({ dst: 'schedule-board', ...m }, '*');

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = e.data;
      if (!m || m.src !== 'schedule-board' || e.source !== frame.current?.contentWindow) return;
      if (m.type === 'ready') setReady(true);
      if (m.type === 'error') setError(m.message);
      if (m.type === 'select') setSel(m.id ? m : null);
      if (m.type === 'save') {
        const patch = Object.fromEntries(Object.entries(m.sheets as Record<string, Row[]>).map(([k, v]) => [`PJ_${k}`, v]));
        lastJson.current = JSON.stringify(patch['PJ_一覧']);
        setData(setSheets(latest.current, patch));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [setData]);

  // ボードに予定を渡す。ボードで変えたもの以外（リセットやExcel読み込み）で変わったときも渡し直す
  const json = JSON.stringify(sheet(data, 'PJ_一覧'));
  useEffect(() => {
    if (!ready || json === lastJson.current) return;
    lastJson.current = json;
    send({ type: 'load', sheets: boardSheets(data) });
  }, [ready, json]); // eslint-disable-line react-hooks/exhaustive-deps

  const links = sel ? sheet(data, 'PJ_紐づけ').filter((l) => l['項目ID'] === sel.id) : [];
  const notes = sheet(data, 'ノート').filter((n) => noteAccess(n, me.userId) && Number(n['アーカイブ']) !== 1);
  const allLinks = sheet(data, 'PJ_紐づけ');
  const add = (kind: 'CAD' | 'note', target: string) => {
    if (!sel || !target) return;
    setData(addRow(data, 'PJ_紐づけ', { 項目ID: sel.id, 種類: kind, 対象: target }));
    toast(`「${sel.label}」に${kind === 'CAD' ? target : notes.find((n) => n['ページID'] === target)?.['タイトル']}を紐づけました`);
  };

  return (
    <div className="page">
      <div className="page-title"><h1>プロジェクト管理</h1><span className="muted">スケジュールボードで日程を組み、バー（項目）にCADデータやnoteを紐づけます</span></div>
      {error && <p className="error" role="alert">スケジュールの読み込みでエラー：{error}</p>}
      <div className="split project">
        <section className="panel board-panel" aria-label="スケジュールボード">
          <iframe ref={frame} title="スケジュールボード" src={`${import.meta.env.BASE_URL}schedule-board.html`} className="board-frame" />
        </section>
        <aside className="panel link-panel" aria-label="紐づけ">
          <div className="panel-head"><b>紐づけ</b></div>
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
              <select className="input sm" aria-label="CADデータを紐づける" value="" onChange={(e) => add('CAD', e.target.value)}>
                <option value="">＋ CADデータを紐づける</option>
                {sheet(data, 'CADデータ').filter((c) => !links.some((l) => l['対象'] === c['ファイル名'])).slice(0, 200).map((c) => <option key={String(c['ファイル名'])} value={String(c['ファイル名'])}>{c['ファイル名']}（{c['品名']}）</option>)}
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
      </div>
    </div>
  );
}
