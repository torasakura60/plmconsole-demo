// 試作手配の一覧・試験の一覧・試験機の予約状況（設計書 v1.1 §11.6-9.5、試作管理係・試験部のメニュー）
import { useState } from 'react';
import { Row } from '../data';
import { DEMO_TODAY, isMyProject } from '../kanban';
import { machinesOf, protoOf, testOf } from '../flow';
import { projectName, sheet, userName, visibleProjects } from '../store';
import { PageProps } from './types';
import { CardPanel } from './Kanban';
import { BookingCalendar, MachineSpec, useCardFlow } from './CardFlow';

const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

function useList(props: PageProps, lane: string) {
  const { data, me } = props;
  const [onlyMine, setOnlyMine] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const ids = new Set(visibleProjects(data, me.userId).filter((p) => !onlyMine || isMyProject(data, String(p['プロジェクトID']), me.userId)).map((p) => String(p['プロジェクトID'])));
  const last = lane === '試作手配' ? '納品確認済' : '結果確認済';
  const cards = sheet(data, 'カンバン').filter((c) => c['レーン'] === lane && ids.has(String(c['プロジェクトID'])) && (!hideDone || c['列'] !== last))
    .sort((a, b) => String(a['予定日'] || '9999').localeCompare(String(b['予定日'] || '9999')));
  const tools = (
    <div className="row kb-tools">
      <label className="check small"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />🔴 自分のプロジェクトだけ</label>
      <label className="check small"><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />終わったものを隠す（{last}）</label>
      <span className="grow" /><span className="muted small">{cards.length}件</span>
    </div>
  );
  return { cards, tools };
}

function WithPanel({ props, sel, setSel, children }: { props: PageProps; sel: string; setSel: (id: string) => void; children: React.ReactNode }) {
  const flow = useCardFlow(props);
  return (
    <div className={`kb-wrap${sel ? ' with-panel' : ''}`}>
      <div className="kb-main">{children}</div>
      {sel && <CardPanel {...props} flow={flow} id={sel} onClose={() => setSel('')} onOpenCard={setSel} openProject />}
      {flow.ui}
    </div>
  );
}

export function ProtoList(props: PageProps) {
  const { data } = props;
  const [sel, setSel] = useState('');
  const { cards, tools } = useList(props, '試作手配');
  return (
    <div className="page">
      <div className="page-title"><h1>試作手配の一覧</h1><span className="muted">すべてのプロジェクトの試作手配です。行をクリックすると中身が開き、自分の担当なら進められます</span></div>
      <WithPanel props={props} sel={sel} setSel={setSel}>
        {tools}
        <section className="panel"><div className="table-wrap">
          <table>
            <thead><tr><th>プロジェクト</th><th>品目</th><th>数量</th><th>状態</th><th>希望納期</th><th>発注先</th><th>見積金額</th><th>納品日</th><th>STEP</th><th>担当者</th></tr></thead>
            <tbody>
              {cards.length === 0 && <tr><td colSpan={10} className="muted empty">試作手配はありません。</td></tr>}
              {cards.map((c) => {
                const id = String(c['カードID']);
                const r: Row = protoOf(data, id) ?? {};
                return (
                  <tr key={id} className={`clickable${sel === id ? ' sel' : ' ' + props.hl(`card:${id}`)}`} onClick={() => setSel(id)}>
                    <td className="small">{projectName(data, c['プロジェクトID'])}</td><td><b>{r['品目'] || c['タイトル']}</b></td><td className="mono">{r['数量'] ?? '—'}</td>
                    <td><span className={`status-pill col-${c['列']}`}>{c['列']}</span></td><td className="mono small">{r['希望納期'] || '—'}</td><td className="small">{r['発注先'] || '—'}</td>
                    <td className="mono small">{r['見積金額'] ? `${Number(r['見積金額']).toLocaleString()}円` : '—'}</td><td className="mono small">{r['納品日'] || '—'}</td>
                    <td className="mono small ellipsis">{r['STEP'] || '—'}</td><td className="small">{userName(data, String(c['担当者']))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></section>
      </WithPanel>
    </div>
  );
}

export function TestList(props: PageProps) {
  const { data } = props;
  const [sel, setSel] = useState('');
  const { cards, tools } = useList(props, '試験');
  return (
    <div className="page">
      <div className="page-title"><h1>試験の一覧</h1><span className="muted">すべてのプロジェクトの試験依頼です。号機の予約・結果の入力は、行を開いて行います</span></div>
      <WithPanel props={props} sel={sel} setSel={setSel}>
        {tools}
        <section className="panel"><div className="table-wrap">
          <table>
            <thead><tr><th>プロジェクト</th><th>試験名</th><th>種類</th><th>状態</th><th>希望時期</th><th>号機</th><th>期間</th><th>判定</th><th>依頼者</th></tr></thead>
            <tbody>
              {cards.length === 0 && <tr><td colSpan={9} className="muted empty">試験の依頼はありません。</td></tr>}
              {cards.map((c) => {
                const id = String(c['カードID']);
                const t: Row = testOf(data, id) ?? {};
                return (
                  <tr key={id} className={`clickable${sel === id ? ' sel' : ' ' + props.hl(`card:${id}`)}`} onClick={() => setSel(id)}>
                    <td className="small">{projectName(data, c['プロジェクトID'])}</td><td><b>{t['試験名'] || c['タイトル']}</b></td><td>{t['種類'] || '—'}</td>
                    <td><span className={`status-pill col-${c['列']}`}>{c['列']}</span></td><td className="mono small">{t['希望時期'] || '—'}</td><td>{t['号機'] || '—'}</td>
                    <td className="mono small">{t['実施日'] ? `${t['実施日']} 〜 ${t['終了日']}` : '—'}</td><td>{t['判定'] || '—'}</td><td className="small">{userName(data, String(t['依頼者'] || c['担当者']))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></section>
      </WithPanel>
    </div>
  );
}

export function Booking(props: PageProps) {
  const { data } = props;
  const [sel, setSel] = useState('');
  const [from, setFrom] = useState(addDays(DEMO_TODAY, -10));
  const [spec, setSpec] = useState(String(machinesOf(data)[0]?.['号機'] ?? ''));
  const m = machinesOf(data).find((x) => x['号機'] === spec);
  return (
    <div className="page">
      <div className="page-title"><h1>試験機の予約状況</h1><span className="muted">号機ごとの予約です。予約は、試験のカードの「試験機を予約する」から入れます。色の付いた予約をクリックすると、その試験が開きます</span></div>
      <WithPanel props={props} sel={sel} setSel={setSel}>
        <div className="row kb-tools">
          <button type="button" className="btn sm" onClick={() => setFrom(addDays(from, -14))}>← 2週前</button>
          <button type="button" className="btn sm" onClick={() => setFrom(addDays(DEMO_TODAY, -10))}>今日</button>
          <button type="button" className="btn sm" onClick={() => setFrom(addDays(from, 14))}>2週後 →</button>
          <span className="muted small">{from} 〜 {addDays(from, 41)}</span>
          <span className="grow" />
          <span className="bk-legend"><i className="busy" />プロジェクトの試験<i className="other" />校正・他部署</span>
        </div>
        <section className="panel bk-wrap"><BookingCalendar data={data} from={from} days={42} onOpen={setSel} onPick={(mm) => setSpec(mm)} /></section>
        <section className="panel">
          <div className="panel-head"><b>号機のスペック</b><span className="grow" />
            <div className="seg" role="radiogroup" aria-label="号機">{machinesOf(data).map((x) => <button key={String(x['号機'])} type="button" role="radio" aria-checked={spec === x['号機']} className={spec === x['号機'] ? 'on' : ''} onClick={() => setSpec(String(x['号機']))}>{x['号機']}</button>)}</div>
          </div>
          <div className="detail-body">{m && <MachineSpec m={m} />}</div>
        </section>
      </WithPanel>
    </div>
  );
}
