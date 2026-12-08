// 管理者の画面：ユーザ管理・WFマネージャー・旧版保存ルール・フォルダ権限・CADマスタ
import { Fragment, useState } from 'react';
import { Row } from '../data';
import { addRow, allRouteNames, allRouteRows, folderPerms, info, isApprover, prune, pruneTargets, removeRows, setSetting, sheet, updateRow, userName } from '../store';
import { PageProps } from './types';
import { CadBadge } from './Work';

const on = (v: unknown) => Number(v) === 1;

function Switch({ checked, onChange, label, className = '' }: { checked: boolean; onChange: (v: boolean) => void; label: string; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch${checked ? ' on' : ''} ${className}`} onClick={() => onChange(!checked)}>
      <span className="knob" />
    </button>
  );
}

const PERM_SETS = ['一般設計者', '設計承認者', '設計検図者', '製造担当者', 'システム管理者'];

export function Users({ data, setData, hl, toast }: PageProps) {
  const users = sheet(data, 'ユーザ');
  const inRoute = (id: string) => sheet(data, '承認ルート').some((r) => r['承認者'] === id);
  const set = (id: string, patch: Row, msg: string) => { setData(updateRow(data, 'ユーザ', (r) => r['ユーザID'] === id, patch)); toast(msg); };
  return (
    <div className="page">
      <div className="page-title"><h1>ユーザ管理</h1><span className="muted">承認者フラグのある人だけが、WFマネージャーの段や、依頼時の追加承認者に選べます</span></div>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead><tr><th>ユーザID</th><th>氏名</th><th>部門</th><th>権限セット</th><th>承認者フラグ</th><th>有効</th></tr></thead>
            <tbody>
              {users.map((u) => {
                const id = String(u['ユーザID']);
                return (
                  <tr key={id} className={on(u['有効']) ? '' : 'off'}>
                    <td className="mono">{id}</td><td>{u['氏名']}</td><td>{u['部門']}</td>
                    <td>
                      <select className="input sm" aria-label={`${u['氏名']}の権限セット`} value={String(u['権限セット'])} onChange={(e) => set(id, { 権限セット: e.target.value }, `${u['氏名']} の権限セットを「${e.target.value}」にしました`)}>
                        {PERM_SETS.map((p) => <option key={p}>{p}</option>)}
                      </select>
                    </td>
                    <td>
                      <Switch label={`${u['氏名']}の承認者フラグ`} checked={on(u['承認者フラグ'])} className={id === 'shiro' ? hl('flag-shiro') : ''}
                        onChange={(v) => {
                          if (!v && inRoute(id)) { toast(`${u['氏名']} は承認ルートに入っています。先にWFマネージャーで外してください`); return; }
                          set(id, { 承認者フラグ: v ? 1 : 0 }, `${u['氏名']} の承認者フラグを${v ? '付けました' : '外しました'}`);
                        }} />
                    </td>
                    <td>
                      <Switch label={`${u['氏名']}を有効にする`} checked={on(u['有効'])}
                        onChange={(v) => {
                          if (id === 'ichiro') { toast('自分自身は無効にできません'); return; }
                          set(id, { 有効: v ? 1 : 0 }, `${u['氏名']} を${v ? '有効' : '無効'}にしました`);
                        }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function Wf({ data, setData, hl, toast }: PageProps) {
  const routes = allRouteNames(data);
  const [sel, setSel] = useState('量産移行');
  const [newName, setNewName] = useState('');
  const [newFirst, setNewFirst] = useState('');
  const route = routes.includes(sel) ? sel : routes[0];
  const rows = allRouteRows(data, route);
  const users = sheet(data, 'ユーザ');
  const flagged = users.filter((u) => isApprover(data, String(u['ユーザID'])));
  const others = users.filter((u) => !isApprover(data, String(u['ユーザID'])));
  const pending = sheet(data, '承認依頼').filter((r) => r['ルート'] === route && r['状態'] === '承認待ち').length;
  const isRow = (step: unknown) => (r: Row) => r['ルート'] === route && Number(r['段']) === Number(step);
  const guideAdd = route === '量産移行' ? hl('wf-add') : '';
  const lastStep = rows.length ? Number(rows[rows.length - 1]['段']) : 0;

  const approverSelect = (value: string, onChange: (v: string) => void, label: string, extra = '') => (
    <select className={`input sm ${extra}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {!value && <option value="">承認者を選ぶ</option>}
      {flagged.map((u) => <option key={String(u['ユーザID'])} value={String(u['ユーザID'])}>{u['氏名']}・{u['部門']}</option>)}
      {others.map((u) => <option key={String(u['ユーザID'])} value={String(u['ユーザID'])} disabled>{u['氏名']}・{u['部門']}（フラグなし）</option>)}
    </select>
  );

  return (
    <div className="page">
      <div className="page-title"><h1>WFマネージャー</h1><span className="muted">承認ルートと、各段の承認者を設定します。依頼者がルートを選ぶと、ここで決めた承認者が自動で入ります</span></div>
      <div className="split">
        <section className="panel route-list" aria-label="承認ルート">
          <div className="panel-head"><b>承認ルート</b></div>
          <ul className="plain-list">
            {routes.map((r) => (
              <li key={r}><button type="button" className={`pick${r === route ? ' sel' : ''} ${r === '量産移行' && route !== '量産移行' ? hl('wf-add') : ''}`} onClick={() => setSel(r)}>
                <span>{r}</span><span className="muted small">{allRouteRows(data, r).length}段</span>
              </button></li>
            ))}
          </ul>
          <div className="new-route">
            <input className="input sm" placeholder="新しいルート名" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="新しいルート名" />
            {approverSelect(newFirst, setNewFirst, '第1段の承認者')}
            <button type="button" className="btn sm" disabled={!newName.trim() || !newFirst || routes.includes(newName.trim())} onClick={() => {
              setData(addRow(data, '承認ルート', { ルート: newName.trim(), 段: 1, 承認者: newFirst, 有効: 1 }));
              toast(`ルート「${newName.trim()}」を作りました`); setSel(newName.trim()); setNewName(''); setNewFirst('');
            }}>ルートを追加</button>
          </div>
        </section>

        <section className="panel grow-2" aria-label="段と承認者">
          <div className="panel-head"><b>{route}</b><span className="muted small">{pending ? `このルートで承認待ちの依頼が${pending}件あります` : '進行中の依頼はありません'}</span></div>
          <div className="wf-steps">
            <div className="wf-node start"><small>依頼</small><b>依頼者</b></div>
            {rows.map((r) => (
              <Fragment key={String(r['段'])}>
                <span className="arrow" aria-hidden="true">↓</span>
                <div className={`wf-node${on(r['有効']) ? '' : ' off'}`}>
                  <small>第{r['段']}段</small>
                  {approverSelect(String(r['承認者'] ?? ''), (v) => { setData(updateRow(data, '承認ルート', isRow(r['段']), { 承認者: v })); toast(`第${r['段']}段の承認者を ${userName(data, v)} にしました`); }, `第${r['段']}段の承認者`, !r['承認者'] && route === '量産移行' ? hl('wf-add') : '')}
                  <label className="inline"><Switch label={`第${r['段']}段を有効にする`} checked={on(r['有効'])} onChange={(v) => setData(updateRow(data, '承認ルート', isRow(r['段']), { 有効: v ? 1 : 0 }))} />有効</label>
                  {Number(r['段']) === lastStep && rows.length > 1 && (
                    <button type="button" className="btn sm ghost" onClick={() => { setData(removeRows(data, '承認ルート', isRow(r['段']))); toast(`第${r['段']}段を削除しました`); }}>この段を削除</button>
                  )}
                </div>
              </Fragment>
            ))}
            <span className="arrow" aria-hidden="true">↓</span>
            <button type="button" className={`btn sm dashed ${rows.every((r) => r['承認者']) ? guideAdd : ''}`} onClick={() => {
              setData(addRow(data, '承認ルート', { ルート: route, 段: lastStep + 1, 承認者: '', 有効: 1 }));
              toast(`第${lastStep + 1}段を追加しました。承認者を選んでください`);
            }}>＋ 段を追加</button>
            <div className="wf-node end"><small>完了</small><b>承認済</b></div>
          </div>
        </section>
      </div>
    </div>
  );
}

export function Retention({ data, setData, me, hl, toast }: PageProps) {
  const saved = Number(info(data, '保存世代数') || 3);
  const [keep, setKeep] = useState(saved);
  const auto = info(data, '自動整理') === '1';
  const last = info(data, '最終整理日時');
  const { remove, protect } = pruneTargets(data, keep);
  const key = (r: Row) => `${r['ファイル名']}#${r['版']}`;
  const removeSet = new Set(remove.map(key));
  const protectSet = new Set(protect.map(key));
  const files = [...new Set(sheet(data, '版履歴').map((r) => String(r['ファイル名'])))];
  const cad = (f: string) => sheet(data, 'CADデータ').find((c) => c['ファイル名'] === f);
  const kb = remove.reduce((a, r) => a + Number(r['サイズKB'] ?? 0), 0);
  // 版の多いファイルを上に（整理の効果が見えるように）
  const shown = files.map((f) => ({ f, vs: sheet(data, '版履歴').filter((r) => r['ファイル名'] === f).sort((a, b) => Number(b['版']) - Number(a['版'])) }))
    .sort((a, b) => b.vs.length - a.vs.length).slice(0, 12);

  return (
    <div className="page">
      <div className="page-title"><h1>旧版保存ルール</h1><span className="muted">旧版は世代数で整理します。承認済の版は証跡として残り、世代数に数えません</span></div>
      <section className="panel form-panel">
        <div className="row wrap">
          <div className="field">
            <label htmlFor="keep">残す世代数（最新から）</label>
            <select id="keep" className="input" value={keep} onChange={(e) => setKeep(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}世代</option>)}
            </select>
          </div>
          <div className="field">
            <span className="field-label">自動で整理</span>
            <label className="inline"><Switch label="チェックインのたびに自動で整理する" checked={auto} onChange={(v) => { setData(setSetting(data, '自動整理', v ? '1' : '0')); toast(v ? 'チェックインのたびに自動で整理します' : '自動整理を止めました。手動で整理できます'); }} />{auto ? 'チェックインのたびに整理' : 'オフ（手動で整理）'}</label>
          </div>
          <span className="grow" />
          <div className="prune-sum">
            <span>削除する旧版 <b className="mono">{remove.length}</b> 版（<span className="mono">{kb.toLocaleString()}</span> KB）</span>
            <span className="muted small">承認済で保護 <b className="mono">{protect.length}</b> 版{last ? `・前回の整理 ${last}` : ''}</span>
          </div>
          <button type="button" className={`btn primary ${hl('prune')}`} disabled={remove.length === 0} onClick={() => { setData(prune(data, keep, me.userId)); toast(`${keep}世代を残して、旧版${remove.length}版を削除しました（承認済の${protect.length}版は保護）`); }}>
            いま整理する
          </button>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><b>版の一覧</b>
          <span className="legend"><span className="ver keep">残す</span><span className="ver protect">承認済（保護）</span><span className="ver del">削除</span></span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ファイル名</th><th>版（新しい順）</th></tr></thead>
            <tbody>
              {shown.map(({ f, vs }) => (
                <tr key={f}>
                  <td><span className="name"><CadBadge cad={cad(f)?.['CAD']} /><span className="ellipsis">{f}</span></span></td>
                  <td><span className="vers">{vs.map((v) => {
                    const k = key(v);
                    const cls = removeSet.has(k) ? 'del' : protectSet.has(k) || v['区分'] === '承認済' ? 'protect' : 'keep';
                    return <span key={k} className={`ver ${cls}`} title={cls === 'del' ? '削除されます' : cls === 'protect' ? '承認済のため残ります' : '残ります'}>版{v['版']}{v['区分'] === '承認済' ? ' 🔒' : ''}</span>;
                  })}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {files.length > shown.length && <p className="muted small pad">ほか {files.length - shown.length} ファイルは版が少ないため省略しています。</p>}
      </section>
    </div>
  );
}

export const TARGET_FOLDER = '全社/製品開発/搬送ユニット';
const PERMS = ['参照', '編集', '管理'];

export function FolderAuth({ data, setData, hl, toast }: PageProps) {
  const folders = sheet(data, 'フォルダ').map((r) => String(r['パス']));
  const [sel, setSel] = useState(folders[1] ?? folders[0]);
  const [who, setWho] = useState('製造部');
  const [perm, setPerm] = useState('参照');
  const depts = ['全社員', ...new Set(sheet(data, 'ユーザ').map((u) => String(u['部門'])))];
  const { own, inherited } = folderPerms(data, sel);
  const isSel = sel === TARGET_FOLDER;
  const match = (t: unknown) => (r: Row) => r['フォルダ'] === sel && r['対象'] === t;

  return (
    <div className="page">
      <div className="page-title"><h1>フォルダ権限</h1><span className="muted">上のフォルダの設定は下のフォルダに引き継がれます。フォルダごとに追加・上書きできます</span></div>
      <div className="split">
        <section className="panel route-list" aria-label="フォルダ">
          <div className="panel-head"><b>フォルダ</b></div>
          <ul className="plain-list">
            {folders.map((f) => {
              const depth = f.split('/').length - 1;
              return (
                <li key={f}><button type="button" className={`pick${f === sel ? ' sel' : ''} ${f === TARGET_FOLDER && !isSel ? hl('perm') : ''}`} style={{ paddingLeft: 12 + depth * 16 }} onClick={() => setSel(f)}>
                  <span>{f.split('/').pop()}</span><span className="muted small">{sheet(data, '権限').filter((r) => r['フォルダ'] === f).length || ''}</span>
                </button></li>
              );
            })}
          </ul>
        </section>
        <section className="panel grow-2" aria-label="権限">
          <div className="panel-head"><b className="break">{sel}</b></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>対象</th><th>権限</th><th>設定元</th><th /></tr></thead>
              <tbody>
                {own.map((r) => (
                  <tr key={String(r['対象'])}>
                    <td>{r['対象']}</td>
                    <td><select className="input sm" aria-label={`${r['対象']}の権限`} value={String(r['権限'])} onChange={(e) => { setData(updateRow(data, '権限', match(r['対象']), { 権限: e.target.value })); toast(`${r['対象']} を「${e.target.value}」にしました`); }}>{PERMS.map((p) => <option key={p}>{p}</option>)}</select></td>
                    <td className="muted small">このフォルダ</td>
                    <td><button type="button" className="btn sm ghost" onClick={() => { setData(removeRows(data, '権限', match(r['対象']))); toast(`${r['対象']} の設定を外しました`); }}>外す</button></td>
                  </tr>
                ))}
                {inherited.map((r) => (
                  <tr key={`${r['フォルダ']}-${r['対象']}`} className="off">
                    <td>{r['対象']}</td><td>{r['権限']}</td><td className="muted small">{String(r['フォルダ']).split('/').pop()} から引き継ぎ</td><td />
                  </tr>
                ))}
                {own.length + inherited.length === 0 && <tr><td colSpan={4} className="muted empty">設定はありません。</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="row wrap pad">
            <select className="input sm" aria-label="追加する対象" value={who} onChange={(e) => setWho(e.target.value)}>{depts.map((d) => <option key={d}>{d}</option>)}</select>
            <select className="input sm" aria-label="追加する権限" value={perm} onChange={(e) => setPerm(e.target.value)}>{PERMS.map((p) => <option key={p}>{p}</option>)}</select>
            <button type="button" className={`btn sm primary ${isSel ? hl('perm') : ''}`} disabled={own.some((r) => r['対象'] === who)} onClick={() => {
              setData(addRow(data, '権限', { フォルダ: sel, 対象: who, 権限: perm }));
              toast(`${sel.split('/').pop()} に ${who}（${perm}）を追加しました`);
            }}>このフォルダに追加</button>
            {own.some((r) => r['対象'] === who) && <span className="muted small">{who} はこのフォルダに設定済みです</span>}
          </div>
        </section>
      </div>
    </div>
  );
}

export function CadMaster({ data, setData, toast }: PageProps) {
  const rows = sheet(data, 'CADマスタ');
  const set = (cad: unknown, patch: Row) => setData(updateRow(data, 'CADマスタ', (r) => r['CAD'] === cad, patch));
  return (
    <div className="page">
      <div className="page-title"><h1>CADマスタ</h1><span className="muted">扱うCADと拡張子、承認時のビューワで最初に開く表示形式を決めます。異なるCADを組み合わせたアセンブリも管理できます</span></div>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead><tr><th>CAD</th><th>拡張子</th><th>既定の表示形式</th><th>構成の読取</th><th>有効</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r['CAD'])} className={on(r['有効']) ? '' : 'off'}>
                  <td><span className="name"><CadBadge cad={r['CAD']} />{r['CAD']}</span></td>
                  <td className="mono">{r['拡張子']}</td>
                  <td><select className="input sm" aria-label={`${r['CAD']}の既定の表示形式`} value={String(r['既定の表示形式'])} onChange={(e) => { set(r['CAD'], { 既定の表示形式: e.target.value }); toast(`${r['CAD']} の既定の表示形式を ${e.target.value} にしました`); }}>{['XVL', 'PDF', 'Web3D'].map((f) => <option key={f}>{f}</option>)}</select></td>
                  <td><Switch label={`${r['CAD']}の構成を読み取る`} checked={on(r['構成の読取'])} onChange={(v) => set(r['CAD'], { 構成の読取: v ? 1 : 0 })} /></td>
                  <td><Switch label={`${r['CAD']}を有効にする`} checked={on(r['有効'])} onChange={(v) => { set(r['CAD'], { 有効: v ? 1 : 0 }); toast(`${r['CAD']} を${v ? '有効' : '無効'}にしました`); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
