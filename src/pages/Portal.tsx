// ポータル（設計書 v0.9 → v1.1）：自分の仕事（カンバン）・承認依頼・note（最近／お気に入り＝ピン）・スクラップ
import { DemoData, Row } from '../data';
import { openNoteLater, openScrapLater } from '../nav';
import { cadOf, currentApprovers, noteAccess, requestSteps, sheet, userName } from '../store';
import { PageProps } from './types';
import { canOpen } from '../scenarios';
import { MyWork } from './Kanban';

const recent = (rows: Row[], key: string) => rows.slice().sort((a, b) => String(b[key]).localeCompare(String(a[key])));

export default function Portal(props: PageProps) {
  const { data, me, go } = props;
  const reqs = sheet(data, '承認依頼');
  const waiting = reqs.filter((r) => currentApprovers(data, r).includes(me.userId));
  const mine = recent(reqs.filter((r) => r['依頼者'] === me.userId), '依頼日時').slice(0, 5);
  const notes = sheet(data, 'ノート').filter((n) => noteAccess(n, me.userId) && Number(n['アーカイブ']) !== 1);
  const favs = notes.filter((n) => Number(n['ピン']) === 1);
  const recentNotes = recent(notes, '更新日時').slice(0, 5);
  const scraps = sheet(data, 'スクラップ').filter((s) => noteAccess(s, me.userId) && Number(s['アーカイブ']) !== 1)
    .sort((a, b) => Number(b['ピン']) - Number(a['ピン']) || String(b['作成日時']).localeCompare(String(a['作成日時']))).slice(0, 6);
  const hasInbox = canOpen(me, 'inbox');
  const hasRequest = canOpen(me, 'inbox');
  const openNote = (id: unknown) => { openNoteLater(String(id)); go('note'); };
  // 試作管理係・試験部には note とスクラップを出さない（v1.1）
  const hasNote = canOpen(me, 'note');
  const hasScrap = canOpen(me, 'scrap');

  return (
    <div className="page">
      <div className="page-title"><h1>ポータル</h1><span className="muted">{me.person}さんの{hasNote ? '仕事・承認依頼・note・スクラップ' : '仕事・承認依頼'}</span></div>
      <MyWork {...props} />
      <div className="portal-grid">
        <section className="panel">
          <div className="panel-head"><b>承認依頼</b><span className="grow" />{hasInbox && <button type="button" className="btn sm ghost" onClick={() => go('inbox')}>承認へ</button>}</div>
          <div className="detail-body">
            <b className="small">自分の承認待ち <span className="count-badge">{waiting.length}</span></b>
            {waiting.length === 0 ? <p className="muted small">あなたの番の依頼はありません。</p>
              : waiting.slice(0, 5).map((r) => <ReqLine key={String(r['依頼ID'])} data={data} r={r} onClick={hasInbox ? () => go('inbox') : undefined} />)}
            <b className="small">自分が出した依頼</b>
            {mine.length === 0 ? <p className="muted small">まだ依頼を出していません。</p>
              : mine.map((r) => <ReqLine key={String(r['依頼ID'])} data={data} r={r} onClick={hasRequest ? () => go('inbox') : undefined} />)}
          </div>
        </section>

        {hasNote && (
        <section className="panel">
          <div className="panel-head"><b>note</b><span className="grow" /><button type="button" className="btn sm ghost" onClick={() => go('note')}>noteへ</button></div>
          <div className="detail-body">
            <b className="small">お気に入り（📌ピン）</b>
            {favs.length === 0 ? <p className="muted small">noteでピン留めしたページがここに出ます。</p>
              : favs.map((n) => <button key={String(n['ページID'])} type="button" className="pick" onClick={() => openNote(n['ページID'])}><span className="ellipsis">📌 {n['タイトル']}</span><span className="muted small">{userName(data, String(n['作成者']))}</span></button>)}
            <b className="small">最近更新したページ</b>
            {recentNotes.map((n) => <button key={String(n['ページID'])} type="button" className="pick" onClick={() => openNote(n['ページID'])}><span className="ellipsis">{n['タイトル'] || '無題'}</span><span className="mono muted small">{String(n['更新日時']).slice(5, 16)}</span></button>)}
          </div>
        </section>

        )}
        {hasScrap && (
        <section className="panel">
          <div className="panel-head"><b>スクラップ</b><span className="grow" /><button type="button" className="btn sm ghost" onClick={() => go('scrap')}>スクラップへ</button></div>
          <div className="detail-body">
            {scraps.length === 0 ? <p className="muted small">メールやWebの記事をスクラップすると、ここに出ます。</p>
              : scraps.map((s) => (
                <button key={String(s['スクラップID'])} type="button" className={`pick scrap-pick c-${s['色'] || 'none'}`} onClick={() => { openScrapLater(String(s['スクラップID'])); go('scrap'); }}>
                  <span className="ellipsis">{Number(s['ピン']) === 1 ? '📌 ' : ''}{s['タイトル']}</span>
                  <span className="muted small ellipsis">{s['サイト'] || s['出どころ'] || (s['種類'] === '本文' ? '本文' : '')}</span>
                </button>
              ))}
          </div>
        </section>
        )}
      </div>
    </div>
  );
}

function ReqLine({ data, r, onClick }: { data: DemoData; r: Row; onClick?: () => void }) {
  const c = cadOf(data, String(r['ファイル名']));
  const steps = requestSteps(data, r).length;
  const body = (
    <>
      <span className="ellipsis">{c?.['品名'] ?? r['ファイル名']}<span className="muted small">・{r['ルート']}</span></span>
      <span className={`status st-${r['状態']}`}>{r['状態'] === '承認待ち' ? `第${r['現在段']}段 / ${steps}段` : String(r['状態'])}</span>
    </>
  );
  return onClick ? <button type="button" className="pick" onClick={onClick}>{body}</button> : <div className="pick static">{body}</div>;
}
