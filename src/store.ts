// 画面の操作でデモデータ（Excelのシート）を書き換える処理
import { DemoData, Row } from './data';

export const TOP_FILE = 'FS_FRONT_SUSPENSION.CATProduct';
/** 見本のプロジェクト（フロントサスペンション開発）。一般ユーザーの登録先 */
export const FS_PROJECT = 'P-0002';

export function now() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const sheet = (d: DemoData, name: string): Row[] => d[name] ?? [];
export const clone = (d: DemoData): DemoData => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));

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

export const isCommon = (c: Row | undefined) => Number(c?.['共通部品'] ?? 0) === 1;

export type UploadItem = { file: string; item: Row | undefined; state: '新規' | '共通部品（参照）' | '登録済み' | '更新' };
/** アップロード対象：アセンブリの子もすべて。共通部品と登録済みのファイルは登録し直さない */
export function uploadPlan(d: DemoData, top: string): UploadItem[] {
  return descendants(d, top).map((file) => {
    const c = cadOf(d, file);
    const edited = Number(localOf(d, file)?.['編集済'] ?? 0) === 1;
    return { file, item: c ?? localOf(d, file), state: !c ? '新規' : isCommon(c) ? '共通部品（参照）' : edited ? '更新' : '登録済み' };
  });
}

/** 新規チェックイン：アセンブリを構成ごと、プロジェクトに登録する。共通部品は参照するだけ */
export function registerAssembly(src: DemoData, top: string, user: string, keepAsReference: boolean, projectId = FS_PROJECT): DemoData {
  const d = clone(src);
  const pj = projectOf(d, projectId);
  const files = descendants(d, top).filter((f) => !cadOf(d, f));
  const t = now();
  for (const f of files) {
    const l = localOf(d, f);
    if (!l) continue;
    d['CADデータ'].push({ ファイル名: f, 品名: l['品名'], CAD: l['CAD'], 区分: l['区分'], 品番: l['品番'], 版: 1, 状態: '登録済', フォルダ: String(pj?.['プロジェクト名'] ?? ''), プロジェクト: projectId, 共通部品: 0, 登録者: user, 登録日: t.slice(0, 10), 材質: l['材質'] ?? '', 体積cm3: l['体積cm3'] ?? '' });
    history(d, f, 1, '新規チェックイン', user);
    addVersion(d, f, 1, Number(l['サイズKB'] ?? 0));
    if (keepAsReference) d['取出'] = [...sheet(d, '取出'), { ファイル名: f, 版: 1, 取出方法: '参照取出', 取出者: user, 取出日時: t, 同期: '未判定' }];
  }
  if (pj && !pj['TOPアセンブリ']) pj['TOPアセンブリ'] = top;
  return d;
}

/** 設計者のアップロード：プロジェクトに登録し、同時にEBOMも作る */
export function uploadToProject(src: DemoData, projectId: string, top: string, user: string): DemoData {
  const d = registerAssembly(src, top, user, false, projectId);
  const pj = projectOf(d, projectId);
  if (pj) { pj['TOPアセンブリ'] = top; if (!pj['現在のステータス'] || pj['現在のステータス'] === '準備中') pj['現在のステータス'] = 'DR1前'; }
  if (sheet(d, 'EBOM').some((r) => r['製品'] === top)) return d;
  const e = buildEbom(d, top, user);
  snapshotEbom(e, top, 1, user, 'CADの初回登録');
  return e;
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

export const guessMaterial = (name: string, kind: string) => {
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
    rows.push({ 製品: top, 行ID: id, 親行ID: parent, 品番: it?.['品番'] ?? '', 品名: it?.['品名'] ?? file, 員数: qty, 手配区分: procurement(kind), 材質: String(it?.['材質'] ?? '') || guessMaterial(String(it?.['品名'] ?? ''), kind), 出所: 'CAD', CADファイル: file, 構成パス: `${path}/${file}`, 並び: n });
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

// ---- プロジェクト（段階6・設計書 v0.8） ----

export type Perm = '管理者' | '編集' | '参照';
export type Member = { user: string; perm: Perm };
export const PERMS: Perm[] = ['管理者', '編集', '参照'];

export const projectOf = (d: DemoData, id: string) => sheet(d, 'プロジェクト').find((p) => p['プロジェクトID'] === id);
export function parseMembers(v: unknown): Member[] {
  return String(v ?? '').split(',').filter(Boolean).map((x) => {
    const [user, perm] = x.split(':');
    return { user, perm: (PERMS as string[]).includes(perm) ? (perm as Perm) : '参照' };
  });
}
export const formatMembers = (list: Member[]) => list.map((m) => `${m.user}:${m.perm}`).join(',');
export const projectPerm = (p: Row | undefined, user: string): Perm | null => (p ? parseMembers(p['メンバー']).find((m) => m.user === user)?.perm ?? null : null);

/** 見られるプロジェクト：メンバーになっているもの */
export function visibleProjects(d: DemoData, user: string) {
  // システム管理者と、試作管理係・試作管理 上長・試験部はすべて見られる（試作管理係・試験部は見るだけ、v1.1）
  const set = String(sheet(d, 'ユーザ').find((u) => u['ユーザID'] === user)?.['権限セット'] ?? '');
  const all = ['システム管理者', '試作管理係', '試作管理上長', '試験部担当'].includes(set);
  return sheet(d, 'プロジェクト').filter((p) => all || projectPerm(p, user));
}
export const projectName = (d: DemoData, id: unknown) => String(projectOf(d, String(id ?? ''))?.['プロジェクト名'] ?? '');

export type ProjectForm = { 機種: string; コード: string; プロジェクト名: string; 開始: string; 終了: string; 雛形?: string };
/** 新規プロジェクト：誰でも作れる。作った人がそのプロジェクトの管理者になる */
export function createProject(src: DemoData, f: ProjectForm, members: Member[], user: string): { data: DemoData; id: string } {
  const d = clone(src);
  const max = Math.max(0, ...sheet(d, 'プロジェクト').map((p) => Number(String(p['プロジェクトID']).replace(/\D/g, '')) || 0));
  const id = `P-${String(max + 1).padStart(4, '0')}`;
  const list: Member[] = [{ user, perm: '管理者' }, ...members.filter((m) => m.user !== user)];
  d['プロジェクト'] = [...sheet(d, 'プロジェクト'), { プロジェクトID: id, ...f, 雛形: f.雛形 ?? '', 管理者: user, メンバー: formatMembers(list), TOPアセンブリ: '', 現在のステータス: '準備中', 状態: '進行中', 作成日時: now() }];
  // スケジュール雛形から日程の行を作る（v1.0）
  if (f.雛形) d['PJ_一覧'] = [...sheet(d, 'PJ_一覧'), ...templateSchedule(d, f.雛形, f.開始, f.プロジェクト名).map((r) => ({ プロジェクトID: id, ...r }))];
  // ドキュメントのひな形フォルダ（v0.9.3）
  for (const name of DEFAULT_DOC_FOLDERS) addDocFolderTo(d, id, name, user);
  return { data: d, id };
}

export function setMembers(src: DemoData, id: string, members: Member[]): DemoData {
  const d = clone(src);
  const p = projectOf(d, id);
  if (p) p['メンバー'] = formatMembers(members);
  return d;
}

// ---- 共通部品 ----

export const COMMON_ROUTE = '共通部品';

/** 共通部品の新規登録を依頼する。承認されるまで「承認待ち」 */
export type PurchaseInfo = { 社外品番: string; 購入単位: string; 単価: number; 製造元: string; 購入元: string };
export const makerName = (d: DemoData, id: unknown) => String(sheet(d, 'メーカー').find((m) => m['メーカーID'] === id)?.['名称'] ?? id ?? '');
export const purchaseOf = (d: DemoData, partNo: unknown) => sheet(d, '購入品').find((p) => p['社内品番'] === partNo);

export function requestNewCommon(src: DemoData, f: { 品名: string; 品番: string; CAD: string; ファイル名: string }, comment: string, user: string, purchase?: PurchaseInfo): DemoData {
  const d = clone(src);
  if (purchase) d['購入品'] = [...sheet(d, '購入品'), { 社内品番: f.品番, 部品名: f.品名, ...purchase }];
  d['CADデータ'] = [...sheet(d, 'CADデータ'), { ファイル名: f.ファイル名, 品名: f.品名, CAD: f.CAD, 区分: 'STD', 品番: f.品番, 版: 1, 状態: '登録済', フォルダ: '共通部品', プロジェクト: '', 共通部品: 1, 登録者: user, 登録日: now().slice(0, 10) }];
  history(d, f.ファイル名, 1, '共通部品の新規登録', user);
  addVersion(d, f.ファイル名, 1, 40);
  return requestApproval(d, f.ファイル名, COMMON_ROUTE, [], `【共通部品の新規登録】${comment}`, user);
}

/** 共通部品の変更を依頼する。版を1つ上げて承認待ちにする */
export function requestCommonChange(src: DemoData, file: string, comment: string, user: string): DemoData {
  const d = clone(src);
  const c = cadOf(d, file);
  if (!c) return src;
  const ver = Number(c['版']) + 1;
  c['版'] = ver;
  history(d, file, ver, '共通部品の変更', user);
  addVersion(d, file, ver, 40);
  return requestApproval(d, file, COMMON_ROUTE, [], `【共通部品の変更】${comment}`, user);
}

/** スケジュール：プロジェクトごとの行 */
export const scheduleRows = (d: DemoData, id: string) => sheet(d, 'PJ_一覧').filter((r) => r['プロジェクトID'] === id);
export function setScheduleRows(src: DemoData, id: string, rows: Row[], others: Record<string, Row[]>): DemoData {
  const d = clone(src);
  d['PJ_一覧'] = [...sheet(d, 'PJ_一覧').filter((r) => r['プロジェクトID'] !== id), ...rows.map((r) => ({ プロジェクトID: id, ...r }))];
  for (const [k, v] of Object.entries(others)) d[k] = v.map((r) => ({ ...r }));
  return d;
}

// ---- スクラップ（段階7・設計書 v0.9） ----

/** デモ用：URLから取れる情報の見本（製品版はサーバーがページを読みに行く）。URLはすべて架空 */
export const SAMPLE_PAGES: Record<string, { タイトル: string; サイト: string; 要約: string }> = {
  'https://mono-tech.example/articles/cfrp-bracket': { タイトル: 'CFRP製ステアリングブラケットの試作レポート', サイト: 'ものづくり技術ジャーナル', 要約: 'アルミ鍛造品と比べて35%の軽量化。締結部のインサートと、繰り返し荷重での評価結果を紹介。' },
  'https://seal-guide.example/dust-seal/maintenance': { タイトル: 'ダストシールの交換時期と点検のポイント', サイト: 'シール技術ガイド', 要約: 'オイルのにじみ、リップの摩耗、異物のかみ込み。走行距離より点検結果で判断する。' },
};
export const SAMPLE_URL = Object.keys(SAMPLE_PAGES)[0];

export type ScrapDraft = { 種類: 'URL' | '本文'; タイトル: string; URL: string; サイト: string; 要約: string; 出どころ: string };
/** 貼られた文字から、URLか本文かを見分けてカードの中身を作る */
export function parsePaste(text: string): ScrapDraft {
  const t = text.trim();
  if (/^https?:\/\/\S+$/.test(t)) {
    const hit = SAMPLE_PAGES[t];
    let host = t;
    try { host = new URL(t).hostname; } catch { /* そのまま */ }
    return { 種類: 'URL', URL: t, タイトル: hit?.タイトル ?? host, サイト: hit?.サイト ?? host, 要約: hit?.要約 ?? '', 出どころ: '' };
  }
  const lines = t.split(/\r?\n/).map((l) => l.trim());
  const from = lines.find((l) => /^(差出人|From)\s*[:：]/i.test(l)) ?? '';
  const subj = lines.find((l) => /^(件名|Subject)\s*[:：]/i.test(l));
  const body = lines.filter((l) => l && l !== from && l !== subj);
  const title = subj ? subj.replace(/^(件名|Subject)\s*[:：]\s*/i, '') : body[0] ?? '無題';
  return { 種類: '本文', URL: '', サイト: '', タイトル: title.slice(0, 80), 要約: (subj ? body : body.slice(1)).join('\n').slice(0, 600), 出どころ: from };
}

export function newScrapId(d: DemoData) {
  const max = Math.max(0, ...sheet(d, 'スクラップ').map((n) => Number(String(n['スクラップID']).replace(/\D/g, '')) || 0));
  return `S-${String(max + 1).padStart(4, '0')}`;
}

export function addScrap(src: DemoData, draft: ScrapDraft, user: string): { data: DemoData; id: string } {
  const d = clone(src);
  const id = newScrapId(d);
  const t = now();
  d['スクラップ'] = [{ スクラップID: id, ...draft, メモ: '', タグ: '', ピン: 0, 色: '', アーカイブ: 0, プロジェクト: '', 変換note: '', 作成者: user, 共有: '', 作成日時: t, 更新日時: t }, ...sheet(d, 'スクラップ')];
  return { data: d, id };
}

export const scrapTags = (r: Row | undefined) => String(r?.['タグ'] ?? '').split(',').map((x) => x.trim()).filter(Boolean);

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** スクラップからnoteのページを作る。スクラップは残し、作ったnoteへのリンクを付ける */
export function scrapToNote(src: DemoData, scrapId: string, user: string): { data: DemoData; noteId: string } {
  const d = clone(src);
  const s = sheet(d, 'スクラップ').find((x) => x['スクラップID'] === scrapId);
  if (!s) return { data: src, noteId: '' };
  const noteId = newNoteId(d);
  const parts = [
    s['出どころ'] ? `<p><em>${esc(s['出どころ'])}</em></p>` : '',
    ...String(s['要約'] ?? '').split('\n').filter(Boolean).map((l) => `<p>${esc(l)}</p>`),
    s['URL'] ? `<p>元の記事：<a href="${esc(s['URL'])}">${esc(s['サイト'] || s['URL'])}</a></p>` : '',
    s['メモ'] ? `<h2>メモ</h2><p>${esc(s['メモ'])}</p>` : '',
  ];
  const t = now();
  d['ノート'] = [...sheet(d, 'ノート'), { ページID: noteId, プロジェクト: s['プロジェクト'] ?? '', 親ID: '', タイトル: s['タイトル'], 本文: parts.join(''), 作成者: user, 作成日時: t, 更新日時: t, ピン: 0, 色: s['色'] ?? '', アーカイブ: 0, 紐づけCAD: '', 共有: '' }];
  s['変換note'] = noteId; s['更新日時'] = t;
  return { data: d, noteId };
}


// ---- プロジェクトのEBOMの詳細（段階7）：CADから取り込んだマテリアル情報。デモはファイル名から決まった値を作る ----
const DENSITY: Record<string, number> = { 'A6061-T6': 2.7, S45C: 7.85, SCM435: 7.85, 'SWOSC-V': 7.85, NBR: 1.0, 'PTFE複合材': 2.2, SS400: 7.85, STKM13A: 7.85, SPCC: 7.85, FC200: 7.2, ウレタン: 1.2, POM: 1.41, ABS: 1.05, 'PP（タルク入り）': 1.04, 'ゴム（EPDM）': 1.3 };
const FINISH: Record<string, string> = { 'A6061-T6': '硬質アルマイト', S45C: '無電解ニッケルめっき', SCM435: '三価クロメート', 'SWOSC-V': 'ショットピーニング＋塗装', SS400: 'メラミン焼付塗装', STKM13A: '硬質クロムめっき', SPCC: '粉体塗装', FC200: '塗装（メーカー標準）' };
export type CadMaterial = { 材質: string; 密度: number | null; 体積cm3: number | null; 質量g: number; 表面処理: string; 単位: string; 子の数: number; CAD: string; 版: unknown };
export function cadMaterial(d: DemoData, file: string): CadMaterial | null {
  const it = cadOf(d, file) ?? localOf(d, file);
  if (!it) return null;
  const kind = String(it['区分'] ?? '');
  const kids = children(d, file);
  if (kind === 'ASSY') {
    // アセンブリは子の質量を員数で足し上げる
    const mass: number = kids.reduce((sum: number, c) => sum + (cadMaterial(d, String(c['子ファイル']))?.質量g ?? 0) * (Number(c['員数']) || 1), 0);
    return { 材質: '（アセンブリ）', 密度: null, 体積cm3: null, 質量g: Math.round(mass), 表面処理: '', 単位: 'アセンブリ', 子の数: kids.length, CAD: String(it['CAD']), 版: it['版'] ?? '' };
  }
  let h = 0; for (const ch of file) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // CADデータに材質・体積が入っていればそれを使い、なければ品名から決める
  const mat = String(it['材質'] ?? '') || guessMaterial(String(it['品名'] ?? ''), kind) || 'S45C';
  const vol = Number(it['体積cm3']) || (kind === 'STD' ? 0.2 + (h % 30) / 10 : 3 + (h % 400) / 10);
  const den = DENSITY[mat] ?? 7.85;
  return { 材質: mat, 密度: den, 体積cm3: Math.round(vol * 10) / 10, 質量g: Math.round(vol * den * 10) / 10, 表面処理: FINISH[mat] ?? '', 単位: '部品', 子の数: 0, CAD: String(it['CAD']), 版: it['版'] ?? '' };
}

// ---- プロジェクトのドキュメント・試作・試験（段階7・設計書 v0.9.3） ----
export const DEFAULT_DOC_FOLDERS = ['仕様書', 'レビュー会', 'DR', '試作・試験', '議事録'];
function addDocFolderTo(d: DemoData, pid: string, path: string, user: string) {
  const rows = sheet(d, 'PJ_文書');
  if (rows.some((r) => r['プロジェクトID'] === pid && r['種類'] === 'フォルダ' && r['フォルダ'] === path)) return;
  const max = Math.max(0, ...rows.map((r) => Number(String(r['文書ID']).replace(/\D/g, '')) || 0));
  d['PJ_文書'] = [...rows, { 文書ID: `D-${String(max + 1).padStart(4, '0')}`, プロジェクトID: pid, フォルダ: path, 名前: path.split('/').pop() ?? path, 種類: 'フォルダ', 更新者: user, 更新日: now().slice(0, 10), 内容: '' }];
}
export function addDocFolder(src: DemoData, pid: string, path: string, user: string): DemoData {
  const d = clone(src);
  addDocFolderTo(d, pid, path, user);
  return d;
}
/** シートの中身（タブ区切り・改行区切り）を表にする */
export const parseGrid = (v: unknown) => String(v ?? '').split('\n').filter(Boolean).map((l) => l.split('\t'));




// ---- 開発フロー（v1.0 §11.5・F15） ----

/** プロジェクトの「現在のステータス」 */
export const PROJECT_STATUSES = ['準備中', 'DR1前', '試作出図済', '試験', '最終レビュー', '出図'];
export function setProjectStatus(src: DemoData, pid: string, status: string): DemoData {
  const d = clone(src);
  const p = projectOf(d, pid);
  if (p) p['現在のステータス'] = status;
  return d;
}

/** スケジュール雛形（小型・中型・大型・EU向け・アジア向け） */
export const templateNames = (d: DemoData) => [...new Set(sheet(d, 'PJ_雛形').map((r) => String(r['雛形'])))];
const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00`); t.setDate(t.getDate() + n); return t; };
const isoOf = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** 土日にかかったら月曜へ */
const weekday = (t: Date) => { while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1); return t; };
export type TemplateBar = { 並び: number; 行: string; 担当: string; 項目: string; ラベル: string; 開始日: string; 終了日: string; 先行: number | ''; 区分: string };
/** 雛形の各バーの日付を、開始日から順に決める（先行のバーが終わった次の稼働日から） */
export function templateBars(d: DemoData, name: string, start: string): TemplateBar[] {
  const rows = sheet(d, 'PJ_雛形').filter((r) => r['雛形'] === name).sort((a, b) => Number(a['並び']) - Number(b['並び']));
  const end = new Map<number, Date>();
  const out: TemplateBar[] = [];
  for (const r of rows) {
    const pred = Number(r['先行']) || 0;
    const s = weekday(pred && end.has(pred) ? addDays(isoOf(end.get(pred)!), 1) : new Date(`${start}T00:00:00`));
    const e = weekday(addDays(isoOf(s), Math.max(1, Number(r['日数']) || 1) - 1));
    end.set(Number(r['並び']), e);
    out.push({ 並び: Number(r['並び']), 行: String(r['行']), 担当: String(r['担当']), 項目: String(r['項目']), ラベル: String(r['ラベル']), 開始日: isoOf(s), 終了日: isoOf(e), 先行: pred || '', 区分: String(r['区分'] ?? '') });
  }
  return out;
}
/** 雛形からスケジュールボードの行（一覧シートの形）を作る。項目IDはほかのプロジェクトと重ならない番号にする */
export function templateSchedule(d: DemoData, name: string, start: string, title: string): Row[] {
  const bars = templateBars(d, name, start);
  const code = String(sheet(d, 'PJ_設定').find((r) => r['項目'] === '認識コード')?.['値'] ?? 'FSP');
  let max = Math.max(0, ...sheet(d, 'PJ_一覧').map((r) => Number(String(r['項目ID'] ?? '').replace(/^\D+-?/, '')) || 0));
  const ids = new Map<number, string>();
  for (const b of bars) ids.set(b.並び, `${code}-${String(++max).padStart(2, '0')}`);
  const rowIds = new Map<string, string>();
  for (const b of bars) if (!rowIds.has(b.行)) rowIds.set(b.行, `R${rowIds.size + 2}`);
  const rows: Row[] = [{ スケジュールID: 'R1', 親スケジュールID: '', 種別: '見出し', 担当: '', 対象名: title, Status: '' }];
  for (const b of bars) rows.push({ スケジュールID: rowIds.get(b.行)!, 親スケジュールID: 'R1', 種別: '通常', 担当: b.担当, 対象名: b.行, Status: '未着手', 項目ID: ids.get(b.並び)!, 項目: b.項目, ラベル: b.ラベル, 開始日: b.開始日, 終了日: b.終了日, 先行項目ID: b.先行 ? ids.get(b.先行) ?? '' : '', ずらし日数: b.先行 ? 1 : '', 備考: b.区分 === '追加' ? '雛形で追加' : '' });
  return rows;
}

/** EBOMの版：版ごとに行を丸ごと残す（EBOM_版履歴）。版の一覧は EBOM_版 */
function snapshotEbom(d: DemoData, top: string, ver: number, user: string, memo: string) {
  d['EBOM_版履歴'] = [...sheet(d, 'EBOM_版履歴').filter((r) => !(r['製品'] === top && Number(r['版']) === ver)), ...sheet(d, 'EBOM').filter((r) => r['製品'] === top).map((r) => ({ ...r, 版: ver }))];
  d['EBOM_版'] = [...sheet(d, 'EBOM_版').filter((r) => !(r['製品'] === top && Number(r['版']) === ver)), { 製品: top, 版: ver, 作成者: user, 作成日時: now(), メモ: memo }];
  setInfo(d, `EBOM版:${top}`, String(ver));
}
export const ebomVersions = (d: DemoData, top: string) => sheet(d, 'EBOM_版').filter((r) => r['製品'] === top).sort((a, b) => Number(a['版']) - Number(b['版']));
export const ebomAt = (d: DemoData, top: string, ver: number) => sheet(d, 'EBOM_版履歴').filter((r) => r['製品'] === top && Number(r['版']) === ver);

export type DiffKind = '追加' | '削除' | '変更' | '';
export type DiffRow = { key: string; depth: number; kind: DiffKind; a?: Row; b?: Row; changed: string[] };
const DIFF_COLS = ['品番', '品名', '員数', '手配区分', '材質'];
/** 2つの版のEBOMを比べる。CADの行は構成パス、手動の行は品番で突き合わせる。並びは新しい版の順で、消えた行は元の親の下に入れる */
export function diffEbom(a: Row[], b: Row[]): DiffRow[] {
  const keyOf = (r: Row) => (r['出所'] === 'CAD' && r['構成パス'] ? `C:${r['構成パス']}` : `M:${r['品番'] || r['品名']}`);
  const depthOf = (r: Row, rows: Row[]) => { let n = 0; let p = r; const byId = new Map(rows.map((x) => [String(x['行ID']), x])); while (p && p['親行ID'] && byId.has(String(p['親行ID']))) { n++; p = byId.get(String(p['親行ID']))!; } return n; };
  const am = new Map(a.map((r) => [keyOf(r), r]));
  const bm = new Map(b.map((r) => [keyOf(r), r]));
  const order = (rows: Row[]) => {
    // ツリーの順（親の直後に子）
    const kids = new Map<string, Row[]>();
    for (const r of rows) { const k = String(r['親行ID'] ?? ''); kids.set(k, [...(kids.get(k) ?? []), r]); }
    for (const v of kids.values()) v.sort((x, y) => Number(x['並び']) - Number(y['並び']));
    const out: Row[] = [];
    const walk = (pid: string) => { for (const r of kids.get(pid) ?? []) { out.push(r); walk(String(r['行ID'])); } };
    walk('');
    return out;
  };
  const out: DiffRow[] = [];
  const placed = new Set<string>();
  const removedUnder = new Map<string, Row[]>(); // 親のキー → 消えた行
  const aById = new Map(a.map((r) => [String(r['行ID']), r]));
  for (const r of order(a)) {
    const k = keyOf(r);
    if (bm.has(k)) continue;
    const parent = aById.get(String(r['親行ID'] ?? ''));
    const pk = parent ? keyOf(parent) : '';
    removedUnder.set(pk, [...(removedUnder.get(pk) ?? []), r]);
  }
  const emitRemoved = (pk: string, depth: number) => {
    for (const r of removedUnder.get(pk) ?? []) {
      const k = keyOf(r);
      if (placed.has(k)) continue;
      placed.add(k);
      out.push({ key: k, depth, kind: '削除', a: r, changed: [] });
      emitRemoved(k, depth + 1);
    }
  };
  for (const r of order(b)) {
    const k = keyOf(r);
    const old = am.get(k);
    const changed = old ? DIFF_COLS.filter((c) => String(old[c] ?? '') !== String(r[c] ?? '')) : [];
    out.push({ key: k, depth: depthOf(r, b), kind: !old ? '追加' : changed.length ? '変更' : '', a: old, b: r, changed });
    placed.add(k);
    emitRemoved(k, depthOf(r, b) + 1);
  }
  emitRemoved('', 1);
  return out;
}

/** デモ：設計担当者がCADで設計を変えた状態にする（部品の追加・削除・員数と材質の変更） */
export const REVISE_TOP = 'FS750_FRONT_SUSPENSION.CATProduct';
const REVISE = {
  asm: 'FS750_FENDER_ASSY.SLDASM',
  add: { ファイル名: 'FS750_FENDER_STIFFENER.SLDPRT', 品名: 'フェンダ補強プレート', CAD: 'SOLIDWORKS', 区分: 'PART', 品番: 'FS750-5010', 材質: 'SPCC', 体積cm3: 36, サイズKB: 420 },
  remove: 'FS750_FENDER_MUDGUARD.SLDPRT',
  qty: { file: 'STD_BOLT_FLANGE_M6x12.CATPart', to: 6 },
  material: { file: 'FS750_FRONT_FENDER.SLDPRT', to: 'PP（タルク入り）' },
};
export const isRevised = (d: DemoData) => !!localOf(d, REVISE.add.ファイル名);
export function reviseDesign(src: DemoData, user: string): DemoData {
  if (isRevised(src)) return src;
  const d = clone(src);
  const t = now();
  d['ローカルPC'] = [...sheet(d, 'ローカルPC'), { ...REVISE.add, 更新日時: t, 所有者: user, 存在: 1, 編集済: 1 }];
  d['構成'] = sheet(d, '構成').filter((r) => !(r['親ファイル'] === REVISE.asm && r['子ファイル'] === REVISE.remove));
  d['構成'].push({ 親ファイル: REVISE.asm, 子ファイル: REVISE.add.ファイル名, 員数: 1, Lv: 2 });
  const q = d['構成'].find((r) => r['親ファイル'] === REVISE.asm && r['子ファイル'] === REVISE.qty.file);
  if (q) q['員数'] = REVISE.qty.to;
  for (const f of [REVISE.asm, REVISE.material.file, REVISE_TOP]) { const l = localOf(d, f); if (l) { l['編集済'] = 1; l['更新日時'] = t; } }
  const m = localOf(d, REVISE.material.file);
  if (m) m['材質'] = REVISE.material.to;
  return d;
}
/** ローカルで変わったファイル（登録済みで、PCの方が新しいもの） */
export const changedLocal = (d: DemoData, top: string) => descendants(d, top).filter((f) => Number(localOf(d, f)?.['編集済'] ?? 0) === 1 && !!cadOf(d, f));
/** プロジェクトのCADをローカルPCへダウンロード（取出）。アセンブリを選ぶと子ファイルもまとめて。共通部品はいつも参照取出 */
export type DownloadMode = 'チェックアウト' | '参照取出';
export function downloadAssembly(src: DemoData, top: string, mode: DownloadMode, overwrite: boolean, user: string): DemoData {
  const d = clone(src);
  const t = now();
  for (const f of descendants(d, top)) {
    const c = cadOf(d, f);
    if (!c) continue;
    const how: DownloadMode = isCommon(c) ? '参照取出' : mode;
    if (how === 'チェックアウト') { c['状態'] = '編集中'; history(d, f, Number(c['版']), 'チェックアウト', user); }
    d['取出'] = [{ ファイル名: f, 版: c['版'], 取出方法: how, 取出者: user, 取出日時: t, 同期: '同期済' }, ...sheet(d, '取出').filter((r) => r['ファイル名'] !== f)];
    const l = localOf(d, f);
    const row = { ファイル名: f, 品名: c['品名'], CAD: c['CAD'], 区分: c['区分'], 品番: c['品番'], 材質: c['材質'] ?? '', 体積cm3: c['体積cm3'] ?? '', 更新日時: t, サイズKB: c['サイズKB'] ?? '', 存在: 1, 編集済: 0, 所有者: user };
    // 上書きしない：PCにもうあるファイルはそのまま（取出の記録だけ付ける）
    if (l && Number(l['存在']) !== 0) { if (overwrite) Object.assign(l, row); }
    else if (l) Object.assign(l, row);
    else d['ローカルPC'] = [...sheet(d, 'ローカルPC'), row];
  }
  return d;
}
/** ダウンロードの前に：何件あって、そのうちPCにもうあるのは何件か */
export function downloadPlan(d: DemoData, top: string, user: string) {
  const files = descendants(d, top).filter((f) => !!cadOf(d, f));
  const common = files.filter((f) => isCommon(cadOf(d, f))).length;
  const onPc = files.filter((f) => { const l = localOf(d, f); return !!l && Number(l['存在']) !== 0 && (!l['所有者'] || l['所有者'] === user); }).length;
  return { total: files.length, common, onPc };
}
/** そのファイルを自分がチェックアウトしているか */
export const checkedOutBy = (d: DemoData, file: string, user: string) => { const r = checkoutOf(d, file); return !!r && r['取出方法'] === 'チェックアウト' && r['取出者'] === user; };

/** 再登録：変わったファイルの版を上げ、新しいファイルは登録し、EBOMを作り直して次の版にする */
export function reuploadToProject(src: DemoData, projectId: string, top: string, user: string): DemoData {
  const changed = changedLocal(src, top);
  let d = registerAssembly(src, top, user, false, projectId);
  for (const f of changed) {
    const c = cadOf(d, f); const l = localOf(d, f);
    if (!c || !l) continue;
    const ver = Number(c['版']) + 1;
    c['版'] = ver; c['状態'] = '登録済'; c['材質'] = l['材質'] ?? c['材質'] ?? ''; c['体積cm3'] = l['体積cm3'] ?? c['体積cm3'] ?? '';
    history(d, f, ver, '再登録（設計変更）', user);
    addVersion(d, f, ver, Number(l['サイズKB'] ?? 0));
  }
  for (const f of descendants(d, top)) { const l = localOf(d, f); if (l) l['編集済'] = 0; }
  // チェックインしたので、自分のチェックアウトを外す（ファイルは参照としてPCに残る）
  const files = new Set(descendants(d, top));
  for (const r of sheet(d, '取出')) if (files.has(String(r['ファイル名'])) && r['取出方法'] === 'チェックアウト' && r['取出者'] === user) { r['取出方法'] = '参照取出'; const c = cadOf(d, String(r['ファイル名'])); if (c && c['状態'] === '編集中') c['状態'] = '登録済'; r['版'] = c?.['版'] ?? r['版']; }
  const ver = Math.max(0, ...ebomVersions(d, top).map((r) => Number(r['版']))) + 1;
  d = buildEbom(d, top, user);
  snapshotEbom(d, top, ver, user, 'CADの再登録（設計変更）');
  return d;
}

// ---- 開発フロー パート②：試作出図の承認 → STEP → 購買 → 試験 → PDF ----

export const FLOW_ROUTE = '試作出図';
/** 購買手配欄（v1.0）と、開発フローの試験の状況 */
export const PURCHASE_STEPS = ['手配待ち', '購買手配中', '発注済', '納品済'];
export const FLOW_TEST_STEPS = ['試験待ち', '試験中', '試験終了'];

export function addDocTo(d: DemoData, pid: string, folder: string, name: string, kind: string, html: string, user: string) {
  addDocFolderTo(d, pid, folder, user);
  const rows = sheet(d, 'PJ_文書');
  const max = Math.max(0, ...rows.map((r) => Number(String(r['文書ID']).replace(/\D/g, '')) || 0));
  const id = `D-${String(max + 1).padStart(4, '0')}`;
  d['PJ_文書'] = [...rows, { 文書ID: id, プロジェクトID: pid, フォルダ: folder, 名前: name, 種類: kind, 更新者: user, 更新日: now().slice(0, 10), 内容: html }];
  return id;
}

/** 設計承認のあと：TOPアセンブリをSTEPに変換して、ドキュメントの「試作・試験」に置く（デモは見本）。ステータスは試作出図済 */
export function convertToStep(src: DemoData, reqId: string, user: string): DemoData {
  const d = clone(src);
  const req = sheet(d, '承認依頼').find((r) => r['依頼ID'] === reqId);
  const c = req ? cadOf(d, String(req['ファイル名'])) : undefined;
  if (!req || !c) return src;
  const pid = String(c['プロジェクト'] ?? '');
  const file = String(req['ファイル名']);
  const stp = `${file.replace(/\.[^.]+$/, '')}_v${req['版']}.stp`;
  const n = descendants(d, file).length;
  addDocTo(d, pid, '試作・試験', stp, 'STEP',
    `<h2>STEP変換の結果（見本）</h2><p>${esc(file)} 版${esc(req['版'])} を STEP AP242 に変換しました。購買担当がメーカーへ送るデータです。</p><ul><li>形式：STEP AP242（ISO 10303-242）</li><li>部品数：${n}（共通部品を含む）</li><li>単位：mm</li><li>変換元の承認依頼：${esc(reqId)}</li></ul><p>デモでは中身のない見本です。製品版は変換サーバーが作ります。</p>`, user);
  req['STEP'] = stp;
  history(d, file, Number(req['版']), `STEPに変換（${stp}）`, user);
  const p = projectOf(d, pid);
  if (p) p['現在のステータス'] = '試作出図済';
  return d;
}

/** 購買承認（最終段）のあと：購買手配欄に「手配待ち」の行を作る */
export function openPurchase(src: DemoData, reqId: string): DemoData {
  const d = clone(src);
  const req = sheet(d, '承認依頼').find((r) => r['依頼ID'] === reqId);
  const c = req ? cadOf(d, String(req['ファイル名'])) : undefined;
  if (!req || !c || sheet(d, 'PJ_試作').some((r) => r['依頼ID'] === reqId)) return src;
  const rows = sheet(d, 'PJ_試作');
  const max = Math.max(0, ...rows.map((r) => Number(String(r['試作ID']).replace(/\D/g, '')) || 0));
  d['PJ_試作'] = [...rows, { 試作ID: `M-${String(max + 1).padStart(4, '0')}`, プロジェクトID: c['プロジェクト'], 品目: `${c['品名']} 試作一式`, 品番: c['品番'], 発注先: '', 数量: 2, 状況: '手配待ち', 見積依頼日: '', 見積金額: '', 発注日: '', 納期: '', 納品数: 0, 依頼ID: reqId, STEP: req['STEP'] ?? '', 送付日時: '', 納品確認: '' }];
  return d;
}

export function updatePurchase(src: DemoData, id: string, patch: Row): DemoData {
  return updateRow(src, 'PJ_試作', (r) => r['試作ID'] === id, patch);
}

export type TestForm = { 試験名: string; 種類: string; 装置: string; 開始: string; 終了: string };
/** 納品を確認して試験申請：試験部に「試験待ち」で届く。ステータスは試験 */
export function requestTest(src: DemoData, protoId: string, f: TestForm, user: string): DemoData {
  const d = clone(src);
  const pr = sheet(d, 'PJ_試作').find((r) => r['試作ID'] === protoId);
  if (!pr) return src;
  pr['納品確認'] = `${now()} ${user}`;
  const rows = sheet(d, 'PJ_試験');
  const max = Math.max(0, ...rows.map((r) => Number(String(r['試験ID']).replace(/\D/g, '')) || 0));
  d['PJ_試験'] = [...rows, { 試験ID: `T-${String(max + 1).padStart(4, '0')}`, プロジェクトID: pr['プロジェクトID'], 試験名: f.試験名, 種類: f.種類, 対象: `${pr['品番']} ${pr['品目']}`, 依頼日: now().slice(0, 10), 装置: f.装置, 装置手配: '手配中', 開始: f.開始, 終了: f.終了, 状況: '試験待ち', 判定: '', 結果: '', 結果データ: '', 試作ID: protoId, 依頼者: user, 担当: '' }];
  const p = projectOf(d, String(pr['プロジェクトID']));
  if (p) p['現在のステータス'] = '試験';
  return d;
}
export function updateTest(src: DemoData, id: string, patch: Row): DemoData {
  return updateRow(src, 'PJ_試験', (r) => r['試験ID'] === id, patch);
}
/** 試験結果のPDF（プレビューの中身）をドキュメントに保存する */
export function savePdf(src: DemoData, pid: string, name: string, html: string, user: string): DemoData {
  const d = clone(src);
  addDocTo(d, pid, '試作・試験', name, 'PDF', html, user);
  return d;
}
