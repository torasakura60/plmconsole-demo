// 画面の操作でデモデータ（Excelのシート）を書き換える処理
import { DemoData, Row } from './data';

export const TOP_FILE = 'FS_FRONT_SUSPENSION.CATProduct';
export const FS_FOLDER = '全社/製品開発/フロントサスペンション';

export function now() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const sheet = (d: DemoData, name: string): Row[] => d[name] ?? [];
const clone = (d: DemoData): DemoData => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));

export function info(d: DemoData, key: string) {
  return String(sheet(d, '情報').find((r) => r['項目'] === key)?.['値'] ?? '');
}
function setInfo(d: DemoData, key: string, value: string) {
  const rows = sheet(d, '情報');
  const r = rows.find((x) => x['項目'] === key);
  if (r) r['値'] = value; else d['情報'] = [...rows, { 項目: key, 値: value }];
}

export const cadOf = (d: DemoData, file: string) => sheet(d, 'CADデータ').find((r) => r['ファイル名'] === file);
export const localOf = (d: DemoData, file: string) => sheet(d, 'ローカルPC').find((r) => r['ファイル名'] === file);
export const checkoutOf = (d: DemoData, file: string) => sheet(d, '取出').find((r) => r['ファイル名'] === file);
export const userName = (d: DemoData, id: string) => String(sheet(d, 'ユーザ').find((u) => u['ユーザID'] === id)?.['氏名'] ?? id);

// 構成：ある親の下にあるファイルをすべて（重複なし）
export function descendants(d: DemoData, top: string): string[] {
  const out = new Set<string>([top]);
  const queue = [top];
  const rows = sheet(d, '構成');
  while (queue.length) {
    const p = queue.shift()!;
    for (const r of rows) if (r['親ファイル'] === p && !out.has(String(r['子ファイル']))) { out.add(String(r['子ファイル'])); queue.push(String(r['子ファイル'])); }
  }
  return [...out];
}
export const children = (d: DemoData, parent: string) => sheet(d, '構成').filter((r) => r['親ファイル'] === parent);
export const parents = (d: DemoData, child: string) => sheet(d, '構成').filter((r) => r['子ファイル'] === child && r['親ファイル']);

function history(d: DemoData, file: string, ver: number, action: string, user: string) {
  d['履歴'] = [...sheet(d, '履歴'), { ファイル名: file, 版: ver, 処理: action, 処理者: user, 日時: now() }];
}

function addVersion(d: DemoData, file: string, ver: number, kb: number) {
  d['版履歴'] = [...sheet(d, '版履歴'), { ファイル名: file, 版: ver, 区分: '通常', 登録日: now().slice(0, 10), サイズKB: kb }];
}

/** 新規チェックイン：アセンブリを構成ごと登録する */
export function registerAssembly(src: DemoData, top: string, user: string, keepAsReference: boolean): DemoData {
  const d = clone(src);
  const files = descendants(d, top).filter((f) => !cadOf(d, f));
  const t = now();
  for (const f of files) {
    const l = localOf(d, f);
    if (!l) continue;
    d['CADデータ'].push({ ファイル名: f, 品名: l['品名'], CAD: l['CAD'], 区分: l['区分'], 品番: l['品番'], 版: 1, 状態: '登録済', フォルダ: FS_FOLDER, 登録者: user, 登録日: t.slice(0, 10) });
    history(d, f, 1, '新規チェックイン', user);
    addVersion(d, f, 1, Number(l['サイズKB'] ?? 0));
    if (keepAsReference) d['取出'] = [...sheet(d, '取出'), { ファイル名: f, 版: 1, 取出方法: '参照取出', 取出者: user, 取出日時: t, 同期: '未判定' }];
  }
  return d;
}

export function checkout(src: DemoData, file: string, user: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  if (!c) return src;
  c['状態'] = '編集中';
  const rows = sheet(d, '取出').filter((r) => r['ファイル名'] !== file);
  d['取出'] = [{ ファイル名: file, 版: c['版'], 取出方法: 'チェックアウト', 取出者: user, 取出日時: now(), 同期: '未判定' }, ...rows];
  const l = localOf(d, file);
  if (l) { l['存在'] = 1; l['編集済'] = 0; }
  history(d, file, Number(c['版']), 'チェックアウト', user);
  return d;
}

export function editLocally(src: DemoData, file: string): DemoData {
  const d = clone(src);
  const l = localOf(d, file);
  if (l) { l['編集済'] = 1; l['更新日時'] = now(); l['存在'] = 1; }
  return d;
}

export function deleteLocally(src: DemoData, file: string): DemoData {
  const d = clone(src);
  const l = localOf(d, file);
  if (l) l['存在'] = 0;
  return d;
}

/** 同期：PC上のファイルとPDMの記録を比べる。ボタンを押したときだけ実行する */
export function sync(src: DemoData): DemoData {
  const d = clone(src);
  for (const r of sheet(d, '取出')) {
    const l = localOf(d, String(r['ファイル名']));
    const c = cadOf(d, String(r['ファイル名']));
    if (!l || Number(l['存在']) === 0) r['同期'] = 'PCにファイルなし';
    else if (Number(l['編集済']) === 1) r['同期'] = 'ローカル更新あり';
    else if (c && Number(c['版']) > Number(r['版'])) r['同期'] = 'PDMに新しい版';
    else r['同期'] = '一致';
  }
  setInfo(d, '最終同期日時', now());
  return d;
}

export function checkin(src: DemoData, file: string, user: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  const r = checkoutOf(d, file);
  if (!c || !r || r['取出方法'] !== 'チェックアウト') return src;
  const ver = Number(c['版']) + 1;
  c['版'] = ver; c['状態'] = '登録済';
  r['取出方法'] = '参照取出'; r['版'] = ver; r['取出日時'] = now(); r['同期'] = '一致';
  const l = localOf(d, file);
  if (l) l['編集済'] = 0;
  history(d, file, ver, 'チェックイン', user);
  addVersion(d, file, ver, Number(l?.['サイズKB'] ?? 0));
  if (info(d, '自動整理') === '1') autoPrune(d, file, Number(info(d, '保存世代数') || 3), user);
  return d;
}

export function requestApproval(src: DemoData, file: string, route: string, extra: string[], comment: string, user: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  if (!c) return src;
  c['状態'] = '承認待ち';
  const reqs = sheet(d, '承認依頼');
  const id = `R-${String(reqs.length + 1).padStart(4, '0')}`;
  d['承認依頼'] = [{ 依頼ID: id, ファイル名: file, 版: c['版'], ルート: route, 現在段: 1, 依頼者: user, 追加承認者: extra.join(','), 状態: '承認待ち', 依頼日時: now(), コメント: comment }, ...reqs];
  history(d, file, Number(c['版']), '承認依頼', user);
  return d;
}

export function routeNames(d: DemoData) {
  return [...new Set(sheet(d, '承認ルート').filter((r) => Number(r['有効']) !== 0).map((r) => String(r['ルート'])))];
}
export function routeSteps(d: DemoData, route: string) {
  const rows = sheet(d, '承認ルート').filter((r) => r['ルート'] === route && Number(r['有効']) !== 0);
  const steps = [...new Set(rows.map((r) => Number(r['段'])))].sort((a, b) => a - b);
  return steps.map((s) => ({ step: s, approvers: rows.filter((r) => Number(r['段']) === s).map((r) => String(r['承認者'])) }));
}

export function cancelCheckout(src: DemoData, file: string, user: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  const r = checkoutOf(d, file);
  if (!c || !r) return src;
  c['状態'] = '登録済';
  r['取出方法'] = '参照取出';
  const l = localOf(d, file);
  if (l) l['編集済'] = 0;
  history(d, file, Number(c['版']), 'チェックアウト取消', user);
  return d;
}

/** 最新版参照取出：PDMの最新版でPC上のファイルを置き換える */
export function refreshLatest(src: DemoData, file: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  const r = checkoutOf(d, file);
  const l = localOf(d, file);
  if (!c || !r) return src;
  if (l) { l['存在'] = 1; l['編集済'] = 0; l['更新日時'] = now(); }
  r['版'] = c['版']; r['同期'] = '一致';
  return d;
}

// ---- 承認（段階3） ----

export type ApprovalStep = { step: number; approvers: string[]; extra: boolean };

/** 依頼の承認段：ルートの段のあとに、依頼者が追加した承認者が1人1段で続く */
export function requestSteps(d: DemoData, req: Row): ApprovalStep[] {
  const base = routeSteps(d, String(req['ルート'])).map((s) => ({ ...s, extra: false }));
  const extra = String(req['追加承認者'] ?? '').split(',').filter(Boolean);
  return [...base, ...extra.map((u, i) => ({ step: base.length + i + 1, approvers: [u], extra: true }))];
}

export function currentApprovers(d: DemoData, req: Row): string[] {
  if (req['状態'] !== '承認待ち') return [];
  return requestSteps(d, req).find((s) => s.step === Number(req['現在段']))?.approvers ?? [];
}

export const approvalRecords = (d: DemoData, id: string) => sheet(d, '承認記録').filter((r) => r['依頼ID'] === id);

/** 承認：最後の段なら承認済、そうでなければ次の段へ回付する */
export function approve(src: DemoData, id: string, user: string, comment: string): DemoData {
  const d = clone(src);
  const req = sheet(d, '承認依頼').find((r) => r['依頼ID'] === id);
  if (!req || !currentApprovers(d, req).includes(user)) return src;
  const steps = requestSteps(d, req);
  const step = Number(req['現在段']);
  const last = step >= steps.length;
  const t = now();
  d['承認記録'] = [...sheet(d, '承認記録'), { 依頼ID: id, 段: step, 承認者: user, 結果: '承認', コメント: comment, 日時: t }];
  const c = cadOf(d, String(req['ファイル名']));
  if (last) {
    req['状態'] = '承認済'; req['完了日時'] = t;
    if (c) c['状態'] = '承認済';
    const v = sheet(d, '版履歴').find((r) => r['ファイル名'] === req['ファイル名'] && Number(r['版']) === Number(req['版']));
    if (v) v['区分'] = '承認済';
    history(d, String(req['ファイル名']), Number(req['版']), `承認（第${step}段・最終）`, user);
  } else {
    req['現在段'] = step + 1;
    history(d, String(req['ファイル名']), Number(req['版']), `承認（第${step}段）→ 第${step + 1}段へ回付`, user);
  }
  return d;
}

/** 差戻し：依頼を終わらせ、データを登録済に戻す */
export function sendBack(src: DemoData, id: string, user: string, comment: string): DemoData {
  const d = clone(src);
  const req = sheet(d, '承認依頼').find((r) => r['依頼ID'] === id);
  if (!req || !currentApprovers(d, req).includes(user)) return src;
  const step = Number(req['現在段']);
  const t = now();
  d['承認記録'] = [...sheet(d, '承認記録'), { 依頼ID: id, 段: step, 承認者: user, 結果: '差戻し', コメント: comment, 日時: t }];
  req['状態'] = '差戻し'; req['完了日時'] = t;
  const c = cadOf(d, String(req['ファイル名']));
  if (c) c['状態'] = '登録済';
  history(d, String(req['ファイル名']), Number(req['版']), `差戻し（第${step}段）`, user);
  return d;
}

// ---- 管理者（段階4） ----

export function updateRow(src: DemoData, name: string, match: (r: Row) => boolean, patch: Row): DemoData {
  const d = clone(src);
  for (const r of sheet(d, name)) if (match(r)) Object.assign(r, patch);
  return d;
}
export function addRow(src: DemoData, name: string, row: Row): DemoData {
  const d = clone(src);
  d[name] = [...sheet(d, name), row];
  return d;
}
export function removeRows(src: DemoData, name: string, match: (r: Row) => boolean): DemoData {
  const d = clone(src);
  d[name] = sheet(d, name).filter((r) => !match(r));
  return d;
}

export const isApprover = (d: DemoData, id: string) => {
  const u = sheet(d, 'ユーザ').find((x) => x['ユーザID'] === id);
  return !!u && Number(u['承認者フラグ']) === 1 && Number(u['有効']) !== 0;
};

/** 承認ルートの全段（無効も含む）。WFマネージャー用 */
export function allRouteRows(d: DemoData, route: string) {
  return sheet(d, '承認ルート').filter((r) => r['ルート'] === route).sort((a, b) => Number(a['段']) - Number(b['段']));
}
export const allRouteNames = (d: DemoData) => [...new Set(sheet(d, '承認ルート').map((r) => String(r['ルート'])))];

/** 世代整理：最新から keep 世代を残し、それより古い版を消す。承認済の版は残す */
export function pruneTargets(d: DemoData, keep: number) {
  const byFile = new Map<string, Row[]>();
  for (const r of sheet(d, '版履歴')) {
    const f = String(r['ファイル名']);
    byFile.set(f, [...(byFile.get(f) ?? []), r]);
  }
  const remove: Row[] = [], protect: Row[] = [];
  for (const rows of byFile.values()) {
    const sorted = rows.slice().sort((a, b) => Number(b['版']) - Number(a['版']));
    for (const r of sorted.slice(keep)) (r['区分'] === '承認済' ? protect : remove).push(r);
  }
  return { remove, protect };
}

export function prune(src: DemoData, keep: number, user: string): DemoData {
  const d = clone(src);
  const { remove } = pruneTargets(d, keep);
  const key = (r: Row) => `${r['ファイル名']}#${r['版']}`;
  const gone = new Set(remove.map(key));
  d['版履歴'] = sheet(d, '版履歴').filter((r) => !gone.has(key(r)));
  for (const r of remove) history(d, String(r['ファイル名']), Number(r['版']), `旧版を削除（世代整理・${keep}世代）`, user);
  setInfo(d, '保存世代数', String(keep));
  setInfo(d, '最終整理日時', now());
  return d;
}

/** 自動整理：チェックインしたファイルだけ世代整理する */
function autoPrune(d: DemoData, file: string, keep: number, user: string) {
  const vs = sheet(d, '版履歴').filter((r) => r['ファイル名'] === file).sort((a, b) => Number(b['版']) - Number(a['版']));
  const gone = new Set(vs.slice(keep).filter((r) => r['区分'] !== '承認済').map((r) => Number(r['版'])));
  if (!gone.size) return;
  d['版履歴'] = sheet(d, '版履歴').filter((r) => !(r['ファイル名'] === file && gone.has(Number(r['版']))));
  for (const v of gone) history(d, file, v, `旧版を削除（自動整理・${keep}世代）`, user);
}

export function setSetting(src: DemoData, key: string, value: string): DemoData {
  const d = clone(src);
  setInfo(d, key, value);
  return d;
}

/** フォルダの権限：上のフォルダから引き継いだ設定も返す */
export function folderPerms(d: DemoData, folder: string) {
  const own = sheet(d, '権限').filter((r) => r['フォルダ'] === folder);
  const inherited = sheet(d, '権限').filter((r) => folder.startsWith(`${r['フォルダ']}/`) && !own.some((o) => o['対象'] === r['対象']));
  return { own, inherited };
}

// ---- note（段階5） ----

export type Access = 'owner' | '編集' | '参照' | null;

export function parseShare(v: unknown): { user: string; perm: '参照' | '編集' }[] {
  return String(v ?? '').split(',').filter(Boolean).map((x) => {
    const [user, perm] = x.split(':');
    return { user, perm: perm === '編集' ? '編集' : '参照' };
  });
}
export const formatShare = (list: { user: string; perm: string }[]) => list.map((x) => `${x.user}:${x.perm}`).join(',');

export function noteAccess(n: Row, user: string): Access {
  if (n['作成者'] === user) return 'owner';
  return parseShare(n['共有']).find((s) => s.user === user)?.perm ?? null;
}

export function newNoteId(d: DemoData) {
  const max = Math.max(0, ...sheet(d, 'ノート').map((n) => Number(String(n['ページID']).replace(/\D/g, '')) || 0));
  return `N-${String(max + 1).padStart(4, '0')}`;
}

/** ページとその子孫のID */
export function noteDescendants(d: DemoData, id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const n of sheet(d, 'ノート')) if (n['親ID'] === out[i]) out.push(String(n['ページID']));
  return out;
}

/** いくつかのシートを丸ごと差し替える（スケジュールボードから戻ったデータなど） */
export function setSheets(src: DemoData, sheets: Record<string, Row[]>): DemoData {
  const d = clone(src);
  for (const [k, v] of Object.entries(sheets)) d[k] = v.map((r) => ({ ...r }));
  return d;
}

// ---- BOMエディター（段階5） ----

const guessMaterial = (name: string, kind: string) => {
  if (kind === 'ASSY') return '';
  if (kind === 'STD') return /ボルト|ナット|スクリュ|ピン|ワッシャ/.test(name) ? 'SCM435' : /Oリング|シール/.test(name) ? 'NBR' : '';
  if (/チューブ|ブラケット|ホルダ|クランプ|ブリッジ/.test(name)) return 'A6061-T6';
  if (/スプリング/.test(name)) return 'SWOSC-V';
  if (/メタル|ブッシュ/.test(name)) return 'PTFE複合材';
  if (/シール|ガード/.test(name)) return 'NBR';
  return 'S45C';
};
const procurement = (kind: string) => (kind === 'STD' ? '購入' : '内製');
const itemOf = (d: DemoData, file: string) => cadOf(d, file) ?? localOf(d, file);

/** CADの構成からEBOMを作る。同じ部品が別の親で使われていれば別の行にする */
export function buildEbom(src: DemoData, top: string, user: string): DemoData {
  const d = clone(src);
  const rows: Row[] = [];
  let n = 0;
  const walk = (file: string, parent: string, qty: number, path: string) => {
    const it = itemOf(d, file);
    const id = `E${String(++n).padStart(4, '0')}`;
    const kind = String(it?.['区分'] ?? '');
    rows.push({ 製品: top, 行ID: id, 親行ID: parent, 品番: it?.['品番'] ?? '', 品名: it?.['品名'] ?? file, 員数: qty, 手配区分: procurement(kind), 材質: guessMaterial(String(it?.['品名'] ?? ''), kind), 出所: 'CAD', CADファイル: file, 構成パス: `${path}/${file}`, 並び: n });
    for (const c of children(d, file)) walk(String(c['子ファイル']), id, Number(c['員数']) || 1, `${path}/${file}`);
  };
  walk(top, '', 1, '');
  d['EBOM'] = [...sheet(d, 'EBOM').filter((r) => r['製品'] !== top), ...rows];
  setInfo(d, `EBOM版:${top}`, '1');
  setInfo(d, `EBOM作成:${top}`, `${now()} ${user}`);
  return d;
}

/** CADの変更を差分で取り込む：増えた部品は足し、なくなった部品は印を付ける（手動の品目と手入力の属性は残す） */
export function syncEbom(src: DemoData, top: string) {
  const d = clone(src);
  const mine = sheet(d, 'EBOM').filter((r) => r['製品'] === top);
  const byPath = new Map(mine.filter((r) => r['出所'] === 'CAD').map((r) => [String(r['構成パス']), r]));
  const seen = new Set<string>();
  let added = 0, removed = 0;
  let n = Math.max(0, ...mine.map((r) => Number(String(r['行ID']).replace(/\D/g, '')) || 0));
  const walk = (file: string, parentId: string, qty: number, path: string) => {
    const p = `${path}/${file}`;
    seen.add(p);
    let r = byPath.get(p);
    if (!r) {
      const it = itemOf(d, file); const kind = String(it?.['区分'] ?? '');
      r = { 製品: top, 行ID: `E${String(++n).padStart(4, '0')}`, 親行ID: parentId, 品番: it?.['品番'] ?? '', 品名: it?.['品名'] ?? file, 員数: qty, 手配区分: procurement(kind), 材質: guessMaterial(String(it?.['品名'] ?? ''), kind), 出所: 'CAD', CADファイル: file, 構成パス: p, 並び: n, 差分: '追加' };
      d['EBOM'] = [...sheet(d, 'EBOM'), r]; added++;
    } else if (Number(r['員数']) !== qty && r['差分'] !== '員数変更') { r['員数'] = qty; r['差分'] = '員数変更'; }
    for (const c of children(d, file)) walk(String(c['子ファイル']), String(r['行ID']), Number(c['員数']) || 1, p);
  };
  walk(top, '', 1, '');
  for (const r of sheet(d, 'EBOM')) if (r['製品'] === top && r['出所'] === 'CAD' && !seen.has(String(r['構成パス'])) && r['差分'] !== 'CADから削除') { r['差分'] = 'CADから削除'; removed++; }
  return { data: d, added, removed };
}

export function ebomTops(d: DemoData) {
  const childSet = new Set(sheet(d, '構成').filter((r) => r['親ファイル']).map((r) => String(r['子ファイル'])));
  return [...new Set(sheet(d, '構成').map((r) => String(r['親ファイル'])).filter((f) => f && !childSet.has(f)))];
}
