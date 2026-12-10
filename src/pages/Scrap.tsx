// スクラップ（設計書 v0.9・F14）：メールやWebの記事を Google Keep のように気軽に集め、あとで整理する
import { useMemo, useState } from 'react';
import { Row } from '../data';
import { Icon } from '../Icon';
import { openNoteLater, takePendingScrap } from '../nav';
import { BackToProject, useReturnProject } from './BackToProject';
import {
  addScrap, noteAccess, parsePaste, removeRows, SAMPLE_URL, scrapTags, scrapToNote, sheet, now, updateRow, userName, visibleProjects, projectName,
} from '../store';
import { COLORS, ShareDialog } from './Note';
import { PageProps } from './types';

const SAMPLE_MAIL = '件名: 【試作】FS-750 アウターチューブ 切削サンプル納期のご連絡\n差出人: 試作課（架空精機）\nお世話になっております。ご依頼の切削サンプルは12月18日に出荷予定です。\n表面処理は前回と同じ硬質アルマイトで進めます。';

export default function Scrap({ data, setData, me, toast, go }: PageProps) {
  const ret = useReturnProject();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [edit, setEdit] = useState<string>(takePendingScrap);
  const [share, setShare] = useState('');

  const visible = sheet(data, 'スクラップ').filter((s) => noteAccess(s, me.userId));
  const tags = [...new Set(visible.flatMap((s) => scrapTags(s)))].sort();
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return visible
      .filter((s) => (Number(s['アーカイブ']) === 1) === showArchive)
      .filter((s) => !tag || scrapTags(s).includes(tag))
      .filter((s) => !k || `${s['タイトル']} ${s['要約']} ${s['メモ']} ${s['サイト']} ${s['出どころ']}`.toLowerCase().includes(k))
      .sort((a, b) => Number(b['ピン']) - Number(a['ピン']) || String(b['作成日時']).localeCompare(String(a['作成日時'])));
  }, [visible, q, tag, showArchive]);

  const set = (id: string, patch: Row) => setData(updateRow(data, 'スクラップ', (r) => r['スクラップID'] === id, { ...patch, 更新日時: now() }));
  const add = () => {
    if (!text.trim()) return;
    const draft = parsePaste(text);
    const r = addScrap(data, draft, me.userId);
    setData(r.data); setText('');
    toast(draft.種類 === 'URL' ? (draft.要約 ? 'URLからタイトルと要約を取ってスクラップしました' : 'URLをスクラップしました（このデモでは見本のURLだけ要約が入ります）') : '本文をスクラップしました');
  };
  const cur = visible.find((s) => s['スクラップID'] === edit);
  const shareRow = visible.find((s) => s['スクラップID'] === share);

  return (
    <div className="page note-page scrap-page">
      <div className="page-title"><BackToProject ret={ret} data={data} go={go} /><h1>スクラップ</h1><span className="muted">メールやWebの記事を、とりあえず集めておく場所です。あとでタグや色で整理したり、noteにしたりできます</span></div>

      <section className="panel scrap-input">
        <label htmlFor="scrap-text" className="sr-only">URLか本文を貼る</label>
        <textarea id="scrap-text" className="input" rows={text.includes('\n') ? 4 : 2} placeholder="URLか、メールなどの本文を貼り付け" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add(); }} />
        <div className="row">
          <span className="muted small">見本：</span>
          <button type="button" className="btn sm ghost" onClick={() => setText(SAMPLE_URL)}>記事のURL</button>
          <button type="button" className="btn sm ghost" onClick={() => setText(SAMPLE_MAIL)}>メールの本文</button>
          <span className="grow" />
          <span className="muted small">Ctrl+Enterでも追加</span>
          <button type="button" className="btn primary" disabled={!text.trim()} onClick={add}>スクラップ</button>
        </div>
      </section>

      <div className="toolbar">
        <label htmlFor="sq" className="sr-only">スクラップを絞り込む</label>
        <input id="sq" className="input sm" placeholder="語句で絞り込み" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="radiogroup" aria-label="タグ">
          <button type="button" role="radio" aria-checked={!tag} className={`chip-btn${!tag ? ' on' : ''}`} onClick={() => setTag('')}>すべて</button>
          {tags.map((t) => <button key={t} type="button" role="radio" aria-checked={tag === t} className={`chip-btn${tag === t ? ' on' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}
        </div>
        <span className="grow" />
        <label className="inline"><input type="checkbox" checked={showArchive} onChange={(e) => setShowArchive(e.target.checked)} />アーカイブを見る</label>
      </div>

      <div className="note-cards scrap-cards">
        {shown.length === 0 && <p className="muted">{showArchive ? 'アーカイブしたスクラップはありません。' : 'スクラップはまだありません。上の欄にURLか本文を貼ってください。'}</p>}
        {shown.map((s) => {
          const id = String(s['スクラップID']);
          const acc = noteAccess(s, me.userId);
          const can = acc === 'owner' || acc === '編集';
          return (
            <article key={id} className={`note-card scrap-card c-${s['色'] || 'none'}`}>
              <button type="button" className="sc-open" onClick={() => setEdit(id)} aria-label={`${s['タイトル']}を開く`}>
                <span className="nc-top"><span className="tag">{s['種類'] === 'URL' ? 'Web' : s['種類'] === 'Teams' ? 'Teams' : '本文'}</span><b className="ellipsis">{s['タイトル'] || '無題'}</b>{Number(s['ピン']) === 1 && <span aria-label="ピン留め">📌</span>}</span>
                <span className="muted small ellipsis">{s['サイト'] || s['出どころ'] || ''}</span>
                <span className="nc-body">{s['要約'] || (s['URL'] ? String(s['URL']) : '')}</span>
                {s['メモ'] ? <span className="sc-memo small">✎ {s['メモ']}</span> : null}
              </button>
              <span className="sc-tags">{scrapTags(s).map((t) => <span key={t} className="tag">#{t}</span>)}{s['プロジェクト'] ? <span className="tag accent">{projectName(data, s['プロジェクト'])}</span> : null}{s['変換note'] ? <span className="tag">note済</span> : null}</span>
              <span className="nc-foot muted small">
                <span>{acc === 'owner' ? '' : `${userName(data, String(s['作成者']))}から共有・`}{String(s['作成日時']).slice(5, 16)}</span>
                <span className="grow" />
                {can && <button type="button" className={`icon-btn${Number(s['ピン']) === 1 ? '' : ' faint'}`} title={Number(s['ピン']) === 1 ? 'ピンを外す' : 'ピン留め'} aria-label={Number(s['ピン']) === 1 ? 'ピンを外す' : 'ピン留め'} onClick={() => set(id, { ピン: Number(s['ピン']) === 1 ? 0 : 1 })}>📌</button>}
                {can && <button type="button" className="icon-btn" title={Number(s['アーカイブ']) === 1 ? 'アーカイブから戻す' : 'アーカイブ'} aria-label={Number(s['アーカイブ']) === 1 ? 'アーカイブから戻す' : 'アーカイブ'} onClick={() => { set(id, { アーカイブ: Number(s['アーカイブ']) === 1 ? 0 : 1 }); toast(Number(s['アーカイブ']) === 1 ? 'アーカイブから戻しました' : 'アーカイブしました'); }}><Icon name="layers" size={14} /></button>}
              </span>
            </article>
          );
        })}
      </div>

      {cur && <EditDialog row={cur} {...{ data, setData, me, toast, go }} onClose={() => setEdit('')} onShare={() => setShare(String(cur['スクラップID']))} />}
      {shareRow && <ShareDialog data={data} page={shareRow} me={me.userId} onClose={() => setShare('')} onSave={(v) => { set(String(shareRow['スクラップID']), { 共有: v }); setShare(''); toast(v ? '共有を更新しました' : '自分だけのスクラップにしました'); }} />}
    </div>
  );
}

function EditDialog({ row, data, setData, me, toast, go, onClose, onShare }: Pick<PageProps, 'data' | 'setData' | 'me' | 'toast' | 'go'> & { row: Row; onClose: () => void; onShare: () => void }) {
  const id = String(row['スクラップID']);
  const acc = noteAccess(row, me.userId);
  const owner = acc === 'owner';
  const can = owner || acc === '編集';
  const [f, setF] = useState({ タイトル: String(row['タイトル'] ?? ''), メモ: String(row['メモ'] ?? ''), タグ: String(row['タグ'] ?? ''), 色: String(row['色'] ?? ''), プロジェクト: String(row['プロジェクト'] ?? '') });
  const projects = visibleProjects(data, me.userId);
  const save = () => { setData(updateRow(data, 'スクラップ', (r) => r['スクラップID'] === id, { ...f, タグ: f.タグ.split(/[,、\s]+/).filter(Boolean).join(','), 更新日時: now() })); toast('スクラップを保存しました'); onClose(); };
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="scrap-edit-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2 id="scrap-edit-title">スクラップ</h2></div>
        <div className="modal-body">
          <div className="field"><label htmlFor="se-title">タイトル</label><input id="se-title" className="input" value={f.タイトル} disabled={!can} onChange={(e) => setF({ ...f, タイトル: e.target.value })} /></div>
          <div className="scrap-src">
            {row['URL'] ? <a href={String(row['URL'])} target="_blank" rel="noreferrer noopener" className="link">{row['サイト'] || row['URL']} ↗</a> : null}
            {row['出どころ'] ? <span className="muted small">{row['出どころ']}</span> : null}
            <p className="scrap-body">{row['要約'] || <span className="muted">（要約なし）</span>}</p>
          </div>
          <div className="field"><label htmlFor="se-memo">メモ</label><textarea id="se-memo" className="input" rows={2} value={f.メモ} disabled={!can} onChange={(e) => setF({ ...f, メモ: e.target.value })} placeholder="あとで見返すときのひとこと" /></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="se-tags">タグ（カンマ区切り）</label><input id="se-tags" className="input" value={f.タグ} disabled={!can} onChange={(e) => setF({ ...f, タグ: e.target.value })} placeholder="例：軽量化,フォーク" /></div>
            <div className="field"><label htmlFor="se-pj">プロジェクト</label>
              <select id="se-pj" className="input" value={f.プロジェクト} disabled={!can} onChange={(e) => setF({ ...f, プロジェクト: e.target.value })}>
                <option value="">紐づけない</option>
                {projects.map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}</option>)}
              </select>
            </div>
          </div>
          <div className="row" role="radiogroup" aria-label="色">
            <span className="small">色</span>
            {COLORS.map((c) => <button key={c.id} type="button" role="radio" aria-checked={f.色 === c.id} aria-label={c.label} title={c.label} disabled={!can} className={`swatch c-${c.id || 'none'}${f.色 === c.id ? ' on' : ''}`} onClick={() => setF({ ...f, 色: c.id })} />)}
          </div>
          <div className="row wrap">
            {row['変換note']
              ? <button type="button" className="btn sm" onClick={() => { openNoteLater(String(row['変換note'])); go('note'); }}><Icon name="note" size={14} />作ったnoteを開く</button>
              : <button type="button" className="btn sm" onClick={() => { const r = scrapToNote(data, id, me.userId); setData(r.data); toast('noteにしました。スクラップは残しています'); onClose(); openNoteLater(r.noteId); go('note'); }}><Icon name="note" size={14} />noteにする</button>}
            {owner && <button type="button" className="btn sm" onClick={onShare}><Icon name="users" size={14} />共有{row['共有'] ? `（${String(row['共有']).split(',').length}人）` : ''}</button>}
            <span className="grow" />
            {owner && <button type="button" className="btn sm ghost" onClick={() => { setData(removeRows(data, 'スクラップ', (r) => r['スクラップID'] === id)); toast('スクラップを削除しました'); onClose(); }}>削除</button>}
          </div>
          {!owner && <p className="muted small">{userName(data, String(row['作成者']))}から「{acc}」で共有されたスクラップです。</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>閉じる</button>
          {can && <button type="button" className="btn primary" onClick={save}>保存</button>}
        </div>
      </div>
    </div>
  );
}
