import { lazy, Suspense, useState } from 'react';
import { DEMO_REQUEST } from '../guide';
import { approvalRecords, approve, cadOf, convertToStep, currentApprovers, FLOW_ROUTE, isCommon, openPurchase, projectPerm, requestSteps, sendBack, sheet, userName } from '../store';
import { RequestDialog } from './Projects';
import { RequestForm } from './Request';
import { CardPanel } from './Kanban';
import { useCardFlow } from './CardFlow';
import { moveOf, rolesOf, Lane } from '../kanban';
import type { ViewFormat } from '../viewer/Viewer';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

// 3Dビューワ（three.js）は大きいので、承認待ちの画面を開いたときだけ読み込む
const Viewer = lazy(() => import('../viewer/Viewer'));

export default function Inbox(props: PageProps) {
  const { data, setData, me, hl, toast, mark } = props;
  const reqs = sheet(data, '承認依頼');
  const waiting = reqs.filter((r) => currentApprovers(data, r).includes(me.userId));
  const done = reqs.filter((r) => approvalRecords(data, String(r['依頼ID'])).some((a) => a['承認者'] === me.userId));
  // 自分が出した申請と、申請できるプロジェクト（編集権限があり、TOPアセンブリが登録済み）
  const mine = reqs.filter((r) => r['依頼者'] === me.userId);
  const canApply = sheet(data, 'プロジェクト').filter((p) => {
    const perm = projectPerm(p, me.userId);
    return (perm === '管理者' || perm === '編集') && p['TOPアセンブリ'] && cadOf(data, String(p['TOPアセンブリ']));
  });
  const [list, setList] = useState<'wait' | 'done' | 'apply'>(() => (hl('pj-request') ? 'apply' : 'wait'));
  const [applyTop, setApplyTop] = useState('');
  // カンバンの承認（依頼書WF・発注WF・試験依頼書・出図申請）：自分が承認する列にあるカード
  const cardWaits = sheet(data, 'カンバン').filter((c) => { const mv = moveOf(c['レーン'] as Lane, String(c['列'])); return !!mv?.wf && rolesOf(data, String(c['プロジェクトID']), me.userId).includes(mv.who); });
  const [selCard, setSelCard] = useState('');
  const flow = useCardFlow(props);
  const [sel, setSel] = useState('');
  const [tab, setTab] = useState<'view' | 'hist'>('view');
  const [format, setFormat] = useState<ViewFormat>('xvl');
  const [comment, setComment] = useState('');
  const [converting, setConverting] = useState('');
  const rows = list === 'wait' ? waiting : list === 'done' ? done : mine;
  const req = reqs.find((r) => r['依頼ID'] === sel);

  const open = (id: string) => {
    setSel(id); setSelCard(''); setTab('view'); setComment(''); mark(`open:${id}`); mark(`open:${id}:${me.userId}`);
    // 最初に開く表示形式は、CADマスタの「既定の表示形式」に従う
    const r = reqs.find((x) => x['依頼ID'] === id);
    const cad = cadOf(data, String(r?.['ファイル名']))?.['CAD'];
    const def = String(sheet(data, 'CADマスタ').find((m) => m['CAD'] === cad)?.['既定の表示形式'] ?? 'XVL').toLowerCase();
    setFormat(def === 'pdf' || def === 'web3d' ? def : 'xvl');
  };

  return (
    <div className="page">
      <div className="page-title"><h1>承認</h1><span className="muted">「承認待ち」には自分が承認する依頼が並びます。承認すると次の段の承認者へ自動で回付されます。「承認申請」から自分の申請を出せます</span></div>
      <div className="split inbox">
        <section className="panel inbox-list" aria-label="依頼の一覧">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={list === 'wait'} className={list === 'wait' ? 'on' : ''} onClick={() => setList('wait')}>承認待ち <span className="count">{waiting.length + cardWaits.length}</span></button>
            <button type="button" role="tab" aria-selected={list === 'done'} className={list === 'done' ? 'on' : ''} onClick={() => setList('done')}>処理済み <span className="count">{done.length}</span></button>
            <button type="button" role="tab" aria-selected={list === 'apply'} className={list === 'apply' ? 'on' : hl('pj-request')} onClick={() => { setList('apply'); setSel(''); }}>承認申請 <span className="count">{mine.length}</span></button>
          </div>
          {list === 'apply' && (
            <div className="apply-box">
              <b className="small">新しく申請する</b>
              {canApply.length === 0 && <p className="muted small">申請できるプロジェクトがありません（編集権限があり、TOPアセンブリを登録したプロジェクトから申請できます）。</p>}
              {canApply.map((p) => {
                const top = String(p['TOPアセンブリ']);
                const sent = reqs.find((r) => r['ルート'] === FLOW_ROUTE && r['ファイル名'] === top && r['状態'] !== '差戻し');
                return (
                  <div key={String(p['プロジェクトID'])} className="apply-row">
                    <span className="grow ellipsis"><b>{p['プロジェクト名']}</b><span className="muted small mono"> {top}</span></span>
                    <button type="button" className={`btn sm ${sent ? '' : hl('pj-request')}`} disabled={!!sent} title={sent ? `${sent['依頼ID']} で申請済み（${sent['状態']}）` : undefined} onClick={() => setApplyTop(top)}>{sent ? `試作出図 ${sent['状態']}` : '承認申請（試作出図）'}</button>
                  </div>
                );
              })}
              {sel && <button type="button" className="btn sm" onClick={() => setSel('')}>＋ データを選んで申請する</button>}
              <b className="small">自分の申請</b>
            </div>
          )}
          {list === 'wait' && cardWaits.length > 0 && (
            <ul className="req-list">
              <li className="muted small req-group">カンバンの承認</li>
              {cardWaits.map((c) => {
                const cid = String(c['カードID']);
                return (
                  <li key={cid}>
                    <button type="button" className={`req-item${selCard === cid ? ' sel' : ' ' + hl(`card:${cid}`)}`} onClick={() => { setSelCard(cid); setSel(''); }}>
                      <span className="req-top"><span className={`lane-tag lane-${c['レーン']}`}>{c['レーン']}</span><span className="small">{moveOf(c['レーン'] as Lane, String(c['列']))?.wf}</span></span>
                      <span className="name"><span className="ellipsis">{c['タイトル']}</span></span>
                      <span className="muted small">{userName(data, String(c['担当者']))}・{String(sheet(data, 'プロジェクト').find((p) => p['プロジェクトID'] === c['プロジェクトID'])?.['プロジェクト名'] ?? '')}</span>
                    </button>
                  </li>
                );
              })}
              {waiting.length > 0 && <li className="muted small req-group">CADの承認</li>}
            </ul>
          )}
          <ul className="req-list">
            {rows.length === 0 && !(list === 'wait' && cardWaits.length) && <li className="muted empty">{list === 'wait' ? '承認待ちの依頼はありません。' : list === 'done' ? 'まだ処理した依頼はありません。' : 'まだ申請はありません。'}</li>}
            {rows.map((r) => {
              const id = String(r['依頼ID']);
              const c = cadOf(data, String(r['ファイル名']));
              const steps = requestSteps(data, r);
              return (
                <li key={id}>
                  <button type="button" className={`req-item${sel === id ? ' sel' : ''} ${sel !== id ? hl(`req-${id}`) || (r['ルート'] === FLOW_ROUTE ? hl('req-flow') : '') : ''}`} onClick={() => open(id)}>
                    <span className="req-top"><span className="mono">{id}</span><StatusPill s={r['状態']} /><span className="grow" /><span className="mono muted small">{String(r['依頼日時']).slice(5)}</span></span>
                    <span className="name"><CadBadge cad={c?.['CAD']} /><span className="ellipsis">{c?.['品名'] ?? r['ファイル名']}</span>{isCommon(c) && <span className="tag accent">共通部品</span>}</span>
                    <span className="muted small">{userName(data, String(r['依頼者']))}・{r['ルート']}{r['状態'] === '承認待ち' ? `（第${r['現在段']}段 / 全${steps.length}段）` : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel detail req-detail" aria-label="依頼の内容">
          {selCard && !req && sheet(data, 'カンバン').some((c) => c['カードID'] === selCard) ? <CardPanel {...props} flow={flow} id={selCard} onClose={() => setSelCard('')} onOpenCard={setSelCard} openProject /> : !req ? (list === 'apply' ? <RequestForm {...props} /> : <div className="muted empty">左の一覧から依頼を選ぶと、内容とビューワが開きます。</div>) : (
            detail(req)
          )}
        </section>
      </div>
      {flow.ui}
      {applyTop && <RequestDialog {...props} top={applyTop} onClose={(ok) => { setApplyTop(''); if (ok) mark('pj-requested'); }} />}
    </div>
  );

  // 部品として定義すると入力のたびに作り直されるので、関数として呼ぶ
  function detail(req: NonNullable<typeof reqs[number]>) {
    const id = String(req['依頼ID']);
    const file = String(req['ファイル名']);
    const c = cadOf(data, file);
    const steps = requestSteps(data, req);
    const recs = approvalRecords(data, id);
    const myTurn = currentApprovers(data, req).includes(me.userId);
    const cur = Number(req['現在段']);
    const hist = sheet(data, '履歴').filter((h) => h['ファイル名'] === file).slice().reverse();

    const doApprove = () => {
      const last = cur >= steps.length;
      const flow = req['ルート'] === FLOW_ROUTE;
      if (flow && cur === 1) {
        // 試作出図の設計承認：承認のあとSTEPに変換する（3秒の処理中画面）
        const approved = approve(data, id, me.userId, comment || '設計内容を確認しました。試作出図を承認します。');
        setConverting(file);
        window.setTimeout(() => { setData(convertToStep(approved, id, me.userId)); setConverting(''); toast(`${id} を設計承認しました。STEPに変換し、購買担当（第2段）へ回付しました`); }, 3000);
        setComment('');
        return;
      }
      if (flow && last) {
        setData(openPurchase(approve(data, id, me.userId, comment || '購買手配します。'), id));
        toast(`${id} を購買承認しました。プロジェクトの購買手配欄に「手配待ち」で入りました`);
        setComment('');
        return;
      }
      setData(approve(data, id, me.userId, comment || '内容を確認しました。'));
      const next = steps.find((s) => s.step === cur + 1);
      toast(last ? `${id} を承認しました。最終段のため「承認済」になりました` : `${id} を承認し、第${cur + 1}段（${next?.approvers.map((a) => userName(data, a)).join('・')}）へ回付しました`);
      setComment('');
    };
    const doSendBack = () => {
      if (!comment.trim()) { toast('差戻しの理由をコメントに書いてください'); return; }
      setData(sendBack(data, id, me.userId, comment));
      toast(`${id} を差戻しました。依頼者に戻ります`);
      setComment('');
    };

    return (
      <>
        <div className="detail-head">
          <span className="req-top"><b className="mono">{id}</b><StatusPill s={req['状態']} /></span>
          <b className="break">{file}</b>
          <span className="muted small">{c?.['品番']}・{c?.['品名']}・版 {req['版']}・依頼者 {userName(data, String(req['依頼者']))}（{req['依頼日時']}）</span>
          {req['コメント'] ? <p className="req-comment">「{String(req['コメント'])}」</p> : null}
        </div>

        <ol className="route-progress" aria-label="承認ルートの進み具合">
          <li className="done"><small>依頼</small><b>{userName(data, String(req['依頼者']))}</b></li>
          {steps.map((s) => {
            const rec = recs.find((r) => Number(r['段']) === s.step);
            const state = rec ? (rec['結果'] === '差戻し' ? 'back' : 'done') : req['状態'] === '承認待ち' && s.step === cur ? 'now' : 'todo';
            return (
              <li key={s.step} className={state}>
                <small>第{s.step}段{s.extra ? '・追加' : ''}{state === 'now' ? '・いまここ' : ''}</small>
                <b>{s.approvers.map((a) => userName(data, a)).join('・')}</b>
                {rec && <small className="mono">{rec['結果']} {String(rec['日時']).slice(5)}</small>}
              </li>
            );
          })}
        </ol>

        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'view'} className={tab === 'view' ? 'on' : ''} onClick={() => setTab('view')}>ビューワ</button>
          <button type="button" role="tab" aria-selected={tab === 'hist'} className={`${tab === 'hist' ? 'on' : ''} ${tab !== 'hist' && id === DEMO_REQUEST ? hl('hist-tab') : ''}`} onClick={() => { setTab('hist'); mark(`hist:${id}`); }}>承認記録・履歴</button>
        </div>

        {tab === 'view' && c && (
          <Suspense fallback={<div className="muted empty">ビューワを読み込んでいます…</div>}>
            <Viewer row={{ ...c, 版: req['版'] }} format={format} onFormat={setFormat} onLook={() => mark(`view:${id}`)} segClass={id === DEMO_REQUEST ? hl('viewer') : ''} />
          </Suspense>
        )}
        {tab === 'hist' && (
          <div className="detail-body">
            <b className="small">承認記録</b>
            {recs.length === 0 && <span className="muted small">まだ承認の記録はありません。</span>}
            {recs.map((r, i) => (
              <div key={i} className="hist-row">
                <span><StatusPill s={r['結果']} /> 第{r['段']}段・{userName(data, String(r['承認者']))}</span>
                <span className="muted small">{r['コメント']}・<span className="mono">{r['日時']}</span></span>
              </div>
            ))}
            <b className="small">データの履歴</b>
            {hist.map((h, i) => (
              <div key={i} className="hist-row"><span>{h['処理']}</span><span className="muted small">版{h['版']}・{userName(data, String(h['処理者']))}・<span className="mono">{h['日時']}</span></span></div>
            ))}
            <p className="muted small">承認済の版は証跡として残り、旧版の世代整理でも削除されません。</p>
          </div>
        )}

        {myTurn ? (
          <div className="decide">
            <label htmlFor="ap-cm">コメント（差戻しのときは必須）</label>
            <textarea id="ap-cm" className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="例：ベルト幅の変更を確認しました。" />
            <div className="row end">
              <button type="button" className="btn" onClick={doSendBack}>差戻し</button>
              <button type="button" className={`btn primary ${id === DEMO_REQUEST || req['ルート'] === FLOW_ROUTE ? hl('approve') : ''}`} disabled={!!converting} onClick={doApprove}>
                {cur >= steps.length ? '承認（最終）' : `承認して第${cur + 1}段へ回付`}
              </button>
            </div>
          </div>
        ) : null}
        {!myTurn && (
          <div className="decide muted small">
            {req['状態'] === '承認待ち' ? `いまは第${cur}段（${currentApprovers(data, req).map((a) => userName(data, a)).join('・')}）の番です。` : `この依頼は「${req['状態']}」で完了しています。`}
            {req['STEP'] ? `　STEP：${String(req['STEP'])}` : ''}
          </div>
        )}
        {converting && (
          <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="conv-title">
            <div className="loading-box">
              <span className="spinner" aria-hidden="true" />
              <b id="conv-title">STEPに変換中…</b>
              <span className="muted small">{converting} を STEP AP242 に変換しています（見本）</span>
              <div className="bar"><div className="fill-anim" style={{ animationDuration: '3s' }} /></div>
            </div>
          </div>
        )}
      </>
    );
  }
}
