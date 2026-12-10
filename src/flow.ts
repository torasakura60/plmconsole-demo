// 試作手配と試験の流れ（設計書 v1.1 §11.6・§11.8 手順4〜12）
// 依頼書WF → STEP → 見積 → 発注WF → 発注済 → 納品済 → 納品確認済 → 試験依頼書 → 試験部確認 → 号機の予約 → 試験中 → 試験終了 → 結果確認済
import { DemoData, Row } from './data';
import { cardOf, DEMO_TODAY, LANE_COLUMNS, moveCard } from './kanban';
import { addDocTo, clone, now, projectOf, sheet } from './store';

export const PROTO_FIELDS = ['品目', '数量', '希望納期', '依頼先候補', '材質・表面処理', '備考', '対象CAD', '版'] as const;
export const TEST_KINDS = ['減衰力', '耐久', 'ばね特性', '強度', '環境', '機能'];

const upsert = (d: DemoData, name: string, key: string, id: string, patch: Row) => {
  const rows = sheet(d, name);
  const r = rows.find((x) => x[key] === id);
  if (r) Object.assign(r, patch); else d[name] = [...rows, { [key]: id, ...patch }];
};
const move = (d: DemoData, id: string, to: string, user: string) => moveCard(d, id, to, user);
const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export const protoOf = (d: DemoData, id: string) => sheet(d, '試作依頼').find((r) => r['カードID'] === id);
export const testOf = (d: DemoData, id: string) => sheet(d, '試験依頼').find((r) => r['カードID'] === id);

/** 試作依頼書を書いて依頼書WFを申請する（→ 設計責任者承認） */
export function submitProto(src: DemoData, id: string, f: Row, user: string) {
  const d = clone(src);
  upsert(d, '試作依頼', 'カードID', id, { ...f, 申請者: user, 申請日: DEMO_TODAY });
  const c = cardOf(d, id);
  if (c) { c['予定日'] = f['希望納期'] || c['予定日']; if (f['対象CAD']) { c['対象CAD'] = f['対象CAD']; c['版'] = f['版']; } }
  return move(d, id, '設計責任者承認', user);
}

/** 設計カードから試作依頼書を書き始める：つながった試作手配のカードを「依頼書作成」に作る */
export function createProtoCard(src: DemoData, designId: string, user: string) {
  const d = clone(src);
  const c = cardOf(d, designId);
  if (!c) return { data: src, id: '' };
  const max = Math.max(0, ...sheet(d, 'カンバン').map((x) => Number(String(x['カードID']).replace(/\D/g, '')) || 0));
  const id = `K-${String(max + 1).padStart(4, '0')}`;
  d['カンバン'] = [...sheet(d, 'カンバン'), { カードID: id, プロジェクトID: c['プロジェクトID'], レーン: '試作手配', 列: '依頼書作成', タイトル: `${c['タイトル']} 試作`, 担当者: user, 対象CAD: c['対象CAD'], 版: c['版'], 予定日: '', 設計変更あり: 0, 作成者: user, 作成日時: now(), 更新日時: now() }];
  d['カード連携'] = [...sheet(d, 'カード連携'), { 元カードID: designId, 先カードID: id }];
  return { data: d, id };
}

/** 依頼書WFの承認：対象CADをSTEPに変換して、ドキュメントの「試作・試験」に置く（見本）。カードは「見積」へ */
export function approveProto(src: DemoData, id: string, user: string) {
  const d = clone(src);
  const c = cardOf(d, id);
  const r = protoOf(d, id);
  if (!c) return src;
  const file = String(r?.['対象CAD'] || c['対象CAD'] || '');
  const stp = file ? `${file.replace(/\.[^.]+$/, '')}_v${r?.['版'] || c['版'] || 1}.stp` : '';
  if (stp) {
    addDocTo(d, String(c['プロジェクトID']), '試作・試験', stp, 'STEP',
      `<h2>STEP変換の結果（見本）</h2><p>${file} 版${r?.['版'] || c['版'] || 1} を STEP AP242 に変換しました。試作管理係がメーカーへ送るデータです。</p><ul><li>形式：STEP AP242（ISO 10303-242）</li><li>単位：mm</li><li>試作依頼：${c['タイトル']}（${id}）</li></ul><p>デモでは中身のない見本です。製品版は変換サーバーが作ります。</p>`, user);
    upsert(d, '試作依頼', 'カードID', id, { STEP: stp, 承認者: user, 承認日: DEMO_TODAY });
  }
  return move(d, id, '見積', user);
}

/** 試作発注WFを申請する（試作管理係 → 試作管理 上長） */
export function submitOrder(src: DemoData, id: string, f: Row, user: string) {
  const d = clone(src);
  upsert(d, '試作依頼', 'カードID', id, { 発注先: f['発注先'], 見積金額: f['見積金額'], 納期回答: f['納期回答'], 発注メモ: f['発注メモ'] ?? '', 発注申請者: user });
  return move(d, id, '発注承認', user);
}

/** 発注WFの承認：発注日と納品日が決まり「発注済」へ。カードの予定日は納品日 */
export function approveOrder(src: DemoData, id: string, user: string) {
  const d = clone(src);
  const r = protoOf(d, id);
  const c = cardOf(d, id);
  const due = String(r?.['納期回答'] || addDays(DEMO_TODAY, 10));
  upsert(d, '試作依頼', 'カードID', id, { 発注日: DEMO_TODAY, 納品日: due, 発注承認者: user });
  if (c) c['予定日'] = due;
  return move(d, id, '発注済', user);
}

/** WFの差戻し：1つ前の列へ戻す */
export function sendBackCard(src: DemoData, id: string, user: string, comment: string) {
  const c = cardOf(src, id);
  if (!c) return src;
  const cols = LANE_COLUMNS[c['レーン'] as keyof typeof LANE_COLUMNS];
  const prev = cols[cols.indexOf(String(c['列'])) - 1];
  const d = prev ? move(src, id, prev, user) : clone(src);
  const x = cardOf(d, id);
  if (x) x['差戻し'] = comment || '差し戻しました';
  return d;
}

/** 試験依頼書を書く：試作のカードにつながった試験のカードを作る（1つの試作から何件でも） */
export function createTestCard(src: DemoData, protoId: string, f: Row, user: string) {
  const d = clone(src);
  const p = cardOf(d, protoId);
  if (!p) return { data: src, id: '' };
  const max = Math.max(0, ...sheet(d, 'カンバン').map((c) => Number(String(c['カードID']).replace(/\D/g, '')) || 0));
  const id = `K-${String(max + 1).padStart(4, '0')}`;
  d['カンバン'] = [...sheet(d, 'カンバン'), { カードID: id, プロジェクトID: p['プロジェクトID'], レーン: '試験', 列: '依頼書作成', タイトル: f['試験名'], 担当者: user, 対象CAD: p['対象CAD'], 版: p['版'], 予定日: f['希望時期'] || '', 設計変更あり: 0, 作成者: user, 作成日時: now(), 更新日時: now() }];
  d['カード連携'] = [...sheet(d, 'カード連携'), { 元カードID: protoId, 先カードID: id }];
  d['試験依頼'] = [...sheet(d, '試験依頼'), { カードID: id, 試験名: f['試験名'], 種類: f['種類'], 対象: f['対象'], 条件: f['条件'], 判定基準: f['判定基準'], 希望時期: f['希望時期'] || '', 号機: '', 実施日: '', 終了日: '', 判定: '', 結果: '', 依頼者: user, 依頼日: DEMO_TODAY }];
  return { data: d, id };
}

/** 試験依頼書の承認（設計責任者）→ 試験部確認 */
export const approveTest = (src: DemoData, id: string, user: string) => {
  const d = move(src, id, '試験部確認', user);
  upsert(d, '試験依頼', 'カードID', id, { 承認者: user, 承認日: DEMO_TODAY });
  return d;
};

// ---- 試験機の予約 ----
export const machinesOf = (d: DemoData) => sheet(d, '試験機');
export const bookingsOf = (d: DemoData, machine?: string) => sheet(d, '試験機予約').filter((b) => !machine || b['号機'] === machine);
/** その号機でその試験ができるか（試験の種類が号機の「試験の種類」に入っているか） */
export function machineFits(m: Row | undefined, kind: string) {
  if (!m || !kind) return true;
  const key = kind === 'ばね特性' ? 'ばね' : kind === '機能' ? '' : kind;
  return !key || String(m['試験の種類'] ?? '').includes(key);
}
export function overlaps(d: DemoData, machine: string, s: string, e: string, except = '') {
  return bookingsOf(d, machine).filter((b) => b['カードID'] !== except && !(String(b['終了']) < s || String(b['開始']) > e));
}
/** 号機を予約して「試験予定」へ */
export function bookMachine(src: DemoData, id: string, machine: string, s: string, e: string, user: string) {
  const d = clone(src);
  const c = cardOf(d, id);
  if (!c) return src;
  const t = testOf(d, id);
  const max = Math.max(0, ...sheet(d, '試験機予約').map((b) => Number(String(b['予約ID']).replace(/\D/g, '')) || 0));
  d['試験機予約'] = [...sheet(d, '試験機予約').filter((b) => b['カードID'] !== id), { 予約ID: `B-${String(max + 1).padStart(4, '0')}`, 号機: machine, 開始: s, 終了: e, プロジェクトID: c['プロジェクトID'], カードID: id, 内容: t?.['試験名'] ?? c['タイトル'], 予約者: user }];
  upsert(d, '試験依頼', 'カードID', id, { 号機: machine, 実施日: s, 終了日: e, 担当: user });
  c['予定日'] = e;
  return move(d, id, '試験予定', user);
}

/** 試験の結果を入れて「試験終了」へ。データと画像は試験タブ（試験添付）に入る */
export function finishTest(src: DemoData, id: string, f: { 判定: string; 結果: string; data: string; dataName: string; images: string[] }, user: string) {
  const d = clone(src);
  upsert(d, '試験依頼', 'カードID', id, { 判定: f.判定, 結果: f.結果, 担当: user });
  const rows = sheet(d, '試験添付');
  let n = Math.max(0, ...rows.map((r) => Number(String(r['添付ID']).replace(/\D/g, '')) || 0));
  const add: Row[] = [];
  if (f.data) add.push({ 添付ID: `A-${String(++n).padStart(4, '0')}`, カードID: id, 種類: 'データ', 名前: f.dataName, 内容: f.data });
  for (const img of f.images) add.push({ 添付ID: `A-${String(++n).padStart(4, '0')}`, カードID: id, 種類: '画像', 名前: img, 内容: '' });
  d['試験添付'] = [...rows, ...add];
  return move(d, id, '試験終了', user);
}

/** 試験の種類ごとの、結果データの見本（タブ区切り） */
export function sampleData(kind: string): { name: string; tsv: string; images: string[]; result: string } {
  const T = (r: (string | number)[][]) => r.map((x) => x.join('\t')).join('\n');
  switch (kind) {
    case '減衰力': return { name: '減衰力測定結果.xlsx', tsv: T([['ピストン速度(m/s)', '伸び側 最弱(N)', '伸び側 最強(N)', '圧側 最弱(N)', '圧側 最強(N)'], ['0.1', 120, 640, 90, 470], ['0.3', 290, 1480, 190, 1080], ['0.6', 430, 1920, 300, 1450]]), images: ['減衰力波形.png', '取付状態.jpg'], result: '0.3 m/s で伸び側 290〜1,480N、圧側 190〜1,080N。目標の幅に入っている' };
    case '耐久': return { name: '耐久試験ログ.xlsx', tsv: T([['回数', '減衰力(N)', 'オイル漏れ', '異音'], [0, 1520, 'なし', 'なし'], [100000, 1495, 'なし', 'なし'], [200000, 1460, 'なし', 'なし']]), images: ['試験後のシール.jpg', '加振機の取付.jpg'], result: '20万回完了。オイル漏れ・異音なし。減衰力の低下 4%（許容 10%）' };
    case 'ばね特性': return { name: 'ばね特性.xlsx', tsv: T([['たわみ(mm)', '荷重(N)'], [20, 185], [60, 560], [100, 940]]), images: ['ばね特性グラフ.png'], result: 'ばね定数 9.4 N/mm（目標 9.5±0.3）' };
    case '強度': return { name: '強度試験結果.xlsx', tsv: T([['試験片', '最大荷重(kN)', '変位(mm)', '判定'], ['No.1', 48.6, 3.1, '合格'], ['No.2', 47.9, 3.0, '合格']]), images: ['破断面.jpg'], result: '最大荷重 47.9kN 以上で降伏。安全率 1.8（目標 1.5）' };
    case '環境': return { name: '環境試験結果.xlsx', tsv: T([['条件', '時間(h)', '外観', '作動'], ['−20℃', 24, '異常なし', '良'], ['80℃・95%', 96, '異常なし', '良'], ['塩水噴霧', 240, '白さび わずか', '良']]), images: ['塩水噴霧後.jpg'], result: '低温・高温高湿で作動良好。塩水噴霧 240時間で白さびわずか（許容内）' };
    default: return { name: '確認結果.xlsx', tsv: T([['項目', '結果'], ['組付け', '良'], ['作動', '良']]), images: ['確認状況.jpg'], result: '確認項目すべて良' };
  }
}

/** 試験のカードを、PDFのテンプレート（Report.tsx）が読む形にする */
export function reportRow(d: DemoData, id: string): Row | null {
  const c = cardOf(d, id);
  const t = testOf(d, id);
  if (!c || !t) return null;
  const m = machinesOf(d).find((x) => x['号機'] === t['号機']);
  const data = sheet(d, '試験添付').find((a) => a['カードID'] === id && a['種類'] === 'データ');
  const pj = projectOf(d, String(c['プロジェクトID']));
  return {
    試験ID: id, プロジェクトID: c['プロジェクトID'], 依頼者: t['依頼者'] || c['担当者'], 担当: t['担当'] || 'shichiro', 試験名: t['試験名'], 種類: t['種類'],
    対象: t['対象'] || `${c['対象CAD']} 版${c['版']}`, 装置: m ? `${m['号機']} ${m['名称']}` : t['号機'], 開始: t['実施日'], 終了: t['終了日'],
    結果データ: data?.['内容'] ?? '', 判定: t['判定'], 結果: t['結果'], 機種: pj?.['機種'] ?? '',
  };
}
