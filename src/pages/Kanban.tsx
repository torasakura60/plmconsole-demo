// カンバン（設計書 v1.1 §11.6）。
// ProjectBoard：プロジェクト一覧（列＝現在のステータス）。CardBoard：プロジェクトの中の3レーン。MyWork：自分の仕事（プロジェクト横断）
import { Fragment, useState } from 'react';
import { DemoData, Row } from '../data';
import { openProjectLater } from '../nav';
import {
  addDesignCard, autoStatus, canDrag, cardOf, cardsOf, clearDesignChange, isLate, isMyProject, isMyTurn, Lane, LANE_COLUMNS, LANES, linksOf, moveCard, moveOf, nextCol, rolesOf, ROLE_LABEL, turnOf,
} from '../kanban';
import { PROJECT_STATUSES, projectName, projectOf, projectPerm, setProjectStatus, sheet, userName, visibleProjects } from '../store';
import { PageProps } from './types';
import { CardFlow, MachineSpec, useCardFlow } from './CardFlow';
import { PdfPreview } from './ProjectInfo';
import { REPORT_TEMPLATES, ReportTemplate } from './Report';
import { reportRow } from '../flow';

// ---------------------------------------------------------------- 1階層目：プロジェクト一覧

export function ProjectBoard({ data, setData, me, toast, open, hlId, hlClass }: PageProps & { open: (id: string) => void; hlId?: string; hlClass?: string }) {
  const [drag, setDrag] = useState('');
  const [over, setOver] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [onlyMyPj, setOnlyMyPj] = useState(false);
  const list = visibleProjects(data, me.userId).filter((p) => !hideDone || p['状態'] !== '完了');
  const canMove = (p: Row | undefined) => !!p && projectPerm(p, me.userId) === '管理者';
  const drop = (status: string) => {
    const p = projectOf(data, drag);
    setDrag(''); setOver('');
    if (!p || p['現在のステータス'] === status) return;
    if (!canMove(p)) { toast('ステータスを手で動かせるのは、プロジェクトの管理者だけです'); return; }
    setData(setProjectStatus(data, String(p['プロジェクトID']), status));
    toast(`「${p['プロジェクト名']}」を「${status}」にしました（手で動かしました。次の自動の条件を満たすと、またそこから自動で進みます）`);
  };
  return (
    <>
      <div className="row kb-tools">
        <span className="muted small">カードをドラッグして、ステータスを手で動かせます（プロジェクトの管理者だけ）。中のカードが進むと、自動でも進みます。</span>
        <span className="grow" />
        <label className="check small"><input type="checkbox" checked={onlyMyPj} onChange={(e) => setOnlyMyPj(e.target.checked)} />🔴 自分のプロジェクトだけ</label>
        <label className="check small"><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />完了したプロジェクトを隠す</label>
      </div>
      <div className="kb-board pj-board" role="list" aria-label="プロジェクトのカンバン">
        {PROJECT_STATUSES.map((st) => {
          const items = list.filter((p) => (p['現在のステータス'] || '準備中') === st && (!onlyMyPj || isMyProject(data, String(p['プロジェクトID']), me.userId)));
          const dragP = projectOf(data, drag);
          const allowed = !!drag && canMove(dragP) && dragP?.['現在のステータス'] !== st;
          return (
            <section key={st} className={`kb-col${over === st && allowed ? ' over' : ''}${drag && !allowed ? ' dim' : ''}`} aria-label={st}
              onDragOver={(e) => { if (allowed) { e.preventDefault(); setOver(st); } }} onDragLeave={() => setOver('')} onDrop={(e) => { e.preventDefault(); drop(st); }}>
              <header className="kb-col-head"><span className={`status-pill st-${st}`}>{st}</span><span className="count">{items.length}</span></header>
              <div className="kb-col-body">
                {items.map((p) => {
                  const id = String(p['プロジェクトID']);
                  const cs = cardsOf(data, id);
                  const mine = isMyProject(data, id, me.userId);
                  const late = cs.filter(isLate).length;
                  const auto = autoStatus(data, id);
                  return (
                    <button key={id} type="button" role="listitem" className={`kb-card pj-card${p['状態'] === '完了' ? ' done' : ''}${id === hlId ? ` ${hlClass ?? ''}` : ''}`} draggable={canMove(p)}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', id); setDrag(id); }} onDragEnd={() => { setDrag(''); setOver(''); }} onClick={() => open(id)}>
                      <b className="kb-title">{p['プロジェクト名']}</b>
                      <span className="muted small">{p['機種']}・{String(p['向け先'] ?? '').split('|').filter(Boolean).join('／') || '—'}・{userName(data, String(p['管理者']))}</span>
                      {cs.length > 0 && (
                        <span className="kb-lanes">{LANES.map((l) => { const n = cs.filter((c) => c['レーン'] === l); if (!n.length) return null; const last = LANE_COLUMNS[l].slice(-1)[0]; return <span key={l} className="mono small">{l} {n.filter((c) => c['列'] === last).length}/{n.length}</span>; })}</span>
                      )}
                      <span className="kb-badges">
                        {mine && <span className="kbb my">🔴 自分のプロジェクト</span>}
                        {late > 0 && <span className="kbb late">⏰ 遅れ {late}</span>}
                        {p['状態'] === '完了' && <span className="kbb">完了</span>}
                        {cs.length > 0 && auto !== (p['現在のステータス'] || '準備中') && <span className="kbb muted" title="中のカードから決めたステータス">自動なら {auto}</span>}
                      </span>
                    </button>
                  );
                })}
                {items.length === 0 && <p className="muted small kb-empty">なし</p>}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- カード

function CardTile({ data, card, me, dragging, onDragStart, onDragEnd, onOpen, showProject, hl }: { data: DemoData; card: Row; me: string; dragging: boolean; onDragStart: () => void; onDragEnd: () => void; onOpen: () => void; showProject?: boolean; hl?: string }) {
  const mine = isMyTurn(data, card, me);
  const lane = card['レーン'] as Lane;
  const mv = moveOf(lane, String(card['列']));
  const req = card['レーン'] === '試験' && card['列'] === '依頼書作成';
  return (
    <button type="button" className={`kb-card lane-${lane}${mine ? ' mine' : ''}${dragging ? ' dragging' : ''}${hl ? ` ${hl}` : ''}`} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(card['カードID'])); onDragStart(); }} onDragEnd={onDragEnd} onClick={onOpen}
      aria-label={`${card['タイトル']}（${card['列']}）`}>
      {showProject && <span className="muted small ellipsis">{projectName(data, card['プロジェクトID'])}</span>}
      <b className="kb-title">{card['タイトル']}</b>
      {card['対象CAD'] ? <span className="mono small ellipsis">{String(card['対象CAD'])}{card['版'] ? ` 版${card['版']}` : ''}</span> : null}
      <span className="kb-badges">
        {mine && <span className="kbb my">🔴 自分の担当</span>}
        {isLate(card) && <span className="kbb late">⏰ 遅れ</span>}
        {card['予定日'] ? <span className="kbb">📅 {String(card['予定日']).slice(5).replace('-', '/')}</span> : null}
        {mv?.wf && !req && <span className="kbb wf">🔒 承認待ち</span>}
        {req && <span className="kbb wf">🔒 依頼書の承認待ち</span>}
        {Number(card['設計変更あり']) === 1 && <span className="kbb change">⚠ 設計変更あり</span>}
      </span>
      <span className="muted small">{userName(data, String(card['担当者']))}</span>
    </button>
  );
}

/** 手順ガイドが指しているカードなら光らせる */
export const tileHl = (hl: (t: string) => string, c: Row) => ['card', 'proto', 'pdf'].map((k) => hl(`${k}:${c['カードID']}`)).find(Boolean) ?? '';

/** カードの中身。次へ進める・戻す、承認・差戻し（承認の画面はパート④で承認待ちにつなぐ） */
export function CardPanel(props: PageProps & { flow: CardFlow; id: string; onClose: () => void; onOpenCard: (id: string) => void; openProject?: boolean }) {
  const { data, setData, me, toast, id, onClose, onOpenCard, go, openProject, flow, hl, mark } = props;
  const [tab, setTab] = useState<'info' | 'test'>('info');
  const [pdf, setPdf] = useState<ReportTemplate | ''>('');
  const c = cardOf(data, id);
  if (!c) return null;
  const lane = c['レーン'] as Lane;
  const cols = LANE_COLUMNS[lane];
  const col = String(c['列']);
  const i = cols.indexOf(col);
  const next = nextCol(lane, col);
  const prev = cols[i - 1];
  const fwd = next ? canDrag(data, c, next, me.userId) : { ok: false };
  const back = prev ? canDrag(data, c, prev, me.userId) : { ok: false };
  const mv = moveOf(lane, col);
  const roles = rolesOf(data, String(c['プロジェクトID']), me.userId);
  const approver = !!mv?.wf && roles.includes(mv.who);
  const links = linksOf(data, id).map((x) => cardOf(data, x)).filter(Boolean) as Row[];
  const proto = sheet(data, '試作依頼').find((r) => r['カードID'] === id);
  const test = sheet(data, '試験依頼').find((r) => r['カードID'] === id);
  const files = sheet(data, '試験添付').filter((r) => r['カードID'] === id);
  const machine = test?.['号機'] ? sheet(data, '試験機').find((m) => m['号機'] === test['号機']) : undefined;
  const turn = turnOf(c);
  const isTest = lane === '試験';
  const canPdf = isTest && (col === '試験終了' || col === '結果確認済') && (roles.includes('designer') || roles.includes('lead'));
  const rep = isTest ? reportRow(data, id) : null;
  const fwdLabel = !next ? '' : lane === '試作手配' && col === '依頼書作成' ? '試作依頼書を書いて依頼書WFを申請' : lane === '試作手配' && col === '見積' ? '見積の結果を入れて発注WFを申請' : lane === '試験' && col === '試験部確認' ? '試験機を予約する' : lane === '試験' && col === '試験中' ? '結果を入れて「試験終了」にする' : fwd.submit ? `${fwd.submit}を申請` : `「${next}」へ進める`;
  const kv = (row: Row, keys: string[]) => <dl className="kv small">{keys.map((k) => row[k] !== '' && row[k] !== undefined ? <Fragment key={k}><dt>{k}</dt><dd>{String(row[k])}</dd></Fragment> : null)}</dl>;
  return (
    <aside className="kb-panel" aria-label="カードの中身">
      <div className="kb-panel-head"><span className={`lane-tag lane-${lane}`}>{lane}</span><b>{c['タイトル']}</b><span className="grow" /><button type="button" className="icon-btn" aria-label="閉じる" onClick={onClose}>×</button></div>
      <div className="kb-steps" aria-label="列の進み具合">{cols.map((x, k) => <span key={x} className={k < i ? 'done' : k === i ? 'now' : ''}>{x}</span>)}</div>
      {isTest && (
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'info'} className={tab === 'info' ? 'on' : ''} onClick={() => setTab('info')}>依頼書</button>
          <button type="button" role="tab" aria-selected={tab === 'test'} className={tab === 'test' ? 'on' : hl(`pdf:${id}`)} onClick={() => setTab('test')}>試験<span className="count">{files.length}</span></button>
        </div>
      )}
      {(!isTest || tab === 'info') && (
        <>
          <dl className="kv">
            <dt>プロジェクト</dt><dd>{projectName(data, c['プロジェクトID'])}</dd>
            <dt>担当者</dt><dd>{userName(data, String(c['担当者']))}</dd>
            <dt>次に動かす人</dt><dd>{turn ? ROLE_LABEL[turn] : '—（最後の列）'}{mv?.wf ? `・${mv.wf}` : ''}</dd>
            {c['対象CAD'] ? <><dt>対象CAD</dt><dd className="mono">{c['対象CAD']}{c['版'] ? ` 版${c['版']}` : ''}</dd></> : null}
            <dt>予定日</dt><dd className="mono">{c['予定日'] || '—'}{isLate(c) ? <span className="kbb late">⏰ 遅れ</span> : null}</dd>
          </dl>
          {c['差戻し'] ? <div className="kb-alert">↩ 差し戻されました：{String(c['差戻し'])}</div> : null}
          {Number(c['設計変更あり']) === 1 && (
            <div className="kb-alert">⚠ つながった設計カードのCADの版が上がりました。依頼の中身を確かめてください。
              {roles.length > 0 && <button type="button" className="btn sm" onClick={() => { setData(clearDesignChange(data, id)); toast('「設計変更あり」の印を外しました'); }}>確かめた</button>}
            </div>
          )}
          {proto && <div className="kb-sec"><b className="small">試作依頼書</b>{kv(proto, ['品目', '数量', '希望納期', '依頼先候補', '材質・表面処理', '備考', '対象CAD', '版', 'STEP', '発注先', '見積金額', '発注日', '納品日'])}</div>}
          {lane === '試作手配' && !proto && <p className="muted small">試作依頼書はまだ書かれていません。</p>}
          {test && <div className="kb-sec"><b className="small">試験依頼書</b>{kv(test, ['試験名', '種類', '対象', '条件', '判定基準', '希望時期', '号機', '実施日', '終了日', '判定'])}</div>}
          {links.length > 0 && (
            <div className="kb-sec"><b className="small">つながったカード</b>
              {links.map((l) => <button key={String(l['カードID'])} type="button" className="pick" onClick={() => onOpenCard(String(l['カードID']))}><span className={`lane-tag lane-${l['レーン']}`}>{l['レーン']}</span><span className="ellipsis">{l['タイトル']}</span><span className="muted small">{l['列']}</span></button>)}
            </div>
          )}
        </>
      )}
      {isTest && tab === 'test' && (
        <div className="kb-sec">
          {machine ? <MachineSpec m={machine} /> : <p className="muted small">まだ試験機を予約していません。</p>}
          {test?.['判定'] ? <p><span className={`status st-${test['判定'] === '合格' ? '承認済' : '承認待ち'}`}>{String(test['判定'])}</span> {String(test['結果'] ?? '')}</p> : null}
          {files.filter((f) => f['種類'] === 'データ').map((f) => {
            const g = String(f['内容'] ?? '').split('\n').map((r) => r.split('\t'));
            return (
              <div key={String(f['添付ID'])}>
                <b className="small">📊 {f['名前']}</b>
                {g.length > 1 && <div className="table-wrap"><table className="mini"><thead><tr>{g[0].map((x, k) => <th key={k}>{x}</th>)}</tr></thead><tbody>{g.slice(1).map((r, k) => <tr key={k}>{r.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table></div>}
              </div>
            );
          })}
          {files.some((f) => f['種類'] === '画像') && (
            <div className="img-grid">{files.filter((f) => f['種類'] === '画像').map((f) => <figure key={String(f['添付ID'])} className="img-ph"><span aria-hidden="true">🖼</span><figcaption>{String(f['名前'])}</figcaption></figure>)}</div>
          )}
          {files.length === 0 && <p className="muted small">試験が終わると、試験部がデータと画像をここに入れます。</p>}
          {canPdf && rep && (
            <div className="kb-sec"><b className="small">PDFを出力（テンプレートを選ぶ）</b>
              <div className="chips">{REPORT_TEMPLATES.map((t) => <button key={t.id} type="button" className={`chip-btn ${hl(`pdf:${id}`)}`} title={t.note} onClick={() => { setPdf(t.id); mark('pdf-open'); }}>📕 {t.name}</button>)}</div>
            </div>
          )}
        </div>
      )}
      <div className="kb-actions">
        {approver && next && (
          <>
            <button type="button" className={`btn sm primary ${hl(`card:${id}`)}`} onClick={() => flow.approve(c)}>承認する</button>
            {prev && <button type="button" className="btn sm" onClick={() => flow.back(c)}>差し戻す</button>}
          </>
        )}
        {fwd.ok && next && <button type="button" className={`btn sm primary ${hl(`card:${id}`)}`} onClick={() => flow.begin(c, next)}>{fwdLabel}</button>}
        {lane === '設計' && ['設計中', 'DR待ち', '指摘対応'].includes(col) && roles.includes('designer') && <button type="button" className={`btn sm ${hl(`proto:${id}`)}`} onClick={() => flow.newProto(id)}>＋ 試作依頼書を書く</button>}
        {back.ok && prev && <button type="button" className="btn sm ghost" onClick={() => flow.begin(c, prev)}>「{prev}」へ戻す</button>}
        {lane === '試作手配' && col === '納品確認済' && roles.includes('designer') && <button type="button" className={`btn sm ${hl(`card:${id}`)}`} onClick={() => flow.newTest(id)}>＋ 試験依頼書を書く</button>}
        {lane === '試験' && roles.includes('tester') && <button type="button" className="btn sm ghost" onClick={() => go('booking')}>試験機の予約状況</button>}
        {!approver && !fwd.ok && next && <span className="muted small">{fwd.why ?? `${turn ? ROLE_LABEL[turn] : ''}が動かします`}</span>}
      </div>
      {openProject && <button type="button" className="btn sm ghost" onClick={() => { openProjectLater(String(c['プロジェクトID']), 'kanban'); go('projects'); }}>プロジェクトを開く</button>}
      {pdf && rep && <PdfPreview {...props} test={rep} tpl={pdf} setTpl={setPdf} onClose={() => setPdf('')} />}
    </aside>
  );
}

// ---------------------------------------------------------------- レーン（1つのレーンの列）

function LaneBoard({ data, me, lane, cards, drag, setDrag, onDrop, onOpen, showProject, hl }: { data: DemoData; me: string; lane: Lane; cards: Row[]; drag: string; setDrag: (id: string) => void; onDrop: (card: Row, to: string) => void; onOpen: (id: string) => void; showProject?: boolean; hl?: (c: Row) => string }) {
  const [over, setOver] = useState('');
  const dc = drag ? cardOf(data, drag) : undefined;
  const mineLane = dc && dc['レーン'] === lane;
  return (
    <div className="kb-board lane-board" style={{ gridTemplateColumns: `repeat(${LANE_COLUMNS[lane].length}, minmax(150px, 1fr))` }}>
      {LANE_COLUMNS[lane].map((col) => {
        const items = cards.filter((c) => c['列'] === col);
        const chk = dc && mineLane ? canDrag(data, dc, col, me) : { ok: false };
        const wf = moveOf(lane, col)?.wf;
        return (
          <section key={col} className={`kb-col${over === col && chk.ok ? ' over' : ''}${drag && mineLane && !chk.ok && dc?.['列'] !== col ? ' dim' : ''}`} aria-label={`${lane}・${col}`}
            onDragOver={(e) => { if (chk.ok) { e.preventDefault(); setOver(col); } }} onDragLeave={() => setOver('')}
            onDrop={(e) => { e.preventDefault(); setOver(''); if (dc && chk.ok) onDrop(dc, col); }}>
            <header className="kb-col-head"><span>{col}</span>{wf && <span title={wf} aria-label="承認で進む列">🔒</span>}<span className="count">{items.length}</span></header>
            <div className="kb-col-body">
              {items.map((c) => <CardTile key={String(c['カードID'])} data={data} card={c} me={me} dragging={drag === c['カードID']} onDragStart={() => setDrag(String(c['カードID']))} onDragEnd={() => setDrag('')} onOpen={() => onOpen(String(c['カードID']))} showProject={showProject} hl={hl?.(c)} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}


// ---------------------------------------------------------------- 2階層目：プロジェクトの中のカンバン

export function CardBoard(props: PageProps & { pid: string }) {
  const { data, setData, me, toast, pid } = props;
  const [drag, setDrag] = useState('');
  const [sel, setSel] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [adding, setAdding] = useState(false);
  const flow = useCardFlow(props);
  const drop = flow.begin;
  const all = cardsOf(data, pid);
  const shown = onlyMine ? all.filter((c) => isMyTurn(data, c, me.userId)) : all;
  const roles = rolesOf(data, pid, me.userId);
  const p = projectOf(data, pid);
  return (
    <div className={`kb-wrap${sel ? ' with-panel' : ''}`}>
      <div className="kb-main">
        <div className="row kb-tools">
          <label className="check small"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />🔴 自分の担当だけ</label>
          <span className="muted small">プロジェクトのステータス：自動なら「{autoStatus(data, pid)}」・いまは「{p?.['現在のステータス'] || '準備中'}」</span>
          <span className="grow" />
          {roles.length === 0 && <span className="muted small">このプロジェクトは見るだけです</span>}
          {roles.includes('designer') && <button type="button" className={`btn sm primary ${props.hl('kb-add')}`} onClick={() => setAdding(true)}>＋ 設計カード</button>}
        </div>
        {LANES.map((l) => (
          <section key={l} className={`kb-lane lane-${l}`} aria-label={`${l}のレーン`}>
            <h3 className="kb-lane-title"><span className={`lane-tag lane-${l}`}>{l}</span><span className="muted small">{all.filter((c) => c['レーン'] === l).length}枚</span></h3>
            <LaneBoard data={data} me={me.userId} lane={l} cards={shown.filter((c) => c['レーン'] === l)} drag={drag} setDrag={setDrag} onDrop={drop} onOpen={setSel} hl={(c) => tileHl(props.hl, c)} />
          </section>
        ))}
        <p className="muted small">🔒 の列は承認で進みます（ドラッグでは進めません）。承認されると自動で次の列へ、差し戻されると前の列へ戻ります。</p>
      </div>
      {sel && <CardPanel {...props} flow={flow} id={sel} onClose={() => setSel('')} onOpenCard={setSel} />}
      {flow.ui}
      {adding && <AddCardDialog data={data} pid={pid} onClose={() => setAdding(false)} onAdd={(f) => { const r = addDesignCard(data, pid, f, me.userId); setData(r.data); setAdding(false); setSel(r.id); toast(`設計カード「${f.タイトル}」を作りました`); }} />}
    </div>
  );
}

function AddCardDialog({ data, pid, onClose, onAdd }: { data: DemoData; pid: string; onClose: () => void; onAdd: (f: { タイトル: string; 対象CAD: string; 予定日: string }) => void }) {
  const asm = sheet(data, 'CADデータ').filter((c) => c['プロジェクト'] === pid && /ASM|Product|ASSY|asm/i.test(String(c['ファイル名'])));
  const [f, setF] = useState({ タイトル: '', 対象CAD: '', 予定日: '' });
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="設計カードを作る">
      <div className="modal">
        <div className="modal-head"><b>設計カードを作る</b></div>
        <div className="modal-body">
          <p className="muted small">ステータスを管理したい単位（TOPアセンブリ、サブアセンブリなど）でカードを作り、CADデータを紐づけます。</p>
          <label className="field"><span>名前</span><input className="input" value={f.タイトル} onChange={(e) => setF({ ...f, タイトル: e.target.value })} placeholder="例：フロントフォーク（左右）" /></label>
          <label className="field"><span>紐づけるCAD（アセンブリ）</span>
            <select className="input" value={f.対象CAD} onChange={(e) => setF({ ...f, 対象CAD: e.target.value, タイトル: f.タイトル || String(sheet(data, 'CADデータ').find((c) => c['ファイル名'] === e.target.value)?.['品名'] ?? '') })}>
              <option value="">（あとで紐づける）</option>
              {asm.map((c) => <option key={String(c['ファイル名'])} value={String(c['ファイル名'])}>{c['ファイル名']}（{c['品名']}）</option>)}
            </select>
          </label>
          <label className="field"><span>予定日</span><input className="input" type="date" value={f.予定日} onChange={(e) => setF({ ...f, 予定日: e.target.value })} /></label>
        </div>
        <div className="modal-foot"><button type="button" className="btn ghost" onClick={onClose}>キャンセル</button><button type="button" className="btn primary" disabled={!f.タイトル.trim()} onClick={() => onAdd({ ...f, タイトル: f.タイトル.trim() })}>作る</button></div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 自分の仕事（プロジェクト横断）

/** 自分の仕事（ポータルの中に出す）：すべてのプロジェクトからカードを集める。「自分のプロジェクトだけ」で絞る */
export function MyWork(props: PageProps) {
  const { data, me } = props;
  const [drag, setDrag] = useState('');
  const [sel, setSel] = useState('');
  const [pid, setPid] = useState('');
  const flow = useCardFlow(props);
  const drop = flow.begin;
  const set = String(sheet(data, 'ユーザ').find((u) => u['ユーザID'] === me.userId)?.['権限セット'] ?? '');
  // 試作管理係・上長は試作手配のカード、試験部は試験のカードだけ
  const laneOnly: Lane | null = set === '試作管理係' || set === '試作管理上長' ? '試作手配' : set === '試験部担当' ? '試験' : null;
  const [onlyMine, setOnlyMine] = useState(true);
  const projects = visibleProjects(data, me.userId).filter((p) => p['状態'] !== '完了' && (!onlyMine || isMyProject(data, String(p['プロジェクトID']), me.userId)));
  const ids = new Set(projects.map((p) => String(p['プロジェクトID'])));
  let cards = sheet(data, 'カンバン').filter((c) => ids.has(String(c['プロジェクトID'])) && (!pid || c['プロジェクトID'] === pid));
  if (laneOnly) cards = cards.filter((c) => c['レーン'] === laneOnly);
  const lanes = laneOnly ? [laneOnly] : LANES.filter((l) => cards.some((c) => c['レーン'] === l));
  return (
    <section className="panel mywork-panel" aria-label="自分の仕事">
      <div className="panel-head"><b>自分の仕事</b><span className="muted small">すべてのプロジェクトから{laneOnly ? `${laneOnly}の` : ''}カードを集めています</span></div>
      <div className={`kb-wrap${sel ? ' with-panel' : ''}`}>
        <div className="kb-main">
          <div className="row kb-tools">
            <label className="field-inline small">プロジェクト
              <select className="input sm" value={pid} onChange={(e) => setPid(e.target.value)}>
                <option value="">すべて</option>
                {projects.map((p) => <option key={String(p['プロジェクトID'])} value={String(p['プロジェクトID'])}>{p['プロジェクト名']}</option>)}
              </select>
            </label>
            <label className="check small"><input type="checkbox" checked={onlyMine} onChange={(e) => { setOnlyMine(e.target.checked); setPid(''); }} />🔴 自分のプロジェクトだけ</label>
            <span className="grow" /><span className="muted small">{cards.length}枚</span>
          </div>
          {lanes.length === 0 && <div className="empty-big"><p>いま、表示するカードはありません。</p></div>}
          {lanes.map((l) => (
            <section key={l} className={`kb-lane lane-${l}`} aria-label={`${l}のレーン`}>
              <h3 className="kb-lane-title"><span className={`lane-tag lane-${l}`}>{l}</span></h3>
              <LaneBoard data={data} me={me.userId} lane={l} cards={cards.filter((c) => c['レーン'] === l)} drag={drag} setDrag={setDrag} onDrop={drop} onOpen={setSel} showProject hl={(c) => tileHl(props.hl, c)} />
            </section>
          ))}
        </div>
        {sel && <CardPanel {...props} flow={flow} id={sel} onClose={() => setSel('')} onOpenCard={setSel} openProject />}
        {flow.ui}
      </div>
    </section>
  );
}

