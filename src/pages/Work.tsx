import { DragEvent, useMemo, useState } from 'react';
import { DemoData } from '../data';
import { Icon } from '../Icon';
import { cadOf, cancelCheckout, checkin, checkoutOf, refreshLatest, deleteLocally, descendants, editLocally, FS_PROJECT, info, isCommon, projectPerm, registerAssembly, visibleProjects, sheet, sync, TOP_FILE } from '../store';
import { PageProps } from './types';

export function CadBadge({ cad }: { cad: unknown }) {
  const c = String(cad);
  const label = c.startsWith('CATIA') ? 'C5' : c === 'NX' ? 'NX' : c === 'SOLIDWORKS' ? 'SW' : c.slice(0, 3);
  return <span className={`cad cad-${label}`} title={c}>{label}</span>;
}

export function StatusPill({ s }: { s: unknown }) {
  return <span className={`status st-${String(s)}`}>{String(s)}</span>;
}

export default function Work({ data, setData, me, hl, toast }: PageProps) {
  const [selLocal, setSelLocal] = useState<string>(TOP_FILE);
  const [selCo, setSelCo] = useState<string>('');
  const [filter, setFilter] = useState('');
  const [dropOver, setDropOver] = useState(false);
  const [dialog, setDialog] = useState<string | null>(null);

  const local = sheet(data, 'ローカルPC').filter((r) => !r['所有者'] || r['所有者'] === me.userId);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? local.filter((r) => `${r['ファイル名']} ${r['品名']}`.toLowerCase().includes(f)) : local;
  }, [local, filter]);
  const cos = sheet(data, '取出');
  const lastSync = info(data, '最終同期日時');
  const sel = local.find((r) => r['ファイル名'] === selLocal);
  const selCheckout = checkoutOf(data, selCo);

  const startRegister = (file: string) => {
    if (cadOf(data, file)) { toast(`${file} はすでにPDMに登録されています`); return; }
    setDialog(file);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setDropOver(false);
    const f = e.dataTransfer.getData('text/plain');
    if (f) startRegister(f);
  };

  return (
    <div className="page">
      <div className="page-title">
        <h1>作業フォルダ</h1>
        <span className="muted">左がPC上のファイル（デモ用の仮想フォルダ）、右がPDMから見た取出状況です</span>
      </div>
      <div className="split">
        <section className="localpc" aria-label="ローカルPC">
          <div className="localpc-bar">
            <Icon name="cube" size={16} /><b>ローカルPC</b><span className="mono muted small">C:\Work\{me.userId}</span>
            <span className="grow" /><span className="tag">デモ用の仮想フォルダ</span>
          </div>
          <div className="toolbar">
            <button type="button" className={`btn sm ${hl('register')}`} onClick={() => startRegister(selLocal)} disabled={!sel}>PDMへ登録</button>
            <button type="button" className={`btn sm ${hl('edit')}`} disabled={!sel || !checkoutOf(data, selLocal)} onClick={() => { setData(editLocally(data, selLocal)); toast(`${selLocal} をCADで編集して保存しました（デモ）`); }}>CADで編集</button>
            <button type="button" className="btn sm" disabled={!sel || Number(sel['存在']) === 0} onClick={() => { setData(deleteLocally(data, selLocal)); toast(`${selLocal} をPCから削除しました`); }}>ファイルを削除</button>
            <span className="grow" />
            <label htmlFor="lf" className="sr-only">ファイルを絞り込む</label>
            <input id="lf" className="input sm" placeholder="絞り込み" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
          <div className="list" role="listbox" aria-label="ローカルPCのファイル">
            {shown.map((r) => {
              const f = String(r['ファイル名']);
              const gone = Number(r['存在']) === 0;
              const co = checkoutOf(data, f);
              return (
                <div key={f} role="option" aria-selected={f === selLocal} tabIndex={0} draggable={!gone}
                  className={`list-row${f === selLocal ? ' sel' : ''}${gone ? ' gone' : ''}${f === TOP_FILE && !cadOf(data, TOP_FILE) ? ' ' + hl('register') : ''}`}
                  onClick={() => setSelLocal(f)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelLocal(f); }}
                  onDragStart={(e) => { e.dataTransfer.setData('text/plain', f); setSelLocal(f); }}>
                  <span className="name"><CadBadge cad={r['CAD']} /><span className="ellipsis">{f}</span>
                    {Number(r['編集済']) === 1 && <span className="tag warn">CADで編集済</span>}
                    {co?.['取出方法'] === 'チェックアウト' && <span className="tag accent">チェックアウト中</span>}
                  </span>
                  <span className="mono muted">{gone ? '削除済み' : String(r['更新日時']).slice(5)}</span>
                  <span className="mono muted right">{r['サイズKB']} KB</span>
                </div>
              );
            })}
          </div>
          <div className="list-foot muted small"><span>{local.filter((r) => Number(r['存在']) !== 0).length} 項目</span><span>ドラッグで右側へ登録できます</span></div>
        </section>

        <section className="panel grow-2" aria-label="取出状況確認">
          <div className="panel-head"><b>取出状況確認</b><span className="muted small">PDMに記録された取出と、PC上のファイルの状態</span></div>
          <div className={`dropzone${dropOver ? ' over' : ''} ${hl('register')}`} onDragOver={(e) => { e.preventDefault(); setDropOver(true); }} onDragLeave={() => setDropOver(false)} onDrop={onDrop}>
            <Icon name="download" />ローカルPCのファイルをここにドロップしてPDMへ登録（アセンブリは構成ごと）
          </div>
          <div className="toolbar">
            <button type="button" className={`btn sm primary ${hl('checkin')}`} disabled={selCheckout?.['取出方法'] !== 'チェックアウト'} onClick={() => { setData(checkin(data, selCo, me.userId)); toast(`${selCo} をチェックインしました。版が上がりました`); }}>チェックイン</button>
            <button type="button" className="btn sm" disabled={!selCheckout} onClick={() => {
              setData(refreshLatest(data, selCo)); toast(`${selCo} の最新版をPCに取り出しました`);
            }}>最新版参照取出</button>
            <button type="button" className="btn sm" disabled={selCheckout?.['取出方法'] !== 'チェックアウト'} onClick={() => { setData(cancelCheckout(data, selCo, me.userId)); toast('チェックアウトを取り消しました'); }}>取出キャンセル</button>
            <span className="grow" />
            <span className="muted small">最終同期 <span className="mono ink">{lastSync || '未実行'}</span></span>
            <button type="button" className={`btn sm outline ${hl('sync')}`} onClick={() => { setData(sync(data)); toast('同期しました。PC上のファイルとPDMを照合しました'); }}>同期</button>
          </div>
          <div className="table-wrap tall">
            <table>
              <thead><tr><th>ファイル名</th><th>版</th><th>状態</th><th>取出方法</th><th>ファイル有無</th><th>同期</th></tr></thead>
              <tbody>
                {cos.length === 0 && <tr><td colSpan={6} className="muted empty">まだ取り出したファイルはありません。左のファイルをPDMへ登録するか、データ検索から取り出します。</td></tr>}
                {cos.map((r) => {
                  const f = String(r['ファイル名']);
                  const l = sheet(data, 'ローカルPC').find((x) => x['ファイル名'] === f);
                  const exists = l && Number(l['存在']) !== 0;
                  const syncState = String(r['同期']);
                  return (
                    <tr key={f} className={`clickable${f === selCo ? ' sel' : ''}${f === selCo || r['取出方法'] !== 'チェックアウト' ? '' : ' ' + hl('checkin')}`} onClick={() => setSelCo(f)}>
                      <td><span className="ellipsis">{f}</span></td>
                      <td className="mono">{r['版']}</td>
                      <td><StatusPill s={cadOf(data, f)?.['状態']} /></td>
                      <td>{r['取出方法']}</td>
                      <td className={exists ? 'ok-mark' : 'bad-mark'}>{exists ? '○' : '×'}</td>
                      <td className={`sync sync-${syncState}`}>{syncState}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {dialog && <RegisterDialog data={data} top={dialog} user={me.userId} onCancel={() => setDialog(null)} onOk={(keepRef, pid) => {
        const all = descendants(data, dialog);
        const n = all.filter((f) => !cadOf(data, f)).length;
        const common = all.filter((f) => isCommon(cadOf(data, f))).length;
        setData(registerAssembly(data, dialog, me.userId, keepRef, pid)); setDialog(null);
        toast(`${n} ファイルを構成ごとプロジェクトに登録しました${common ? `（共通部品 ${common}点は参照）` : ''}`);
      }} hl={hl} />}
    </div>
  );
}

function RegisterDialog({ data, top, user, onCancel, onOk, hl }: { data: DemoData; top: string; user: string; onCancel: () => void; onOk: (keepRef: boolean, projectId: string) => void; hl: (t: string) => string }) {
  const [keepRef, setKeepRef] = useState(true);
  const targets = visibleProjects(data, user).filter((p) => { const r = projectPerm(p, user); return r === '管理者' || r === '編集'; });
  const [pid, setPid] = useState(targets.some((p) => p['プロジェクトID'] === FS_PROJECT) ? FS_PROJECT : String(targets[0]?.['プロジェクトID'] ?? ''));
  const all = descendants(data, top);
  const files = all.filter((f) => !cadOf(data, f));
  const common = all.filter((f) => isCommon(cadOf(data, f))).length;
  const local = sheet(data, 'ローカルPC');
  const byCad: Record<string, number> = {};
  for (const f of files) { const c = String(local.find((r) => r['ファイル名'] === f)?.['CAD'] ?? '-'); byCad[c] = (byCad[c] ?? 0) + 1; }
  const lv1 = sheet(data, '構成').filter((r) => r['親ファイル'] === top);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="reg-title">
      <div className="modal">
        <div className="modal-head"><h2 id="reg-title">データ登録（新規チェックイン）</h2></div>
        <div className="modal-body">
          <p className="muted">{top} と下位の構成をまとめて、プロジェクトに登録します。</p>
          <div className="kv">
            <span>登録するファイル</span><b className="mono">{files.length} 件</b>
            <span>CADの内訳</span><span>{Object.entries(byCad).map(([c, n]) => `${c} ${n}`).join('・')}</span>
            <span>共通部品</span><span>{common} 点（登録し直さず参照します）</span>
            <label htmlFor="reg-pj">登録先プロジェクト</label>
            <select id="reg-pj" className="input sm" value={pid} onChange={(e) => setPid(e.target.value)}>
              {targets.map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}（{p['機種']}）</option>)}
            </select>
          </div>
          {lv1.length > 0 && (
            <div className="mini-tree">
              <b className="small muted">構成（第1階層）</b>
              <span className="mono small">{top}</span>
              {lv1.map((r) => <span key={String(r['子ファイル'])} className="mono small indent">└ {r['子ファイル']}{Number(r['員数']) > 1 ? ` ×${r['員数']}` : ''}</span>)}
            </div>
          )}
          <label className="check"><input type="checkbox" checked={keepRef} onChange={(e) => setKeepRef(e.target.checked)} />登録したファイルを参照状態でPCに残す</label>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('register')}`} disabled={!pid} onClick={() => onOk(keepRef, pid)}>チェックイン</button>
        </div>
      </div>
    </div>
  );
}
