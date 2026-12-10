// 試作手配と試験の流れの画面（設計書 v1.1 §11.6・§11.8 手順4〜12）
// カードを次の列へ進めるときに要る入力（依頼書・発注・予約・結果）と、WFの承認をまとめて扱う
import { Fragment, useState } from 'react';
import { DemoData, Row } from '../data';
import { canDrag, cardOf, DEMO_TODAY, Lane, moveCard } from '../kanban';
import {
  approveOrder, approveProto, approveTest, bookingsOf, bookMachine, createProtoCard, createTestCard, finishTest, machineFits, machinesOf, overlaps, protoOf, sampleData, sendBackCard, submitOrder, submitProto, TEST_KINDS, testOf,
} from '../flow';
import { sheet } from '../store';
import { PageProps } from './types';

type Dlg =
  | { kind: 'proto'; id: string }
  | { kind: 'order'; id: string }
  | { kind: 'test'; id: string; afterConfirm?: boolean }
  | { kind: 'book'; id: string }
  | { kind: 'result'; id: string }
  | { kind: 'step'; id: string };

const STEP_SECONDS = 2;
const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/** カードの流れ：ドラッグ・ボタンの両方から使う */
export function useCardFlow(props: PageProps) {
  const { data, setData, me, toast } = props;
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const u = me.userId;

  const begin = (card: Row, to: string) => {
    const chk = canDrag(data, card, to, u);
    if (!chk.ok) { if (chk.why) toast(chk.why); return; }
    const id = String(card['カードID']);
    const lane = card['レーン'] as Lane;
    const from = String(card['列']);
    if (lane === '試作手配' && from === '依頼書作成' && to === '設計責任者承認') return setDlg({ kind: 'proto', id });
    if (lane === '試作手配' && from === '見積' && to === '発注承認') return setDlg({ kind: 'order', id });
    if (lane === '試験' && from === '試験部確認' && to === '試験予定') return setDlg({ kind: 'book', id });
    if (lane === '試験' && from === '試験中' && to === '試験終了') return setDlg({ kind: 'result', id });
    setData(moveCard(data, id, to, u));
    if (lane === '試作手配' && to === '納品確認済') { toast('納品を確認しました。続けて試験依頼書を書けます'); setDlg({ kind: 'test', id, afterConfirm: true }); return; }
    toast(chk.submit ? `「${chk.submit}」を申請しました。設計責任者の承認待ちです` : `「${card['タイトル']}」を「${to}」へ動かしました`);
  };

  const approve = (card: Row) => {
    const id = String(card['カードID']);
    const lane = card['レーン'] as Lane;
    const col = String(card['列']);
    if (lane === '試作手配' && col === '設計責任者承認') {
      setDlg({ kind: 'step', id });
      window.setTimeout(() => {
        setDlg(null);
        setData(approveProto(data, id, u));
        toast('依頼書を承認しました。対象CADをSTEPに変換して「試作・試験」フォルダに置き、カードは「見積」へ進みました');
      }, STEP_SECONDS * 1000);
      return;
    }
    if (lane === '試作手配' && col === '発注承認') { setData(approveOrder(data, id, u)); toast(`発注を承認しました。「発注済」になり、納品日は ${protoOf(data, id)?.['納期回答'] || '10日後'} です`); return; }
    if (lane === '試験' && col === '依頼書作成') { setData(approveTest(data, id, u)); toast('試験依頼書を承認しました。試験部の「試験部確認」に届きます'); return; }
    if (lane === '設計' && col === '出図申請中') { setData(moveCard(data, id, '出図済', u)); toast('出図申請を承認しました。「出図済」になりました'); return; }
  };

  const back = (card: Row) => {
    setData(sendBackCard(data, String(card['カードID']), u, '内容を見直してください'));
    toast('差し戻しました。1つ前の列へ戻りました');
  };

  const newTest = (protoId: string) => setDlg({ kind: 'test', id: protoId });
  /** 設計カードから試作依頼書を書く（試作手配のカードを作って、そのまま依頼書を開く） */
  const newProto = (designId: string) => { const r = createProtoCard(data, designId, u); if (!r.id) return; setData(r.data); setDlg({ kind: 'proto', id: r.id }); };

  const close = () => setDlg(null);
  const ui = !dlg ? null
    : dlg.kind === 'proto' ? <ProtoDialog data={data} id={dlg.id} onCancel={close} onSubmit={(f) => { setData(submitProto(data, dlg.id, f, u)); close(); toast('試作依頼書を出しました（依頼書WF）。設計責任者の承認待ちです'); }} />
    : dlg.kind === 'order' ? <OrderDialog data={data} id={dlg.id} onCancel={close} onSubmit={(f) => { setData(submitOrder(data, dlg.id, f, u)); close(); toast('試作発注WFを申請しました。試作管理 上長の承認待ちです'); }} />
    : dlg.kind === 'test' ? <TestDialog data={data} protoId={dlg.id} later={dlg.afterConfirm} onCancel={close} onSubmit={(f) => { const r = createTestCard(data, dlg.id, f, u); setData(r.data); close(); toast(`試験依頼書「${f['試験名']}」を出しました。設計責任者の承認待ちです`); }} />
    : dlg.kind === 'book' ? <BookDialog data={data} id={dlg.id} onCancel={close} onSubmit={(m, s, e) => { setData(bookMachine(data, dlg.id, m, s, e, u)); close(); toast(`${m} を ${s} 〜 ${e} で予約しました。カードは「試験予定」です`); }} />
    : dlg.kind === 'result' ? <ResultDialog data={data} id={dlg.id} onCancel={close} onSubmit={(f) => { setData(finishTest(data, dlg.id, f, u)); close(); toast('結果を入れて「試験終了」にしました。データと画像は試験タブに入っています'); }} />
    : (
      <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="step-title">
        <div className="loading-box">
          <span className="spinner" aria-hidden="true" />
          <b id="step-title">STEPに変換中…</b>
          <span className="muted small">{String(protoOf(data, dlg.id)?.['対象CAD'] || cardOf(data, dlg.id)?.['対象CAD'] || '')} を STEP AP242 に変換しています（見本）</span>
          <div className="bar"><div className="fill-anim" style={{ animationDuration: `${STEP_SECONDS}s` }} /></div>
        </div>
      </div>
    );
  return { begin, approve, back, newTest, newProto, ui };
}
export type CardFlow = ReturnType<typeof useCardFlow>;

// ---------------------------------------------------------------- ダイアログ

function Modal({ title, children, foot, wide }: { title: string; children: React.ReactNode; foot: React.ReactNode; wide?: boolean }) {
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`modal${wide ? ' wide' : ''}`}>
        <div className="modal-head"><h2>{title}</h2></div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{foot}</div>
      </div>
    </div>
  );
}
function F({ label, v, set, type = 'text', span }: { label: string; v: unknown; set: (v: string) => void; type?: string; span?: boolean }) {
  const id = `fl-${label}`;
  return <div className={`field${span ? ' span2' : ''}`}><label htmlFor={id}>{label}</label>{type === 'area' ? <textarea id={id} className="input" rows={2} value={String(v ?? '')} onChange={(e) => set(e.target.value)} /> : <input id={id} className="input" type={type} value={String(v ?? '')} onChange={(e) => set(e.target.value)} />}</div>;
}

/** 試作依頼書（依頼書WFの中身） */
function ProtoDialog({ data, id, onCancel, onSubmit }: { data: DemoData; id: string; onCancel: () => void; onSubmit: (f: Row) => void }) {
  const c = cardOf(data, id)!;
  const r = protoOf(data, id);
  const cads = sheet(data, 'CADデータ').filter((x) => x['プロジェクト'] === c['プロジェクトID'] && x['区分'] !== 'STD');
  const [f, setF] = useState<Row>(() => ({ 品目: r?.['品目'] ?? c['タイトル'], 数量: r?.['数量'] ?? 2, 希望納期: r?.['希望納期'] || c['予定日'] || addDays(DEMO_TODAY, 14), 依頼先候補: r?.['依頼先候補'] ?? '架空精機', '材質・表面処理': r?.['材質・表面処理'] ?? '', 備考: r?.['備考'] ?? '', 対象CAD: r?.['対象CAD'] || c['対象CAD'] || '', 版: r?.['版'] || c['版'] || '' }));
  const ok = f['品目'] && Number(f['数量']) > 0 && f['希望納期'] && f['対象CAD'];
  return (
    <Modal wide title="試作依頼書（依頼書WF）" foot={<><button type="button" className="btn" onClick={onCancel}>キャンセル</button><button type="button" className="btn primary" disabled={!ok} onClick={() => onSubmit(f)}>依頼書WFを申請</button></>}>
      <p className="muted small">設計責任者が承認すると、対象CADがSTEPに変換されて試作管理係に届きます。見積のやり取りはメールなど外で行います。</p>
      <div className="form-grid">
        <F label="品目" v={f['品目']} set={(v) => setF({ ...f, 品目: v })} />
        <F label="数量" type="number" v={f['数量']} set={(v) => setF({ ...f, 数量: Number(v) })} />
        <F label="希望納期" type="date" v={f['希望納期']} set={(v) => setF({ ...f, 希望納期: v })} />
        <F label="依頼先候補" v={f['依頼先候補']} set={(v) => setF({ ...f, 依頼先候補: v })} />
        <F label="材質・表面処理" v={f['材質・表面処理']} set={(v) => setF({ ...f, '材質・表面処理': v })} />
        <F label="備考" v={f['備考']} set={(v) => setF({ ...f, 備考: v })} />
        <div className="field span2"><label htmlFor="fl-cad">対象CAD（版）</label>
          <select id="fl-cad" className="input" value={String(f['対象CAD'])} onChange={(e) => { const x = cads.find((y) => y['ファイル名'] === e.target.value); setF({ ...f, 対象CAD: e.target.value, 版: x?.['版'] ?? '' }); }}>
            <option value="">選んでください</option>
            {cads.filter((x) => x['区分'] === 'ASSY' || x['ファイル名'] === f['対象CAD']).map((x) => <option key={String(x['ファイル名'])} value={String(x['ファイル名'])}>{x['ファイル名']}（版{x['版']}・{x['品名']}）</option>)}
          </select>
        </div>
      </div>
    </Modal>
  );
}

/** 試作発注WF：見積の結果（発注先・金額・納期）を入れて、上長の承認を申請する */
function OrderDialog({ data, id, onCancel, onSubmit }: { data: DemoData; id: string; onCancel: () => void; onSubmit: (f: Row) => void }) {
  const r = protoOf(data, id);
  const cands = String(r?.['依頼先候補'] ?? '').split(/[、,]/).map((x) => x.trim()).filter(Boolean);
  const [f, setF] = useState<Row>({ 発注先: cands[0] ?? '架空精機', 見積金額: 184000, 納期回答: String(r?.['希望納期'] || addDays(DEMO_TODAY, 10)), 発注メモ: '' });
  return (
    <Modal title="試作発注WF" foot={<><button type="button" className="btn" onClick={onCancel}>キャンセル</button><button type="button" className="btn primary" disabled={!f['発注先'] || !f['納期回答']} onClick={() => onSubmit(f)}>発注WFを申請</button></>}>
      <dl className="kv small"><dt>品目</dt><dd>{r?.['品目']}（{r?.['数量']}）</dd><dt>STEP</dt><dd className="mono">{r?.['STEP'] || '—'}</dd><dt>希望納期</dt><dd>{r?.['希望納期']}</dd></dl>
      <p className="muted small">見積のやり取りはメールなど外で行い、ここには決まった結果だけを入れます。試作管理 上長が承認すると「発注済」になります。</p>
      <div className="form-grid">
        <div className="field"><label htmlFor="fl-vendor">発注先</label>
          <input id="fl-vendor" className="input" list="fl-vendors" value={String(f['発注先'])} onChange={(e) => setF({ ...f, 発注先: e.target.value })} />
          <datalist id="fl-vendors">{cands.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <F label="見積金額（円）" type="number" v={f['見積金額']} set={(v) => setF({ ...f, 見積金額: Number(v) })} />
        <F label="納期回答" type="date" v={f['納期回答']} set={(v) => setF({ ...f, 納期回答: v })} />
        <F label="メモ" v={f['発注メモ']} set={(v) => setF({ ...f, 発注メモ: v })} />
      </div>
    </Modal>
  );
}

/** 試験依頼書：納品を確認した試作から、試験部へ（1つの試作から何件でも） */
function TestDialog({ data, protoId, later, onCancel, onSubmit }: { data: DemoData; protoId: string; later?: boolean; onCancel: () => void; onSubmit: (f: Row) => void }) {
  const r = protoOf(data, protoId);
  const [f, setF] = useState<Row>({ 試験名: '減衰力特性の確認', 種類: '減衰力', 対象: `${r?.['品目'] ?? ''}（試作品）`, 条件: 'ピストン速度 0.1〜0.6 m/s、伸び側・圧側とも最弱〜最強', 判定基準: '伸び側 300〜1,500N、圧側 200〜1,100N（0.3 m/s）', 希望時期: addDays(DEMO_TODAY, 7) });
  const presets: Record<string, Row> = {
    減衰力: { 試験名: '減衰力特性の確認', 条件: 'ピストン速度 0.1〜0.6 m/s、伸び側・圧側とも最弱〜最強', 判定基準: '伸び側 300〜1,500N、圧側 200〜1,100N（0.3 m/s）' },
    耐久: { 試験名: 'ストローク耐久（20万回）', 条件: '振幅 ±40mm・2Hz・20万回', 判定基準: 'オイル漏れ・異音なし、減衰力の低下 10%以内' },
    ばね特性: { 試験名: 'ばね定数の確認', 条件: 'たわみ 0〜100mm', 判定基準: 'ばね定数 9.5±0.3 N/mm' },
    強度: { 試験名: 'アウターチューブ 静的強度', 条件: '最大 50kN まで静的に負荷', 判定基準: '安全率 1.5 以上' },
    環境: { 試験名: '低温・塩水噴霧', 条件: '−20℃ 24時間、塩水噴霧 240時間', 判定基準: '作動良好、赤さびなし' },
    機能: { 試験名: '組付け・作動の確認', 条件: '車体に取り付けて作動', 判定基準: '干渉・異音なし' },
  };
  return (
    <Modal wide title={later ? '試験依頼書を書く（納品を確認しました）' : '試験依頼書を書く'} foot={<><button type="button" className="btn" onClick={onCancel}>{later ? 'あとで書く' : 'キャンセル'}</button><button type="button" className="btn primary" disabled={!f['試験名']} onClick={() => onSubmit(f)}>試験依頼書を出す</button></>}>
      <p className="muted small">設計責任者が承認すると、試験部に届きます。1つの試作から、試験依頼書はいくつでも出せます。</p>
      <div className="field"><span className="lbl">試験の種類</span>
        <div className="chips">{TEST_KINDS.map((k) => <button key={k} type="button" className={`chip-btn${f['種類'] === k ? ' on' : ''}`} aria-pressed={f['種類'] === k} onClick={() => setF({ ...f, 種類: k, ...presets[k] })}>{k}</button>)}</div>
      </div>
      <div className="form-grid">
        <F label="試験名" v={f['試験名']} set={(v) => setF({ ...f, 試験名: v })} />
        <F label="希望時期" type="date" v={f['希望時期']} set={(v) => setF({ ...f, 希望時期: v })} />
        <F label="対象" v={f['対象']} set={(v) => setF({ ...f, 対象: v })} span />
        <F label="条件" type="area" v={f['条件']} set={(v) => setF({ ...f, 条件: v })} span />
        <F label="判定基準" type="area" v={f['判定基準']} set={(v) => setF({ ...f, 判定基準: v })} span />
      </div>
    </Modal>
  );
}

/** 号機の予約：号機×日付のカレンダーで空きを見て、期間を選ぶ */
function BookDialog({ data, id, onCancel, onSubmit }: { data: DemoData; id: string; onCancel: () => void; onSubmit: (machine: string, s: string, e: string) => void }) {
  const t = testOf(data, id);
  const ms = machinesOf(data);
  const fit = ms.find((m) => machineFits(m, String(t?.['種類'] ?? ''))) ?? ms[0];
  const [machine, setMachine] = useState(String(fit?.['号機'] ?? ''));
  const start0 = (() => { let s = String(t?.['希望時期'] || addDays(DEMO_TODAY, 3)); for (let i = 0; i < 60 && overlaps(data, machine, s, addDays(s, 2), id).length; i++) s = addDays(s, 1); return s; })();
  const [s, setS] = useState(start0);
  const [e, setE] = useState(addDays(start0, 2));
  const m = ms.find((x) => x['号機'] === machine);
  const clash = overlaps(data, machine, s, e, id);
  const ok = machine && s && e && s <= e && clash.length === 0;
  return (
    <Modal wide title="試験機を予約する" foot={<><button type="button" className="btn" onClick={onCancel}>キャンセル</button><button type="button" className="btn primary" disabled={!ok} onClick={() => onSubmit(machine, s, e)}>予約して「試験予定」へ</button></>}>
      <dl className="kv small"><dt>試験</dt><dd>{t?.['試験名']}（{t?.['種類']}）</dd><dt>条件</dt><dd>{t?.['条件']}</dd><dt>希望時期</dt><dd>{t?.['希望時期'] || '—'}</dd></dl>
      <BookingCalendar data={data} from={addDays(DEMO_TODAY, -3)} days={35} pick={{ machine, s, e }} onPick={(mm, d) => { setMachine(mm); if (d < s || mm !== machine) { setS(d); setE(addDays(d, Math.max(0, (Date.parse(e) - Date.parse(s)) / 864e5))); } else if (d === s) { setE(d); } else setE(d); }} />
      <div className="form-grid">
        <div className="field"><label htmlFor="bk-m">号機</label>
          <select id="bk-m" className="input" value={machine} onChange={(ev) => setMachine(ev.target.value)}>
            {ms.map((x) => <option key={String(x['号機'])} value={String(x['号機'])}>{x['号機']} {x['名称']}{machineFits(x, String(t?.['種類'] ?? '')) ? '' : '（種類が合いません）'}</option>)}
          </select>
        </div>
        <div className="field"><span className="lbl">期間</span><span className="range"><input className="input sm" type="date" aria-label="開始" value={s} onChange={(ev) => setS(ev.target.value)} />〜<input className="input sm" type="date" aria-label="終了" value={e} onChange={(ev) => setE(ev.target.value)} /></span></div>
      </div>
      {m && <MachineSpec m={m} />}
      {!machineFits(m, String(t?.['種類'] ?? '')) && <p className="warn small">⚠ この号機の試験の種類は「{m?.['試験の種類']}」です。依頼の「{t?.['種類']}」に合っているか確かめてください。</p>}
      {clash.length > 0 && <p className="warn small">この期間は「{clash.map((b) => b['内容']).join('、')}」で予約済みです。別の日にしてください。</p>}
      <p className="muted small">カレンダーのマスをクリックすると、号機と開始日を選べます。もう一度クリックすると終了日になります。</p>
    </Modal>
  );
}

export function MachineSpec({ m }: { m: Row }) {
  const keys = ['試験の種類', '最大荷重kN', 'ストロークmm', '速度・周波数', '温度', 'その他'];
  return (
    <div className="machine-spec">
      <b className="small">{m['号機']} {m['名称']} のスペック（どこまでの試験ができるか）</b>
      <dl className="kv small">{keys.filter((k) => m[k] !== '' && m[k] !== undefined).map((k) => <Fragment key={k}><dt>{k.replace('kN', '（kN）').replace('mm', '（mm）')}</dt><dd>{String(m[k])}</dd></Fragment>)}</dl>
    </div>
  );
}

/** 号機×日付のカレンダー（予約状況の画面と、予約のダイアログで使う） */
export function BookingCalendar({ data, from, days, pick, onPick, onOpen }: { data: DemoData; from: string; days: number; pick?: { machine: string; s: string; e: string }; onPick?: (machine: string, day: string) => void; onOpen?: (cardId: string) => void }) {
  const ms = machinesOf(data);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const wd = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
  return (
    <div className="bk-cal" style={{ gridTemplateColumns: `150px repeat(${days}, minmax(22px, 1fr))` }}>
      <div className="bk-corner" />
      {dates.map((d) => <div key={d} className={`bk-day${wd(d) === 0 || wd(d) === 6 ? ' off' : ''}${d === DEMO_TODAY ? ' today' : ''}`}>{d.slice(8) === '01' || d === from ? <b>{Number(d.slice(5, 7))}月</b> : null}<span>{Number(d.slice(8))}</span></div>)}
      {ms.map((m) => {
        const mm = String(m['号機']);
        const bs = bookingsOf(data, mm);
        return [
          <div key={`${mm}-h`} className="bk-m" title={String(m['試験の種類'])}><b>{mm}</b><span className="muted small ellipsis">{m['名称']}</span></div>,
          ...dates.map((d) => {
            const b = bs.find((x) => String(x['開始']) <= d && d <= String(x['終了']));
            const sel = pick && pick.machine === mm && pick.s <= d && d <= pick.e;
            const first = b && String(b['開始']) === d;
            return (
              <button key={`${mm}-${d}`} type="button" className={`bk-cell${wd(d) === 0 || wd(d) === 6 ? ' off' : ''}${b ? (b['プロジェクトID'] ? ' busy' : ' other') : ''}${sel ? ' sel' : ''}`}
                title={b ? `${b['内容']}（${b['開始']} 〜 ${b['終了']}）` : `${mm} ${d}`}
                onClick={() => { if (b && b['カードID'] && onOpen) onOpen(String(b['カードID'])); else onPick?.(mm, d); }}>
                {first ? <span className="bk-label">{String(b!['内容'])}</span> : null}
              </button>
            );
          }),
        ];
      })}
    </div>
  );
}

/** 試験の結果：判定・結果と、試験タブに入れるデータと画像 */
function ResultDialog({ data, id, onCancel, onSubmit }: { data: DemoData; id: string; onCancel: () => void; onSubmit: (f: { 判定: string; 結果: string; data: string; dataName: string; images: string[] }) => void }) {
  const t = testOf(data, id);
  const smp = sampleData(String(t?.['種類'] ?? ''));
  const [judge, setJudge] = useState('合格');
  const [res, setRes] = useState(smp.result);
  const [imgs, setImgs] = useState<string[]>(smp.images);
  const grid = smp.tsv.split('\n').map((r) => r.split('\t'));
  return (
    <Modal wide title="試験の結果を入れる" foot={<><button type="button" className="btn" onClick={onCancel}>キャンセル</button><button type="button" className="btn primary" onClick={() => onSubmit({ 判定: judge, 結果: res, data: smp.tsv, dataName: smp.name, images: imgs })}>「試験終了」にする</button></>}>
      <dl className="kv small"><dt>試験</dt><dd>{t?.['試験名']}（{t?.['種類']}）</dd><dt>号機</dt><dd>{t?.['号機']}・{t?.['実施日']} 〜 {t?.['終了日']}</dd><dt>判定基準</dt><dd>{t?.['判定基準']}</dd></dl>
      <div className="form-grid">
        <div className="field"><label htmlFor="rs-j">判定</label><select id="rs-j" className="input" value={judge} onChange={(e) => setJudge(e.target.value)}>{['合格', '条件付き合格', '不合格'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <F label="結果" v={res} set={setRes} />
      </div>
      <b className="small">試験タブに入れるデータ（見本）：📊 {smp.name}</b>
      <div className="table-wrap"><table className="mini"><thead><tr>{grid[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>{grid.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
      <b className="small">画像（見本）</b>
      <div className="chips">{smp.images.map((x) => <button key={x} type="button" className={`chip-btn${imgs.includes(x) ? ' on' : ''}`} aria-pressed={imgs.includes(x)} onClick={() => setImgs(imgs.includes(x) ? imgs.filter((y) => y !== x) : [...imgs, x])}>🖼 {x}</button>)}</div>
      <p className="muted small">デモでは、データと画像は見本です。製品版では試験機のデータファイルや写真をここに入れます。</p>
    </Modal>
  );
}
