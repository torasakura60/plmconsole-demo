// note：Notion風のページ（階層・テンプレート・共有・コメント）＋Keep式のピン・色・アーカイブ
import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Row } from '../data';
import { addRow, cadOf, formatShare, isCommon, projectName, visibleProjects, newNoteId, noteAccess, noteDescendants, now, parseShare, removeRows, sheet, updateRow, userName } from '../store';
import { clearPendingNote, peekPendingNote } from '../nav';
import { BackToProject, useReturnProject } from './BackToProject';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

const Editor = lazy(() => import('../note/Editor'));

export const COLORS: { id: string; label: string }[] = [
  { id: '', label: 'なし' }, { id: 'yellow', label: '黄' }, { id: 'blue', label: '青' }, { id: 'green', label: '緑' }, { id: 'pink', label: '桃' }, { id: 'gray', label: '灰' },
];

const TEMPLATES: { id: string; title: string; note: string; html: string }[] = [
  { id: 'blank', title: '白紙', note: '何も入っていないページ', html: '' },
  { id: 'memo', title: '設計メモ', note: '目的・検討メモ・やること', html: '<h2>目的</h2><p></p><h2>検討メモ</h2><ul><li><p></p></li></ul><h2>やること</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>' },
  { id: 'dr', title: 'DR議事録', note: '出席者・決定事項・宿題', html: '<h2>出席者</h2><p></p><h2>決定事項</h2><ol><li><p></p></li></ol><h2>宿題</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>' },
  { id: 'issue', title: '課題表', note: 'No・課題・担当・期限・状態の表', html: '<table><tbody><tr><th><p>No</p></th><th><p>課題</p></th><th><p>担当</p></th><th><p>期限</p></th><th><p>状態</p></th></tr><tr><td><p>1</p></td><td><p></p></td><td><p></p></td><td><p></p></td><td><p>未着手</p></td></tr><tr><td><p>2</p></td><td><p></p></td><td><p></p></td><td><p></p></td><td><p>未着手</p></td></tr></tbody></table>' },
];

const snippet = (html: unknown) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

export default function Note({ data, setData, me, toast, go, hl }: PageProps) {
  const ret = useReturnProject();
  const [sel, setSel] = useState(peekPendingNote);
  useEffect(clearPendingNote, []);
  const [archive, setArchive] = useState(false);
  const [q, setQ] = useState('');
  const [tpl, setTpl] = useState<{ parent: string } | null>(null);
  const [share, setShare] = useState(false);
  const [cadInfo, setCadInfo] = useState('');
  const [comment, setComment] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const all = sheet(data, 'ノート');
  const visible = all.filter((n) => noteAccess(n, me.userId));
  const ids = new Set(visible.map((n) => String(n['ページID'])));
  const page = visible.find((n) => n['ページID'] === sel);
  const access = page ? noteAccess(page, me.userId) : null;
  const canEdit = access === 'owner' || access === '編集';
  const myName = me.person;
  const mentioned = (id: unknown) => sheet(data, 'コメント').some((c) => c['ページID'] === id && String(c['本文']).includes(`@${myName}`));
  const kq = q.trim();
  const hit = (n: Row) => !kq || `${n['タイトル']} ${snippet(n['本文'])}`.includes(kq);

  const set = (id: string, patch: Row) => setData(updateRow(data, 'ノート', (r) => r['ページID'] === id, { ...patch, 更新日時: now() }));
  const create = (parent: string, t: typeof TEMPLATES[number]) => {
    const id = newNoteId(data);
    setData(addRow(data, 'ノート', { ページID: id, プロジェクト: all.find((n) => n['ページID'] === parent)?.['プロジェクト'] ?? '', 親ID: parent, タイトル: t.id === 'blank' ? '無題' : t.title, 本文: t.html, 作成者: me.userId, 作成日時: now(), 更新日時: now(), ピン: 0, 色: '', アーカイブ: 0, 紐づけCAD: '', 共有: '' }));
    setSel(id); setTpl(null);
    toast(`「${t.title}」のテンプレートでページを作りました`);
  };

  // 左の木：自分のページは階層で、共有されたページは親が見えないものを最上位に
  const roots = (owner: boolean) => visible.filter((n) => Number(n['アーカイブ']) !== 1 && (n['作成者'] === me.userId) === owner && (!n['親ID'] || !ids.has(String(n['親ID']))));
  const kids = (id: string) => visible.filter((n) => n['親ID'] === id && Number(n['アーカイブ']) !== 1);
  const tree = (n: Row, depth: number): JSX.Element => {
    const id = String(n['ページID']);
    const ch = kids(id);
    const open = !collapsed.has(id);
    return (
      <Fragment key={id}>
        <li className={`tree-item${sel === id ? ' sel' : ''}`} style={{ paddingLeft: 6 + depth * 14 }}>
          {ch.length ? (
            <button type="button" className="twist" aria-label={open ? '子ページをたたむ' : '子ページを開く'} aria-expanded={open} onClick={() => { const s = new Set(collapsed); if (open) s.add(id); else s.delete(id); setCollapsed(s); }}>{open ? '▾' : '▸'}</button>
          ) : <span className="twist" />}
          <button type="button" className="tree-title" onClick={() => setSel(id)}>
            <span className={`dot c-${n['色'] || 'none'}`} />
            <span className="ellipsis">{n['タイトル'] || '無題'}</span>
            {Number(n['ピン']) === 1 && <span className="pin" aria-label="ピン留め">📌</span>}
            {mentioned(id) && <span className="badge" title="あなたへのメンションがあります">@</span>}
          </button>
        </li>
        {open && ch.map((c) => tree(c, depth + 1))}
      </Fragment>
    );
  };

  const cards = useMemo(() => visible.filter((n) => (Number(n['アーカイブ']) === 1) === archive && hit(n))
    .sort((a, b) => Number(b['ピン']) - Number(a['ピン']) || String(b['更新日時']).localeCompare(String(a['更新日時']))), [visible, archive, kq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page note-page">
      <div className="page-title"><BackToProject ret={ret} data={data} go={go} /><h1>note</h1><span className="muted">設計のメモや議事録を書いて、CADデータに紐づけ、チームで共有します</span></div>
      <div className="split note-split">
        <aside className="panel note-side" aria-label="ページ">
          <div className="note-side-head">
            <input className="input sm" placeholder="ページを探す" aria-label="ページを探す" value={q} onChange={(e) => { setQ(e.target.value); setSel(''); }} />
            <button type="button" className="btn sm primary" onClick={() => setTpl({ parent: '' })}>＋ 新しいページ</button>
          </div>
          <button type="button" className={`tree-all${!sel && !archive ? ' sel' : ''}`} onClick={() => { setSel(''); setArchive(false); }}>すべてのページ（カード）</button>
          <b className="tree-head">自分のページ</b>
          <ul className="tree">{roots(true).map((n) => tree(n, 0))}</ul>
          <b className="tree-head">共有されたページ</b>
          <ul className="tree">{roots(false).length ? roots(false).map((n) => tree(n, 0)) : <li className="muted small pad-s">まだありません</li>}</ul>
          <button type="button" className={`tree-all${archive && !sel ? ' sel' : ''}`} onClick={() => { setSel(''); setArchive(true); }}>アーカイブ（{visible.filter((n) => Number(n['アーカイブ']) === 1).length}）</button>
        </aside>

        <section className="panel note-main" aria-label={page ? 'ページ' : 'ページの一覧'}>
          {!page ? (
            <div className="cards-wrap">
              <div className="panel-head"><b>{archive ? 'アーカイブ' : 'すべてのページ'}</b><span className="muted small">ピン留めが上、新しい順。{kq ? `「${kq}」で絞り込み中` : ''}</span></div>
              <div className="note-cards">
                {cards.length === 0 && <p className="muted pad">{archive ? 'アーカイブしたページはありません。' : 'ページが見つかりません。'}</p>}
                {cards.map((n) => (
                  <button type="button" key={String(n['ページID'])} className={`note-card c-${n['色'] || 'none'}`} onClick={() => setSel(String(n['ページID']))}>
                    <span className="nc-top"><b className="ellipsis">{n['タイトル'] || '無題'}</b>{Number(n['ピン']) === 1 && <span aria-label="ピン留め">📌</span>}</span>
                    <span className="nc-body">{snippet(n['本文']) || '（本文なし）'}</span>
                    <span className="nc-foot muted small">
                      {n['作成者'] === me.userId ? '自分' : userName(data, String(n['作成者']))}・{String(n['更新日時']).slice(5)}
                      {parseShare(n['共有']).length > 0 && <span> ・共有 {parseShare(n['共有']).length}人</span>}
                      {String(n['紐づけCAD']) && <span> ・CAD {String(n['紐づけCAD']).split(',').length}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className={`note-page-body c-${page['色'] || 'none'}`}>
              <div className="note-actions">
                <span className="crumbs muted small">
                  {ancestry(visible, page).map((a) => (
                    <Fragment key={String(a['ページID'])}><button type="button" className="link" onClick={() => setSel(String(a['ページID']))}>{a['タイトル']}</button> / </Fragment>
                  ))}
                  <span>{page['タイトル']}</span>
                </span>
                <span className="grow" />
                <span className={`perm-chip ${canEdit ? 'edit' : ''}`}>{access === 'owner' ? '自分のページ' : `${userName(data, String(page['作成者']))}から共有・${access}`}</span>
                {canEdit && <button type="button" className="btn sm" onClick={() => setTpl({ parent: String(page['ページID']) })}>＋ 子ページ</button>}
                <button type="button" className="btn sm" aria-pressed={Number(page['ピン']) === 1} onClick={() => set(String(page['ページID']), { ピン: Number(page['ピン']) === 1 ? 0 : 1 })}>{Number(page['ピン']) === 1 ? 'ピンを外す' : 'ピン留め'}</button>
                {access === 'owner' && <button type="button" className="btn sm" onClick={() => setShare(true)}>共有</button>}
                {access === 'owner' && (
                  <button type="button" className="btn sm" onClick={() => {
                    const on = Number(page['アーカイブ']) === 1;
                    set(String(page['ページID']), { アーカイブ: on ? 0 : 1 });
                    toast(on ? 'アーカイブから戻しました' : 'アーカイブしました。左下の「アーカイブ」から見られます');
                  }}>{Number(page['アーカイブ']) === 1 ? 'アーカイブから戻す' : 'アーカイブ'}</button>
                )}
                {access === 'owner' && (
                  <button type="button" className="btn sm ghost" onClick={() => {
                    const del = new Set(noteDescendants(data, String(page['ページID'])));
                    let d = removeRows(data, 'ノート', (r) => del.has(String(r['ページID'])));
                    d = removeRows(d, 'コメント', (r) => del.has(String(r['ページID'])));
                    setData(d); setSel('');
                    toast(del.size > 1 ? `ページと子ページ${del.size - 1}件を削除しました` : 'ページを削除しました');
                  }}>削除</button>
                )}
              </div>
              <div className="note-color row">
                <span className="muted small">色</span>
                {COLORS.map((c) => (
                  <button key={c.id} type="button" className={`swatch c-${c.id || 'none'}${String(page['色'] ?? '') === c.id ? ' on' : ''}`} aria-label={`色：${c.label}`} aria-pressed={String(page['色'] ?? '') === c.id} onClick={() => set(String(page['ページID']), { 色: c.id })} />
                ))}
                <span className="grow" />
                <span className="muted small">作成 {userName(data, String(page['作成者']))}・更新 <span className="mono">{page['更新日時']}</span></span>
              </div>
              <input className="note-title" aria-label="ページのタイトル" value={String(page['タイトル'] ?? '')} readOnly={!canEdit} onChange={(e) => set(String(page['ページID']), { タイトル: e.target.value })} />

              <div className="cad-links">
                <span className="muted small">プロジェクト</span>
                {canEdit ? (
                  <select className="input sm" aria-label="プロジェクトに紐づける" value={String(page['プロジェクト'] ?? '')} onChange={(e) => {
                    set(String(page['ページID']), { プロジェクト: e.target.value });
                    toast(e.target.value ? `「${projectName(data, e.target.value)}」に紐づけました` : 'プロジェクトとの紐づけを外しました');
                  }}>
                    <option value="">（なし）</option>
                    {visibleProjects(data, me.userId).map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}</option>)}
                  </select>
                ) : <span className="small">{projectName(data, page['プロジェクト']) || '—'}</span>}
              </div>
              <div className="cad-links">
                <span className="muted small">紐づけたCADデータ</span>
                {String(page['紐づけCAD'] || '').split(',').filter(Boolean).map((f) => (
                  <span key={f} className="cad-chip">
                    <button type="button" className="link" onClick={() => setCadInfo(f)}><CadBadge cad={cadOf(data, f)?.['CAD'] ?? f.split('.').pop()} />{f}</button>
                    {canEdit && <button type="button" className="x" aria-label={`${f}の紐づけを外す`} onClick={() => set(String(page['ページID']), { 紐づけCAD: String(page['紐づけCAD']).split(',').filter((x) => x && x !== f).join(',') })}>×</button>}
                  </span>
                ))}
                {canEdit && (
                  <select className={`input sm ${hl('note-cad')}`} aria-label="CADデータを紐づける" value="" onChange={(e) => {
                    const f = e.target.value; if (!f) return;
                    const cur = String(page['紐づけCAD'] || '').split(',').filter(Boolean);
                    set(String(page['ページID']), { 紐づけCAD: [...cur, f].join(',') }); toast(`${f} を紐づけました`);
                  }}>
                    <option value="">＋ 紐づける</option>
                    {/* noteがプロジェクトに紐づいていれば、そのプロジェクトのCADデータを先に出す */}
                    {[...sheet(data, 'CADデータ').filter((c) => page['プロジェクト'] && c['プロジェクト'] === page['プロジェクト']), ...sheet(data, 'CADデータ').filter((c) => !page['プロジェクト'] || c['プロジェクト'] !== page['プロジェクト'])].filter((c) => !String(page['紐づけCAD'] || '').split(',').includes(String(c['ファイル名']))).slice(0, 200).map((c) => <option key={String(c['ファイル名'])} value={String(c['ファイル名'])}>{c['ファイル名']}（{c['品名']}）</option>)}
                  </select>
                )}
              </div>
              {cadInfo && <CadPopover data={data} file={cadInfo} onClose={() => setCadInfo('')} />}

              <Suspense fallback={<div className="muted pad">エディタを読み込んでいます…</div>}>
                <Editor key={String(page['ページID']) + (canEdit ? 'e' : 'r')} html={String(page['本文'] ?? '')} editable={canEdit}
                  cadFiles={sheet(data, 'CADデータ').map((c) => String(c['ファイル名'])).slice(0, 200)}
                  onChange={(html) => set(String(page['ページID']), { 本文: html })} onCadClick={setCadInfo} toast={toast} />
              </Suspense>
              {!canEdit && <p className="muted small pad">参照のみで共有されているため、書き換えはできません。コメントは書けます。</p>}

              <section className="comments" aria-label="コメント">
                <b>コメント</b>
                {sheet(data, 'コメント').filter((c) => c['ページID'] === page['ページID']).map((c, i) => (
                  <div key={i} className="comment">
                    <span className="small"><b>{userName(data, String(c['投稿者']))}</b> <span className="muted mono">{c['日時']}</span></span>
                    <span>{renderMentions(String(c['本文']), myName)}</span>
                  </div>
                ))}
                <textarea className="input" rows={2} aria-label="コメントを書く" placeholder="コメントを書く（@で相手に知らせる）" value={comment} onChange={(e) => setComment(e.target.value)} />
                <div className="row">
                  <span className="muted small">メンション：</span>
                  {sheet(data, 'ユーザ').filter((u) => u['ユーザID'] !== me.userId).map((u) => (
                    <button key={String(u['ユーザID'])} type="button" className="mention-chip" onClick={() => setComment(`${comment}${comment && !comment.endsWith(' ') ? ' ' : ''}@${u['氏名']} `)}>@{u['氏名']}</button>
                  ))}
                  <span className="grow" />
                  <button type="button" className="btn sm primary" disabled={!comment.trim()} onClick={() => {
                    setData(addRow(data, 'コメント', { ページID: page['ページID'], 投稿者: me.userId, 本文: comment.trim(), 日時: now() }));
                    const names = sheet(data, 'ユーザ').filter((u) => comment.includes(`@${u['氏名']}`)).map((u) => u['氏名']);
                    toast(names.length ? `${names.join('・')} に知らせました` : 'コメントしました');
                    setComment('');
                  }}>コメントする</button>
                </div>
              </section>
            </div>
          )}
        </section>
      </div>

      {tpl && (
        <div className="modal-back" role="presentation" onClick={() => setTpl(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="テンプレートを選ぶ" onClick={(e) => e.stopPropagation()}>
            <h2>テンプレートを選ぶ</h2>
            <p className="muted small">{tpl.parent ? `「${all.find((n) => n['ページID'] === tpl.parent)?.['タイトル']}」の下に作ります` : '最上位に作ります'}</p>
            <div className="tpl-grid">
              {TEMPLATES.map((t) => (
                <button key={t.id} type="button" className="tpl" onClick={() => create(tpl.parent, t)}><b>{t.title}</b><span className="muted small">{t.note}</span></button>
              ))}
            </div>
            <div className="row end"><button type="button" className="btn" onClick={() => setTpl(null)}>やめる</button></div>
          </div>
        </div>
      )}
      {share && page && <ShareDialog data={data} page={page} me={me.userId} onClose={() => setShare(false)}
        onSave={(v) => { set(String(page['ページID']), { 共有: v }); setShare(false); toast(v ? '共有先を更新しました' : '共有をやめました'); }} />}
    </div>
  );
}

function ancestry(visible: Row[], page: Row) {
  const out: Row[] = [];
  let p = visible.find((n) => n['ページID'] === page['親ID']);
  for (let g = 0; p && g < 20; g++) { out.unshift(p); p = visible.find((n) => n['ページID'] === p!['親ID']); }
  return out;
}

function renderMentions(text: string, me: string) {
  return text.split(/(@\S+ \S+|@\S+)/g).map((t, i) => t.startsWith('@') ? <mark key={i} className={t === `@${me}` ? 'mention me' : 'mention'}>{t}</mark> : <Fragment key={i}>{t}</Fragment>);
}

function CadPopover({ data, file, onClose }: { data: PageProps['data']; file: string; onClose: () => void }) {
  const c = cadOf(data, file);
  return (
    <div className="cad-pop" role="dialog" aria-label={`${file} の情報`}>
      <div className="row"><b className="break">{file}</b><span className="grow" /><button type="button" className="btn sm ghost" onClick={onClose}>閉じる</button></div>
      {c ? (
        <div className="kv small">
          <span>品名</span><span>{c['品名']}</span><span>品番</span><span>{c['品番']}</span><span>版</span><span>{c['版']}</span>
          <span>状態</span><span><StatusPill s={c['状態']} /></span><span>プロジェクト</span><span>{isCommon(c) ? '共通部品' : projectName(data, c['プロジェクト']) || '—'}</span>
        </div>
      ) : <p className="muted small">まだPDMに登録されていません（一般ユーザーのシナリオで登録すると、ここに版や状態が出ます）。</p>}
    </div>
  );
}

export function ShareDialog({ data, page, me, onClose, onSave }: { data: PageProps['data']; page: Row; me: string; onClose: () => void; onSave: (v: string) => void }) {
  const [list, setList] = useState(parseShare(page['共有']));
  const users = sheet(data, 'ユーザ').filter((u) => u['ユーザID'] !== me);
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="共有" onClick={(e) => e.stopPropagation()}>
        <h2>「{page['タイトル']}」を共有</h2>
        <p className="muted small">共有する人を選び、参照か編集かを決めます（Keepのように、持ち主が共有先を選びます）。子ページには引き継ぎません。</p>
        <div className="share-list">
          {users.map((u) => {
            const id = String(u['ユーザID']);
            const cur = list.find((x) => x.user === id);
            return (
              <div key={id} className="share-row">
                <label className="inline"><input type="checkbox" checked={!!cur} onChange={(e) => setList(e.target.checked ? [...list, { user: id, perm: '参照' }] : list.filter((x) => x.user !== id))} />{u['氏名']}<span className="muted small">・{u['部門']}</span></label>
                <span className="grow" />
                <select className="input sm" aria-label={`${u['氏名']}の権限`} disabled={!cur} value={cur?.perm ?? '参照'} onChange={(e) => setList(list.map((x) => (x.user === id ? { ...x, perm: e.target.value as '参照' | '編集' } : x)))}>
                  <option>参照</option><option>編集</option>
                </select>
              </div>
            );
          })}
        </div>
        <div className="row end">
          <button type="button" className="btn" onClick={onClose}>やめる</button>
          <button type="button" className="btn primary" onClick={() => onSave(formatShare(list))}>保存</button>
        </div>
      </div>
    </div>
  );
}
