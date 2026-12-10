// プロジェクト（設計書 v0.8）：作業の単位。基本は機種ごとに1つ。
// 一覧・新規作成・ローカルPCからのアップロード（アセンブリは子も一緒、共通部品は参照）・EBOM・メンバーと権限
import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ViewFormat } from '../viewer/Viewer';
import { DemoData, Row } from '../data';
import { Icon } from '../Icon';
import { openNoteLater, openProjectLater, openScrapLater, peekPendingProject, clearPendingProject, setReturnProject, takePendingTab } from '../nav';
import { flowProjectId } from '../guide';
import {
  addRow, cadMaterial, cadOf, checkedOutBy, downloadAssembly, DownloadMode, downloadPlan, changedLocal, createProject, diffEbom, DiffRow, ebomAt, ebomVersions, isRevised, PROJECT_STATUSES, reuploadToProject, reviseDesign, setProjectStatus, templateBars, templateNames, isCommon, makerName, newNoteId, noteAccess, purchaseOf, Member, now, parseMembers, PERMS, Perm, projectOf, projectPerm, ProjectForm,
  setMembers, sheet, uploadPlan, FLOW_ROUTE, requestApproval, routeSteps, uploadToProject, UploadItem, userName, visibleProjects,
} from '../store';
import { PageProps } from './types';
import { ProjectDocs, ProjectTrials } from './ProjectInfo';
import { CadBadge, StatusPill } from './Work';
import { CardBoard, ProjectBoard, tileHl } from './Kanban';
import CopyCreate from './CopyCreate';
import { cardsOf, markDesignChange } from '../kanban';

export const UPLOAD_SECONDS = 3;
/** 試作・試験情報タブの中で光る手順 */
const TRIAL_TARGETS = ['buy-send', 'buy-order', 'buy-deliver', 'test-request', 'test-start', 'test-finish', 'test-result', 'pdf-out', 'pdf-save'];
export const CREATE_SECONDS = 2;

// 3Dビューワ（three.js）は大きいので、EBOMで品目を選んだときだけ読み込む
const Viewer = lazy(() => import('../viewer/Viewer'));

const isAdminUser = (d: DemoData, user: string) => sheet(d, 'ユーザ').find((u) => u['ユーザID'] === user)?.['権限セット'] === 'システム管理者';
const canEdit = (p: Row, user: string) => { const r = projectPerm(p, user); return r === '管理者' || r === '編集'; };

export default function Projects(props: PageProps) {
  const { data, me, hl } = props;
  const [open, setOpen] = useState<string>(() => { const p = peekPendingProject(); clearPendingProject(); return p; });
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<'board' | 'table'>('board');
  const list = visibleProjects(data, me.userId);
  const pj = open ? projectOf(data, open) : undefined;

  if (pj) return <ProjectDetail {...props} pj={pj} back={() => setOpen('')} />;

  // 開発フローの手順がプロジェクトの中にあるときは、そのプロジェクトの行を光らせる
  const flowId = flowProjectId(data);
  const rowHl = ['pj-download', 'pj-upload', 'pj-ok', 'pj-revise', 'pj-ebom', 'pj-diff', 'pj-note', 'pj-request', ...TRIAL_TARGETS].map(hl).find(Boolean) ?? '';
  return (
    <div className="page">
      <div className="page-title">
        <h1>プロジェクト</h1>
        <span className="muted">作業の単位です。基本は機種ごとに1つ作り、CADデータの登録・権限・日程はプロジェクトに対して行います</span>
        <span className="grow" />
        <button type="button" className={`btn primary ${hl('pj-new')}`} onClick={() => setCreating(true)}>＋ 新規プロジェクト</button>
      </div>
      <div className="row">
        <div className="toggle" role="radiogroup" aria-label="表示">
          <button type="button" role="radio" aria-checked={view === 'board'} className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>カンバン</button>
          <button type="button" role="radio" aria-checked={view === 'table'} className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>表</button>
        </div>
      </div>
      {view === 'board' && <ProjectBoard {...props} open={setOpen} hlId={flowId} hlClass={rowHl} />}
      {view === 'table' && <section className="panel">
        <div className="panel-head"><b>見られるプロジェクト</b><span className="muted small">{list.length}件・誰でも新しく作れます</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>プロジェクト名</th><th>機種</th><th>コード</th><th>期間</th><th>現在のステータス</th><th>管理者</th><th>自分の権限</th><th>CADデータ</th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={8} className="muted empty">参加しているプロジェクトはまだありません。「＋ 新規プロジェクト」から作れます。</td></tr>}
              {list.map((p) => {
                const id = String(p['プロジェクトID']);
                const n = sheet(data, 'CADデータ').filter((c) => c['プロジェクト'] === id).length;
                return (
                  <tr key={id} className={`clickable ${id === flowId ? rowHl : ''}`} onClick={() => setOpen(id)}>
                    <td><b>{p['プロジェクト名']}</b></td><td>{p['機種']}</td><td className="mono">{p['コード']}</td>
                    <td className="mono small">{p['開始']} 〜 {p['終了']}</td><td><ProjectStatus s={p['現在のステータス']} /></td><td>{userName(data, String(p['管理者']))}</td>
                    <td>{projectPerm(p, me.userId) ?? <span className="muted">（システム管理者）</span>}</td><td className="mono">{n}件</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>}
      {creating && <CreateDialog {...props} onClose={(id) => { setCreating(false); if (id) setOpen(id); }} />}
    </div>
  );
}

/** 新規作成：全く新しく作る（CADはあとでアップロード）／既存プロジェクトから作る（コピー、§11.7） */
function CreateDialog(props: PageProps & { onClose: (id?: string) => void }) {
  const [mode, setMode] = useState<'new' | 'copy'>('new');
  if (mode === 'copy') return <CopyCreate {...props} onBack={() => setMode('new')} />;
  return <NewDialog {...props} toCopy={() => setMode('copy')} />;
}

function NewDialog({ data, setData, me, hl, toast, onClose, toCopy }: PageProps & { onClose: (id?: string) => void; toCopy: () => void }) {
  const tpls = templateNames(data);
  const endOf = (tpl: string, start: string) => { const b = templateBars(data, tpl, start); return b.reduce((m, x) => (x.終了日 > m ? x.終了日 : m), start); };
  const [f, setF] = useState<ProjectForm>(() => ({ 機種: 'FS-750', コード: 'FS750', プロジェクト名: 'FS-750 フロントサスペンション開発', 開始: '2027-01-06', 終了: endOf('中型', '2027-01-06'), 雛形: tpls.includes('中型') ? '中型' : tpls[0] ?? '' }));
  const bars = f.雛形 ? templateBars(data, f.雛形, f.開始) : [];
  const [members, setM] = useState<Member[]>([{ user: 'saburo', perm: '編集' }, { user: 'rokuko', perm: '参照' }, { user: 'shichiro', perm: '参照' }, { user: 'jiro', perm: '参照' }].filter((m) => m.user !== me.userId) as Member[]);
  const [busy, setBusy] = useState(false);
  const users = sheet(data, 'ユーザ').filter((u) => u['ユーザID'] !== me.userId && Number(u['有効']) !== 0);
  const ok = f.機種 && f.コード && f.プロジェクト名 && f.開始 && f.終了 && f.開始 <= f.終了;
  const field = (k: keyof ProjectForm, label: string, type = 'text') => (
    <div className="field"><label htmlFor={`pjf-${k}`}>{label}</label><input id={`pjf-${k}`} className="input" type={type} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value, ...(k === '開始' && f.雛形 && e.target.value ? { 終了: endOf(f.雛形, e.target.value) } : {}) })} /></div>
  );
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="pj-new-title">
      <div className="modal wide">
        <div className="modal-head"><h2 id="pj-new-title">新規プロジェクト</h2></div>
        <div className="modal-body">
          <div className="how-create" role="radiogroup" aria-label="作り方">
            <button type="button" role="radio" aria-checked="true" className="on"><b>全く新しく作る</b><span className="muted small">CADデータはあとでローカルPCからアップロードします</span></button>
            <button type="button" role="radio" aria-checked="false" className={hl('pj-new')} onClick={toCopy}><b>既存プロジェクトから作る</b><span className="muted small">似たプロジェクトを探して、出図版のCADを新しい品番でコピーします</span></button>
          </div>
          <p className="muted small">作ったあなたがこのプロジェクトの管理者になります。メンバーには「参照」か「編集」を付けます。</p>
          <div className="form-grid">
            {field('機種', '機種')}{field('コード', 'コード')}
            <div className="span2">{field('プロジェクト名', 'プロジェクト名')}</div>
            {field('開始', '開始日', 'date')}{field('終了', '終了日', 'date')}
          </div>
          <b className="small">スケジュール雛形</b>
          <div className="row wrap">
            <div className="seg" role="radiogroup" aria-label="スケジュール雛形">
              {tpls.map((t) => <button key={t} type="button" role="radio" aria-checked={f.雛形 === t} className={f.雛形 === t ? 'on' : ''} onClick={() => setF({ ...f, 雛形: t, 終了: endOf(t, f.開始) })}>{t}</button>)}
            </div>
            <span className="muted small">マイルストーンは共通です。規模で日数が変わり、EU向け・アジア向けは認証と現地評価が加わります。</span>
          </div>
          {bars.length > 0 && (
            <div className="tpl-preview table-wrap">
              <table>
                <thead><tr><th>マイルストーン</th><th>行</th><th>担当</th><th>日程</th></tr></thead>
                <tbody>{bars.map((b) => <tr key={b.並び} className={b.区分 === '追加' ? 'extra' : ''}><td>{b.ラベル}{b.区分 === '追加' && <span className="tag small-tag">{f.雛形}で追加</span>}</td><td>{b.行}</td><td>{b.担当}</td><td className="mono small">{b.開始日 === b.終了日 ? b.開始日 : `${b.開始日} 〜 ${b.終了日}`}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className="muted small">作成すると、この日程がプロジェクトのスケジュールに入ります（あとからスケジュール画面で直せます）。ドキュメントのフォルダ（{'仕様書・レビュー会・DR・試作・試験・議事録'}）と、note・スクラップの置き場もできます。</p>
          <b className="small">メンバー</b>
          <div className="member-pick">
            <div className="member-row"><span>{me.person}</span><span className="tag">管理者（作成者）</span></div>
            {users.map((u) => {
              const id = String(u['ユーザID']);
              const m = members.find((x) => x.user === id);
              return (
                <label key={id} className="member-row">
                  <input type="checkbox" checked={!!m} onChange={(e) => setM(e.target.checked ? [...members, { user: id, perm: '参照' }] : members.filter((x) => x.user !== id))} />
                  <span>{u['氏名']}<span className="muted small">・{u['部門']}</span></span>
                  <span className="grow" />
                  {m && <select className="input sm" aria-label={`${u['氏名']}の権限`} value={m.perm} onChange={(e) => setM(members.map((x) => (x.user === id ? { ...x, perm: e.target.value as Perm } : x)))}>
                    <option>編集</option><option>参照</option>
                  </select>}
                </label>
              );
            })}
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={() => onClose()}>キャンセル</button>
          <button type="button" className="btn primary" disabled={!ok || busy} onClick={() => {
            // 2秒の処理中画面のあとで作る（スケジュール・フォルダ・note・スクラップの置き場を用意している体）
            setBusy(true);
            window.setTimeout(() => {
              const r = createProject(data, f, members, me.userId);
              setData(r.data);
              toast(`プロジェクト「${f.プロジェクト名}」を作りました（雛形：${f.雛形 || 'なし'}・ステータス：準備中）。あなたが管理者です`);
              onClose(r.id);
            }, CREATE_SECONDS * 1000);
          }}>作成</button>
        </div>
      </div>
      {busy && (
        <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="creating-title">
          <div className="loading-box">
            <span className="spinner" aria-hidden="true" />
            <b id="creating-title">プロジェクトを作成中…</b>
            <span className="muted small">スケジュール（雛形：{f.雛形 || 'なし'}）・ドキュメントのフォルダ・note・スクラップの置き場を用意しています</span>
            <div className="bar"><div className="fill-anim" style={{ animationDuration: `${CREATE_SECONDS}s` }} /></div>
          </div>
        </div>
      )}
    </div>
  );
}

/** プロジェクトの「現在のステータス」（v1.0） */
export function ProjectStatus({ s }: { s: unknown }) {
  const v = String(s ?? '');
  return v ? <span className={`status-pill st-${v}`}>{v}</span> : <span className="muted small">—</span>;
}

type Tab = 'kanban' | 'cad' | 'ebom' | 'docs' | 'trials' | 'notes' | 'scrap' | 'members';

function ProjectDetail(props: PageProps & { pj: Row; back: () => void }) {
  const { data, setData, me, hl, toast, mark, go, pj, back } = props;
  const id = String(pj['プロジェクトID']);
  const [tab, setTab] = useState<Tab>(() => (takePendingTab() || 'kanban') as Tab);
  const [picking, setPicking] = useState(false);
  const [loading, setLoading] = useState<string>('');
  const [confirm, setConfirm] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [dlBusy, setDlBusy] = useState<{ top: string; mode: DownloadMode; overwrite: boolean } | null>(null);
  const edit = canEdit(pj, me.userId);
  const cads = sheet(data, 'CADデータ').filter((c) => c['プロジェクト'] === id);
  const top = String(pj['TOPアセンブリ'] ?? '');
  const scraps = sheet(data, 'スクラップ').filter((x) => x['プロジェクト'] === id && noteAccess(x, me.userId));
  // このプロジェクトに紐づいたnote（自分が見られるものだけ。アーカイブは除く）
  const notes = sheet(data, 'ノート').filter((n) => n['プロジェクト'] === id && Number(n['アーカイブ']) !== 1 && noteAccess(n, me.userId))
    .sort((a, b) => Number(b['ピン']) - Number(a['ピン']) || String(b['更新日時']).localeCompare(String(a['更新日時'])));
  const newNote = () => {
    const nid = newNoteId(data);
    setData(addRow(data, 'ノート', { ページID: nid, プロジェクト: id, 親ID: '', タイトル: '無題', 本文: '', 作成者: me.userId, 作成日時: now(), 更新日時: now(), ピン: 0, 色: '', アーカイブ: 0, 紐づけCAD: '', 共有: '' }));
    openNoteLater(nid); setReturnProject(id, 'notes'); go('note');
  };
  const commonUsed = top ? uploadPlan(data, top).filter((x) => x.state === '共通部品（参照）') : [];

  useEffect(() => {
    if (!loading) return;
    const t = window.setTimeout(() => { setConfirm(loading); setLoading(''); mark('pj-uploaded'); }, UPLOAD_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dlBusy) return;
    const t = window.setTimeout(() => {
      const plan = downloadPlan(data, dlBusy.top, me.userId);
      setData(downloadAssembly(data, dlBusy.top, dlBusy.mode, dlBusy.overwrite, me.userId));
      setDlBusy(null);
      toast(`${plan.total}件をローカルPC（C:\\Work\\${me.userId}）へ${dlBusy.mode === 'チェックアウト' ? 'チェックアウト' : '参照取出'}しました${!dlBusy.overwrite && plan.onPc ? `。PCにあった${plan.onPc}件は上書きしていません` : ''}`);
    }, UPLOAD_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [dlBusy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <div className="page-title">
        <button type="button" className="btn sm ghost" onClick={back}>← 一覧</button>
        <h1>{pj['プロジェクト名']}</h1>
        <span className="muted">{pj['機種']}・<span className="mono">{pj['コード']}</span>・<span className="mono">{pj['開始']} 〜 {pj['終了']}</span>・管理者 {userName(data, String(pj['管理者']))}{pj['雛形'] ? `・雛形 ${pj['雛形']}` : ''}{pj['コピー元'] ? `・コピー元 ${projectOf(data, String(pj['コピー元']))?.['機種'] ?? pj['コピー元']}（出図版）` : ''}</span>
        {projectPerm(pj, me.userId) === '管理者' ? (
          <select className="input sm" aria-label="現在のステータス" value={String(pj['現在のステータス'] ?? '')} onChange={(e) => { setData(setProjectStatus(data, id, e.target.value)); toast(`ステータスを「${e.target.value}」にしました`); }}>
            {!pj['現在のステータス'] && <option value="">—</option>}
            {PROJECT_STATUSES.map((x) => <option key={x}>{x}</option>)}
          </select>
        ) : <ProjectStatus s={pj['現在のステータス']} />}
        <span className="grow" />
        <button type="button" className="btn" onClick={() => { openProjectLater(id); go('project'); }}><Icon name="gantt" size={16} />スケジュール</button>
        {tab === 'cad' && cads.length > 0 && <button type="button" className={`btn ${hl('pj-download')}`} onClick={() => setDownloading(true)}><Icon name="download" size={16} />CADデータをダウンロード</button>}
        {edit && tab === 'cad' && <button type="button" className={`btn primary ${hl('pj-upload') || (picking ? '' : hl('pj-revise'))}`} onClick={() => setPicking(true)}><Icon name="upload" size={16} />ローカルPCからアップロード</button>}
      </div>
      <section className="panel">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'kanban'} className={tab === 'kanban' ? 'on' : hl('kb-add') || cardsOf(data, id).map((c) => tileHl(hl, c)).find(Boolean) || ''} onClick={() => setTab('kanban')}>カンバン<span className="count">{sheet(data, 'カンバン').filter((c) => c['プロジェクトID'] === id).length}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'cad'} className={tab === 'cad' ? 'on' : hl('pj-download') || hl('pj-upload') || hl('pj-revise')} onClick={() => setTab('cad')}>CADデータ<span className="count">{cads.length}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'ebom'} className={`${tab === 'ebom' ? 'on' : ''} ${tab !== 'ebom' ? hl('pj-ebom') || hl('pj-diff') : ''}`} onClick={() => { setTab('ebom'); if (top) mark('pj-ebom'); }}>EBOM</button>
          <button type="button" role="tab" aria-selected={tab === 'docs'} className={tab === 'docs' ? 'on' : ''} onClick={() => setTab('docs')}>ドキュメント</button>
          <button type="button" role="tab" aria-selected={tab === 'trials'} className={tab === 'trials' ? 'on' : TRIAL_TARGETS.map(hl).find(Boolean) ?? ''} onClick={() => setTab('trials')}>試作・試験情報</button>
          <button type="button" role="tab" aria-selected={tab === 'notes'} className={`${tab === 'notes' ? 'on' : hl('pj-note')}`} onClick={() => setTab('notes')}>note<span className="count">{notes.length}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'scrap'} className={tab === 'scrap' ? 'on' : ''} onClick={() => setTab('scrap')}>スクラップ<span className="count">{scraps.length}</span></button>
          <button type="button" role="tab" aria-selected={tab === 'members'} className={tab === 'members' ? 'on' : ''} onClick={() => setTab('members')}>メンバーと権限<span className="count">{parseMembers(pj['メンバー']).length}</span></button>
        </div>
        {tab === 'kanban' && <CardBoard {...props} pid={id} />}
        {tab === 'cad' && (
          cads.length === 0
            ? <div className="empty-big"><p>まだCADデータがありません。</p>{edit && <p className="muted small">「ローカルPCからアップロード」でTOPアセンブリを選ぶと、子ファイルも一緒に登録されます。</p>}</div>
            : <div className="table-wrap tall">
              <table>
                <thead><tr><th>ファイル名</th><th>品名</th><th>品番</th><th>CAD</th><th>版</th><th>状態</th><th>登録者</th>{cads.some((c) => c['派生元']) && <th>派生元</th>}</tr></thead>
                <tbody>
                  {cads.map((c) => (
                    <tr key={String(c['ファイル名'])}><td className="ellipsis">{c['ファイル名']}</td><td>{c['品名']}</td><td className="mono">{c['品番']}</td><td><CadBadge cad={c['CAD']} /></td><td className="mono">{c['版']}</td><td><StatusPill s={c['状態']} /></td><td>{userName(data, String(c['登録者']))}</td>{cads.some((x) => x['派生元']) && <td className="mono small ellipsis">{c['派生元'] || '—'}</td>}</tr>
                  ))}
                </tbody>
              </table>
              {commonUsed.length > 0 && <p className="muted small pad">このほか共通部品 {commonUsed.length}点を参照しています（共通部品の画面で管理）。</p>}
            </div>
        )}
        {tab === 'ebom' && <EbomView data={data} top={top} hl={hl} mark={mark} />}
        {tab === 'docs' && <ProjectDocs data={data} setData={setData} pid={id} user={me.userId} edit={edit} toast={toast} />}
        {tab === 'trials' && <ProjectTrials {...props} pid={id} />}
        {tab === 'notes' && (
          <div className="detail-body">
            <div className="row">
              <span className="muted small">このプロジェクトに紐づいたnoteです。自分が作ったものと、共有されたものが見えます。</span>
              <span className="grow" />
              {edit && <button type="button" className={`btn sm ${hl('pj-note')}`} onClick={newNote}><Icon name="note" size={14} />このプロジェクトのnoteを作る</button>}
            </div>
            {notes.length === 0 ? <p className="muted small">このプロジェクトに紐づいたnoteはありません。noteの画面で、プロジェクトを選ぶと紐づきます。</p> : (
              <div className="note-cards pj-cards">
                {notes.map((n) => {
                  const parent = n['親ID'] ? sheet(data, 'ノート').find((x) => x['ページID'] === n['親ID']) : undefined;
                  const text = String(n['本文'] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
                  return (
                    <button key={String(n['ページID'])} type="button" className={`note-card c-${n['色'] || 'none'}`} onClick={() => { openNoteLater(String(n['ページID'])); setReturnProject(id, 'notes'); go('note'); }}>
                      <span className="nc-top"><b className="ellipsis">{n['タイトル'] || '無題'}</b>{Number(n['ピン']) === 1 && <span aria-label="ピン留め">📌</span>}</span>
                      {parent && <span className="muted small ellipsis">{parent['タイトル']} の子ページ</span>}
                      <span className="nc-body">{text}</span>
                      <span className="nc-foot muted small"><span>{n['作成者'] === me.userId ? '' : `${userName(data, String(n['作成者']))}から共有・`}{String(n['更新日時']).slice(5, 16)}</span></span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {tab === 'scrap' && (
          <div className="detail-body">
            {scraps.length === 0 ? <p className="muted small">このプロジェクトに紐づいたスクラップはありません。スクラップの画面から紐づけられます。</p> : (
              <div className="note-cards pj-cards">
                {[...scraps].sort((a, b) => Number(b['ピン']) - Number(a['ピン']) || String(b['作成日時']).localeCompare(String(a['作成日時']))).map((x) => (
                  <button key={String(x['スクラップID'])} type="button" className={`note-card scrap-card c-${x['色'] || 'none'}`} onClick={() => { openScrapLater(String(x['スクラップID'])); setReturnProject(id, 'scrap'); go('scrap'); }}>
                    <span className="nc-top"><span className="tag">{x['種類'] === 'URL' ? 'Web' : '本文'}</span><b className="ellipsis">{x['タイトル'] || '無題'}</b>{Number(x['ピン']) === 1 && <span aria-label="ピン留め">📌</span>}</span>
                    <span className="muted small ellipsis">{x['サイト'] || x['出どころ'] || ''}</span>
                    <span className="nc-body">{x['要約'] || (x['URL'] ? String(x['URL']) : '')}</span>
                    {x['メモ'] ? <span className="sc-memo small">✎ {x['メモ']}</span> : null}
                    <span className="sc-tags">{String(x['タグ'] ?? '').split(',').map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tag">#{t}</span>)}</span>
                    <span className="nc-foot muted small"><span>{x['作成者'] === me.userId ? '' : `${userName(data, String(x['作成者']))}から共有・`}{String(x['作成日時']).slice(5, 16)}</span></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'members' && <MembersEditor data={data} setData={setData} pj={pj} me={me.userId} toast={toast} hl={hl} />}
      </section>

      {downloading && <DownloadDialog data={data} pid={id} top={top} user={me.userId} edit={edit} hl={hl} onCancel={() => setDownloading(false)} onOk={(o) => { setDownloading(false); setDlBusy(o); }} />}
      {dlBusy && (
        <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="dl-title">
          <div className="loading-box">
            <span className="spinner" aria-hidden="true" />
            <b id="dl-title">ダウンロード中…</b>
            <span className="muted small">{dlBusy.top} と子ファイル</span>
            <div className="bar"><div className="fill-anim" style={{ animationDuration: `${UPLOAD_SECONDS}s` }} /></div>
          </div>
        </div>
      )}
      {picking && <PickDialog data={data} setData={setData} user={me.userId} hl={hl} toast={toast} onCancel={() => setPicking(false)} onUpload={(f) => { setPicking(false); setLoading(f); }} />}
      {loading && (
        <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="loading-title">
          <div className="loading-box">
            <span className="spinner" aria-hidden="true" />
            <b id="loading-title">アップロード中…</b>
            <span className="muted small">{loading} と子ファイル</span>
            <div className="bar"><div className="fill-anim" style={{ animationDuration: `${UPLOAD_SECONDS}s` }} /></div>
          </div>
        </div>
      )}
      {confirm && <ConfirmDialog data={data} top={confirm} pj={pj} hl={hl} onCancel={() => { setConfirm(''); toast('登録を取りやめました'); }} onOk={() => {
        const plan = uploadPlan(data, confirm);
        const n = plan.filter((x) => x.state === '新規').length;
        const c = plan.filter((x) => x.state === '共通部品（参照）').length;
        const u = plan.filter((x) => x.state === '更新').length;
        if (cadOf(data, confirm)) {
          // 再登録：変わったファイルの版を上げ、EBOMを次の版にする
          const next = reuploadToProject(data, id, confirm, me.userId);
          markDesignChange(next, [confirm, ...changedLocal(data, confirm)]);
          setData(next);
          setConfirm('');
          setTab('ebom');
          toast(`再登録しました（更新 ${u}・新規 ${n}）。EBOMが版${ebomVersions(next, confirm).slice(-1)[0]?.['版'] ?? ''}になりました`);
          return;
        }
        setData(uploadToProject(data, id, confirm, me.userId));
        setConfirm('');
        setTab('cad');
        toast(`${n}ファイルをプロジェクトに登録し、EBOMの版1を作りました${c ? `（共通部品 ${c}点は参照）` : ''}`);
      }} />}
    </div>
  );
}

/** 承認申請（試作出図）：設計承認（設計責任者）→ 購買承認（購買担当）の2段 */
export function RequestDialog({ data, setData, me, hl, toast, top, onClose }: PageProps & { top: string; onClose: (ok: boolean) => void }) {
  const c = cadOf(data, top);
  const steps = routeSteps(data, FLOW_ROUTE);
  const [comment, setComment] = useState('試作出図をお願いします。EBOM 版2（フェンダ補強プレート追加など）を反映しています。');
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="rq-title">
      <div className="modal">
        <div className="modal-head"><h2 id="rq-title">承認申請（試作出図）</h2></div>
        <div className="modal-body">
          <div className="kv">
            <span>対象</span><span className="mono break">{top}</span>
            <span>版・状態</span><span>版{c?.['版']}・{c?.['状態']}</span>
            <span>ルート</span><span>{FLOW_ROUTE}（{steps.length}段）</span>
          </div>
          <div className="route-flow" aria-label="承認の流れ">
            <span className="route-node"><small>申請</small><b>{me.person}</b></span>
            {steps.map((s, i) => (
              <span key={s.step} className="route-wrap"><span className="arrow">→</span>
                <span className="route-node auto"><small>第{s.step}段・{i === 0 ? '設計承認' : '購買承認'}</small><b>{s.approvers.map((a) => userName(data, a)).join('・')}</b></span>
              </span>
            ))}
          </div>
          <p className="muted small">設計承認のあと、TOPアセンブリがSTEPに変換されます。購買承認のあと、購買担当がメーカーへ手配します。</p>
          <div className="field"><label htmlFor="rq-cm2">コメント</label><textarea id="rq-cm2" className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={() => onClose(false)}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('pj-request')}`} onClick={() => {
            setData(requestApproval(data, top, FLOW_ROUTE, [], comment, me.userId));
            toast(`試作出図の承認を申請しました。${userName(data, steps[0]?.approvers[0] ?? '')}の承認待ちに届きます`);
            onClose(true);
          }}>申請する</button>
        </div>
      </div>
    </div>
  );
}

/** プロジェクトのCADをローカルPCへダウンロード（取出）する。アセンブリを選ぶと子ファイルも一緒に */
function DownloadDialog({ data, pid, top, user, edit, hl, onCancel, onOk }: { data: DemoData; pid: string; top: string; user: string; edit: boolean; hl: (t: string) => string; onCancel: () => void; onOk: (o: { top: string; mode: DownloadMode; overwrite: boolean }) => void }) {
  const asm = sheet(data, 'CADデータ').filter((c) => c['プロジェクト'] === pid && c['区分'] === 'ASSY').sort((a, b) => Number(b['ファイル名'] === top) - Number(a['ファイル名'] === top));
  const [sel, setSel] = useState(top || String(asm[0]?.['ファイル名'] ?? ''));
  const [mode, setMode] = useState<DownloadMode>(edit ? 'チェックアウト' : '参照取出');
  const [overwrite, setOverwrite] = useState(false);
  const plan = sel ? downloadPlan(data, sel, user) : null;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="dl-dlg-title">
      <div className="modal wide">
        <div className="modal-head"><h2 id="dl-dlg-title">CADデータをダウンロード</h2></div>
        <div className="modal-body">
          <p className="muted small">ローカルPCの作業フォルダ <span className="mono">C:\Work\{user}</span>（デモ用の仮想フォルダ）へ取り出します。アセンブリを選ぶと、その下の子ファイルもまとめて取り出します。共通部品はいつも参照取出です。</p>
          <div className="list pick-list" role="listbox" aria-label="ダウンロードするアセンブリ">
            {asm.map((r) => {
              const f = String(r['ファイル名']);
              return (
                <div key={f} role="option" aria-selected={sel === f} tabIndex={0} className={`list-row${sel === f ? ' sel' : ''}`} onClick={() => setSel(f)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSel(f); }}>
                  <span className="name"><CadBadge cad={r['CAD']} /><span className="ellipsis">{f}</span>{f === top && <span className="tag accent">TOP</span>}<span className="tag">版{r['版']}</span></span>
                  <span className="muted small">{r['品名']}</span>
                </div>
              );
            })}
          </div>
          <div className="form-grid">
            <div className="field"><span className="small">取り出し方</span>
              <div className="seg" role="radiogroup" aria-label="取り出し方">
                {(['チェックアウト', '参照取出'] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={m === 'チェックアウト' && !edit} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'チェックアウト' ? 'チェックアウト（編集する）' : '参照取出（見るだけ）'}</button>)}
              </div>
            </div>
            <div className="field"><span className="small">PCに同じファイルがあるとき</span>
              <div className="seg" role="radiogroup" aria-label="上書き">
                {[false, true].map((o) => <button key={String(o)} type="button" role="radio" aria-checked={overwrite === o} className={overwrite === o ? 'on' : ''} onClick={() => setOverwrite(o)}>{o ? '上書きする' : '上書きしない'}</button>)}
              </div>
            </div>
          </div>
          {plan && (
            <div className="kv">
              <span>取り出すファイル</span><b className="mono">{plan.total} 件</b>
              <span>うち共通部品（参照取出）</span><span className="mono">{plan.common} 件</span>
              <span>PCにもうあるファイル</span><span className="mono">{plan.onPc} 件{plan.onPc > 0 ? (overwrite ? '（PLMの版で上書きします）' : '（そのまま残します。取出の記録だけ付けます）') : ''}</span>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('pj-download')}`} disabled={!sel} onClick={() => onOk({ top: sel, mode, overwrite })}>ダウンロード</button>
        </div>
      </div>
    </div>
  );
}

function PickDialog({ data, setData, user, hl, toast, onCancel, onUpload }: { data: DemoData; setData: (d: DemoData) => void; user: string; hl: (t: string) => string; toast: (m: string) => void; onCancel: () => void; onUpload: (file: string) => void }) {
  const mine = sheet(data, 'ローカルPC').filter((r) => (!r['所有者'] || r['所有者'] === user) && Number(r['存在']) !== 0);
  const childSet = new Set(sheet(data, '構成').filter((r) => r['親ファイル']).map((r) => String(r['子ファイル'])));
  const asm = mine.filter((r) => r['区分'] === 'ASSY').sort((a, b) => Number(childSet.has(String(a['ファイル名']))) - Number(childSet.has(String(b['ファイル名']))));
  const [sel, setSel] = useState('');
  // 設計変更のデモは、FS-750 のTOPが登録済みで、まだ変えていないときだけ出す
  const canRevise = !!cadOf(data, 'FS750_FRONT_SUSPENSION.CATProduct') && !isRevised(data) && mine.some((r) => r['ファイル名'] === 'FS750_FRONT_SUSPENSION.CATProduct') && checkedOutBy(data, 'FS750_FRONT_SUSPENSION.CATProduct', user);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="pick-title">
      <div className="modal wide">
        <div className="modal-head"><h2 id="pick-title">ローカルPCからアップロード</h2></div>
        <div className="modal-body">
          <p className="muted small">アップロードするアセンブリを選びます。TOPアセンブリを選ぶと、その下の子ファイルもすべてアップロードされます。<span className="mono">C:\Work\{user}</span>（デモ用の仮想フォルダ）</p>
          <div className="list pick-list" role="listbox" aria-label="ローカルPCのアセンブリ">
            {asm.map((r) => {
              const f = String(r['ファイル名']);
              const isTop = !childSet.has(f);
              const changes = cadOf(data, f) && isTop ? changedLocal(data, f).length + uploadPlan(data, f).filter((x) => x.state === '新規').length : 0;
              const done = !!cadOf(data, f) && !changes;
              return (
                <div key={f} role="option" aria-selected={sel === f} tabIndex={0} className={`list-row${sel === f ? ' sel' : ''}${isTop && !done && sel !== f ? ' ' + hl('pj-upload') : ''}${done ? ' gone' : ''}`}
                  onClick={() => !done && setSel(f)} onKeyDown={(e) => { if (!done && (e.key === 'Enter' || e.key === ' ')) setSel(f); }}>
                  <span className="name"><CadBadge cad={r['CAD']} /><span className="ellipsis">{f}</span>{isTop && <span className="tag accent">TOP</span>}{done && <span className="tag">登録済み</span>}{changes > 0 && <span className="tag warn">変更あり（再登録）</span>}</span>
                  <span className="muted small">{r['品名']}</span>
                </div>
              );
            })}
          </div>
          {!canRevise && !isRevised(data) && !!cadOf(data, 'FS750_FRONT_SUSPENSION.CATProduct') && !checkedOutBy(data, 'FS750_FRONT_SUSPENSION.CATProduct', user) && (
            <p className="muted small">CADを直すときは、先に「CADデータをダウンロード」でTOPアセンブリをチェックアウトします。</p>
          )}
          {canRevise && (
            <div className="revise-box">
              <span className="small grow">デモ用：CADで設計を変えたことにします（フェンダ補強プレートを追加、マッドガードを削除、ボルトの員数 4→6、フロントフェンダの材質 ABS→PP）。</span>
              <button type="button" className={`btn sm ${hl('pj-revise')}`} onClick={() => { setData(reviseDesign(data, user)); toast('ローカルPCのCADを設計変更しました。TOPアセンブリが「変更あり」になります'); }}>CADで設計変更（デモ）</button>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className={`btn primary ${sel ? hl('pj-upload') : ''}`} disabled={!sel} onClick={() => onUpload(sel)}>アップロード</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({ data, top, pj, hl, onCancel, onOk }: { data: DemoData; top: string; pj: Row; hl: (t: string) => string; onCancel: () => void; onOk: () => void }) {
  const plan = useMemo(() => uploadPlan(data, top), [data, top]);
  const [filter, setFilter] = useState<'all' | UploadItem['state']>('all');
  const count = (s: UploadItem['state']) => plan.filter((x) => x.state === s).length;
  const byCad: Record<string, number> = {};
  for (const x of plan) if (x.state === '新規') { const c = String(x.item?.['CAD'] ?? '-'); byCad[c] = (byCad[c] ?? 0) + 1; }
  const shown = filter === 'all' ? plan : plan.filter((x) => x.state === filter);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal wide tall">
        <div className="modal-head"><h2 id="confirm-title">アップロード対象ファイルの確認</h2></div>
        <div className="modal-body">
          <p className="muted small">{count('更新') ? `OKを押すと、変わったファイルの版が上がり、EBOMが次の版になります（「${pj['プロジェクト名']}」）。` : `OKを押すと、次のファイルが「${pj['プロジェクト名']}」に登録され、同時にEBOMの構成も作られます。`}</p>
          <div className="kv">
            <span>TOPアセンブリ</span><span className="mono">{top}</span>
            <span>新しく登録</span><b className="mono">{count('新規')} 件</b>
            <span>共通部品（参照だけ）</span><span className="mono">{count('共通部品（参照）')} 件</span>
            {count('更新') > 0 && <><span>更新（版を上げる）</span><b className="mono">{count('更新')} 件</b></>}
            {count('登録済み') > 0 && <><span>登録済み（そのまま）</span><span className="mono">{count('登録済み')} 件</span></>}
            <span>CADの内訳</span><span>{Object.entries(byCad).map(([c, n]) => `${c} ${n}`).join('・')}</span>
          </div>
          <div className="seg" role="radiogroup" aria-label="表示するファイル">
            {(['all', '新規', ...(count('更新') ? ['更新'] as const : []), '共通部品（参照）'] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{k === 'all' ? `すべて ${plan.length}` : `${k} ${count(k)}`}</button>)}
          </div>
          <div className="table-wrap confirm-table">
            <table>
              <thead><tr><th>ファイル名</th><th>品名</th><th>CAD</th><th>扱い</th></tr></thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.file}><td className="ellipsis">{x.file}</td><td>{x.item?.['品名']}</td><td><CadBadge cad={x.item?.['CAD']} /></td>
                    <td>{x.state === '新規' ? <span className="tag accent">新規登録</span> : x.state === '更新' ? <span className="tag warn">更新（版を上げる）</span> : x.state === '共通部品（参照）' ? <span className="tag">共通部品を参照</span> : <span className="tag">登録済み</span>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('pj-ok') || hl('pj-upload')}`} onClick={onOk}>OK</button>
        </div>
      </div>
    </div>
  );
}

/** EBOM（読み取り）：プロジェクトのTOPアセンブリから作った構成 */
function EbomView({ data, top, hl, mark }: { data: DemoData; top: string; hl: (t: string) => string; mark: (e: string) => void }) {
  const rows = sheet(data, 'EBOM').filter((r) => r['製品'] === top);
  const vers = ebomVersions(data, top).map((r) => Number(r['版']));
  const [mode, setMode] = useState<'tree' | 'diff'>('tree');
  const kids = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) { const k = String(r['親行ID'] ?? ''); m.set(k, [...(m.get(k) ?? []), r]); }
    return m;
  }, [rows]);
  const root = rows.find((r) => !r['親行ID']);
  const [open, setOpen] = useState<Set<string>>(() => new Set(root ? [String(root['行ID'])] : []));
  const [pick, setPick] = useState('');
  const [format, setFormat] = useState<ViewFormat>('web3d');
  useEffect(() => { if (root && open.size === 0) setOpen(new Set([String(root['行ID'])])); }, [root]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!top || !root) return <div className="empty-big"><p>EBOMはまだありません。</p><p className="muted small">CADデータをアップロードすると、構成からEBOMが自動で作られます。</p></div>;
  const line = (r: Row, depth: number): JSX.Element => {
    const id = String(r['行ID']);
    const ch = kids.get(id) ?? [];
    const isOpen = open.has(id);
    const common = isCommon(cadOf(data, String(r['CADファイル'])));
    return (
      <Fragment key={id}>
        <tr className={`clickable${pick === id ? ' sel' : ''}`} onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) setPick(id); }}>
          <td><span className="bom-name" style={{ paddingLeft: depth * 16 }}>
            {ch.length ? <button type="button" className="twist" aria-expanded={isOpen} aria-label={isOpen ? 'たたむ' : '開く'} onClick={() => { const s = new Set(open); if (s.has(id)) s.delete(id); else s.add(id); setOpen(s); }}>{isOpen ? '▾' : '▸'}</button> : <span className="twist" />}
            <span className="mono">{r['品番']}</span></span></td>
          <td>{r['品名']}{common && <span className="tag small-tag">共通部品</span>}</td>
          <td className="mono">{r['員数']}</td><td>{r['手配区分']}</td><td>{r['材質']}</td>
        </tr>
        {isOpen && ch.map((c) => line(c, depth + 1))}
      </Fragment>
    );
  };
  const made = String(sheet(data, '情報').find((r) => r['項目'] === `EBOM作成:${top}`)?.['値'] ?? '');
  const ver = String(sheet(data, '情報').find((r) => r['項目'] === `EBOM版:${top}`)?.['値'] ?? '') || '1';
  const modeSwitch = (
    <div className="seg" role="radiogroup" aria-label="EBOMの表示">
      <button type="button" role="radio" aria-checked={mode === 'tree'} className={mode === 'tree' ? 'on' : ''} onClick={() => setMode('tree')}>構成</button>
      <button type="button" role="radio" aria-checked={mode === 'diff'} disabled={vers.length < 2} title={vers.length < 2 ? '版が2つ以上になると比べられます' : undefined} className={`${mode === 'diff' ? 'on' : ''} ${mode !== 'diff' && vers.length >= 2 ? hl('pj-diff') : ''}`} onClick={() => { setMode('diff'); mark('pj-diff'); }}>変化点View</button>
    </div>
  );
  if (mode === 'diff' && vers.length >= 2) return <EbomDiff data={data} top={top} vers={vers} modeSwitch={modeSwitch} />;
  return (
    <div>
      <div className="toolbar">
        {modeSwitch}
        <span className="muted small">{rows.length}行・EBOM 版{ver}{vers.length > 1 ? `（版は ${vers.join('・')}）` : ''}・作業中{made ? `・作成 ${made.split(' ').slice(0, 2).join(' ')}` : ''}</span>
        <span className="grow" />
        <button type="button" className="btn sm" onClick={() => setOpen(new Set(rows.filter((r) => (kids.get(String(r['行ID'])) ?? []).length).map((r) => String(r['行ID']))))}>すべて開く</button>
        <button type="button" className="btn sm" onClick={() => setOpen(new Set([String(root['行ID'])]))}>1階層だけ</button>
      </div>
      <div className="bom-split">
        <div className="table-wrap bom-wrap">
          <table className="bom">
            <thead><tr><th>品番</th><th>品名</th><th>員数</th><th>手配区分</th><th>材質</th></tr></thead>
            <tbody>{line(root, 0)}</tbody>
          </table>
        </div>
        <aside className="bom-detail" aria-label="品目の詳細">
          <EbomDetail data={data} row={rows.find((r) => r['行ID'] === pick)} format={format} setFormat={setFormat} />
        </aside>
      </div>
      <p className="muted small pad">品目や属性の編集、XMLの作成はBOMエディターで行います。</p>
    </div>
  );
}

/** 変化点View（v1.0）：2つの版のEBOMを比べる。追加=緑、削除=赤、変更=黄 */
function EbomDiff({ data, top, vers, modeSwitch }: { data: DemoData; top: string; vers: number[]; modeSwitch: JSX.Element }) {
  const [a, setA] = useState(vers[vers.length - 2]);
  const [b, setB] = useState(vers[vers.length - 1]);
  const [only, setOnly] = useState(false);
  const diff = useMemo(() => diffEbom(ebomAt(data, top, a), ebomAt(data, top, b)), [data, top, a, b]);
  const n = (k: DiffRow['kind']) => diff.filter((x) => x.kind === k).length;
  const shown = only ? diff.filter((x) => x.kind) : diff;
  const info = (v: number) => ebomVersions(data, top).find((r) => Number(r['版']) === v);
  const cell = (x: DiffRow, col: string) => {
    const nv = x.b?.[col]; const ov = x.a?.[col];
    if (x.kind === '変更' && x.changed.includes(col)) return <><span className="was">{String(ov ?? '') || '（なし）'}</span><b>{String(nv ?? '') || '（なし）'}</b></>;
    return String((x.b ?? x.a)?.[col] ?? '');
  };
  return (
    <div>
      <div className="toolbar wrap">
        {modeSwitch}
        <label className="small" htmlFor="diff-a">比べる版</label>
        <select id="diff-a" className="input sm" value={a} onChange={(e) => setA(Number(e.target.value))}>{vers.map((v) => <option key={v} value={v}>版{v}</option>)}</select>
        <span className="small">→</span>
        <select aria-label="新しい版" className="input sm" value={b} onChange={(e) => setB(Number(e.target.value))}>{vers.map((v) => <option key={v} value={v}>版{v}</option>)}</select>
        <label className="small row nowrap"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />変化点だけ</label>
        <span className="grow" />
        <span className="diff-legend"><span><i className="add" />追加 {n('追加')}</span><span><i className="del" />削除 {n('削除')}</span><span><i className="mod" />変更 {n('変更')}</span></span>
      </div>
      <p className="muted small pad">版{a}：{String(info(a)?.['メモ'] ?? '')}（{String(info(a)?.['作成日時'] ?? '')}）　→　版{b}：{String(info(b)?.['メモ'] ?? '')}（{String(info(b)?.['作成日時'] ?? '')}）</p>
      {a === b ? <p className="muted small pad">違う版を選ぶと、変化点が出ます。</p> : (
        <div className="table-wrap bom-wrap">
          <table className="bom diff-table">
            <thead><tr><th>品番</th><th>品名</th><th>員数</th><th>手配区分</th><th>材質</th><th>変化</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.key} className={x.kind === '追加' ? 'diff-add' : x.kind === '削除' ? 'diff-del' : x.kind === '変更' ? 'diff-mod' : ''}>
                  <td><span className="bom-name" style={{ paddingLeft: x.depth * 16 }}><span className="mono">{cell(x, '品番')}</span></span></td>
                  <td className="name-cell">{cell(x, '品名')}</td><td className="mono">{cell(x, '員数')}</td><td>{cell(x, '手配区分')}</td><td>{cell(x, '材質')}</td>
                  <td>{x.kind ? <span className={`diff-kind k-${x.kind}`}>{x.kind}{x.kind === '変更' ? `（${x.changed.join('・')}）` : ''}</span> : ''}</td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={6} className="muted empty">変化点はありません。</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** 右ペイン：選んだ品目の詳細。CADから取り込んだマテリアル情報と3D */
function EbomDetail({ data, row, format, setFormat }: { data: DemoData; row: Row | undefined; format: ViewFormat; setFormat: (f: ViewFormat) => void }) {
  if (!row) return <div className="detail-body"><p className="muted small">左の表で品目を選ぶと、CADから取り込んだマテリアル情報と3D形状がここに出ます。</p></div>;
  const file = String(row['CADファイル'] ?? '');
  const it = file ? cadOf(data, file) ?? undefined : undefined;
  const m = file ? cadMaterial(data, file) : null;
  const buy = purchaseOf(data, row['品番']);
  const fmt = (v: number | null | undefined, unit: string) => (v == null ? '—' : unit === 'g' && v >= 1000 ? `${(v / 1000).toLocaleString('ja-JP', { maximumFractionDigits: 2 })} kg` : `${v.toLocaleString('ja-JP')} ${unit}`);
  return (
    <div className="detail-body">
      <div>
        <b className="break">{row['品名'] || '（品名なし）'}</b>
        <div className="muted small"><span className="mono">{row['品番'] || '品番なし'}</span>・員数 {row['員数']}・{row['手配区分']}{isCommon(it) ? '・共通部品' : ''}</div>
      </div>
      {!m ? <p className="muted small">CADにない手動の品目です。マテリアル情報と3D形状はありません。</p> : (
        <>
          <b className="small">CADから取り込んだ情報</b>
          <div className="kv small">
            <span>CADファイル</span><span className="break mono">{file}</span>
            <span>CAD・版</span><span><CadBadge cad={m.CAD} /> {m.CAD}{m.版 !== '' && m.版 != null ? `・版${m.版}` : ''}</span>
            <span>材質</span><span>{m.材質}</span>
            {m.単位 === '部品' && <><span>密度</span><span>{fmt(m.密度, 'g/cm³')}</span><span>体積</span><span>{fmt(m.体積cm3, 'cm³')}</span></>}
            <span>質量</span><span>{fmt(m.質量g, 'g')}{m.単位 === 'アセンブリ' ? `（子${m.子の数}種の合計）` : ''}</span>
            {m.表面処理 ? <><span>表面処理</span><span>{m.表面処理}</span></> : null}
          </div>
          {buy && <>
            <b className="small">購入品</b>
            <div className="kv small">
              <span>社外品番</span><span className="mono">{buy['社外品番']}</span><span>購入単位・単価</span><span>{buy['購入単位']}・{Number(buy['単価']).toLocaleString('ja-JP')}円</span>
              <span>製造元</span><span>{makerName(data, buy['製造元'])}</span><span>購入元</span><span>{makerName(data, buy['購入元'])}</span>
            </div>
          </>}
          <b className="small">3D</b>
          <div className="bom-viewer">
            <Suspense fallback={<p className="muted small">3Dビューワを読み込んでいます…</p>}>
              <Viewer row={{ ...(it ?? {}), ファイル名: file }} format={format} onFormat={setFormat} />
            </Suspense>
          </div>
        </>
      )}
    </div>
  );
}

/** メンバーと権限（BS04 フォルダ権限の置き換え）。プロジェクトの管理者とシステム管理者が変えられる */
export function MembersEditor({ data, setData, pj, me, toast, hl }: { data: DemoData; setData: (d: DemoData) => void; pj: Row; me: string; toast: (m: string) => void; hl: (t: string) => string }) {
  const members = parseMembers(pj['メンバー']);
  const can = projectPerm(pj, me) === '管理者' || isAdminUser(data, me);
  const others = sheet(data, 'ユーザ').filter((u) => !members.some((m) => m.user === u['ユーザID']) && Number(u['有効']) !== 0);
  const [add, setAdd] = useState('');
  const [perm, setPerm] = useState<Perm>('参照');
  const id = String(pj['プロジェクトID']);
  const save = (list: Member[], msg: string) => { setData(setMembers(data, id, list)); toast(msg); };
  return (
    <div className="detail-body">
      <p className="muted small">アクセス権はプロジェクトに付けます。管理者がメンバーを選び「参照／編集」を付けます。{can ? '' : '（変えられるのはプロジェクトの管理者だけです）'}</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>メンバー</th><th>部門</th><th>権限</th><th /></tr></thead>
          <tbody>
            {members.map((m) => {
              const u = sheet(data, 'ユーザ').find((x) => x['ユーザID'] === m.user);
              return (
                <tr key={m.user}>
                  <td>{u?.['氏名'] ?? m.user}</td><td>{u?.['部門']}</td>
                  <td>{can && m.perm !== '管理者'
                    ? <select className="input sm" aria-label={`${u?.['氏名']}の権限`} value={m.perm} onChange={(e) => save(members.map((x) => (x.user === m.user ? { ...x, perm: e.target.value as Perm } : x)), `${u?.['氏名']}の権限を「${e.target.value}」にしました`)}>{PERMS.filter((p) => p !== '管理者').map((p) => <option key={p}>{p}</option>)}</select>
                    : <span className={m.perm === '管理者' ? 'tag accent' : ''}>{m.perm}</span>}</td>
                  <td className="row-acts">{can && m.perm !== '管理者' && <button type="button" className="btn sm ghost" onClick={() => save(members.filter((x) => x.user !== m.user), `${u?.['氏名']}をメンバーから外しました`)}>外す</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {can && (
        <div className="row wrap">
          <label htmlFor={`add-${id}`} className="small">メンバーを追加</label>
          <select id={`add-${id}`} className={`input sm ${hl('member-add')}`} value={add} onChange={(e) => setAdd(e.target.value)}>
            <option value="">ユーザを選ぶ</option>
            {others.map((u) => <option key={String(u['ユーザID'])} value={String(u['ユーザID'])}>{u['氏名']}（{u['部門']}）</option>)}
          </select>
          <select className="input sm" aria-label="追加するメンバーの権限" value={perm} onChange={(e) => setPerm(e.target.value as Perm)}><option>参照</option><option>編集</option></select>
          <button type="button" className={`btn sm primary ${hl('member-add')}`} disabled={!add} onClick={() => { save([...members, { user: add, perm }], `${userName(data, add)}を「${perm}」で追加しました`); setAdd(''); }}>追加</button>
        </div>
      )}
      <p className="muted small">更新 {now().slice(0, 10)}・プロジェクトID <span className="mono">{id}</span></p>
    </div>
  );
}

/** 管理者メニュー「メンバーと権限」：すべてのプロジェクトから選んで直す */
export function ProjectMembers(props: PageProps) {
  const { data, me } = props;
  const list = visibleProjects(data, me.userId);
  const [id, setId] = useState(String(list.find((p) => p['プロジェクトID'] === 'P-0002')?.['プロジェクトID'] ?? list[0]?.['プロジェクトID'] ?? ''));
  const pj = projectOf(data, id);
  return (
    <div className="page">
      <div className="page-title"><h1>メンバーと権限</h1><span className="muted">プロジェクトごとのメンバーと「参照／編集」。フォルダ権限に代わる画面です</span></div>
      <section className="panel form-panel">
        <div className="row wrap">
          <div className="field">
            <label htmlFor="pm-pj">プロジェクト</label>
            <select id="pm-pj" className="input" value={id} onChange={(e) => setId(e.target.value)}>
              {list.map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}（{p['機種']}）</option>)}
            </select>
          </div>
          {pj && <span className="muted small">管理者 {userName(data, String(pj['管理者']))}・{pj['開始']} 〜 {pj['終了']}</span>}
        </div>
      </section>
      {pj && <section className="panel"><MembersEditor data={data} setData={props.setData} pj={pj} me={me.userId} toast={props.toast} hl={props.hl} /></section>}
    </div>
  );
}
