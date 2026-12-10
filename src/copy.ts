// 似たプロジェクトからの新規作成（設計書 v1.1 §11.7）
// 検索 → 比較 → コピー元を選ぶ → noteを選ぶ → 項目を入れて作成。コピー元の出図版には触らない
import { DemoData, Row } from './data';
import { clone, createProject, Member, newNoteId, now, parseMembers, ProjectForm, sheet } from './store';

export type SpecItem = { 項目: string; 単位: string; 種類: '選択' | '複数' | '数値' | '範囲'; 選択肢: string[] };
export type SpecValue = { 値: string; 値2: string };

export const DESTS = ['国内', 'EU', 'アジア'];
export const KINDS = ['新規', '派生', '改良'];
export const CERTS = ['国交省', 'ECE'];

export const specItems = (d: DemoData, cat: string): SpecItem[] =>
  sheet(d, 'スペック項目').filter((r) => r['製品分類'] === cat).sort((a, b) => Number(a['並び']) - Number(b['並び']))
    .map((r) => ({ 項目: String(r['項目']), 単位: String(r['単位'] ?? ''), 種類: String(r['種類']) as SpecItem['種類'], 選択肢: String(r['選択肢'] ?? '').split('|').filter(Boolean) }));

export function specOf(d: DemoData, pid: string): Record<string, SpecValue> {
  const out: Record<string, SpecValue> = {};
  for (const r of sheet(d, 'PJ_スペック').filter((x) => x['プロジェクトID'] === pid)) out[String(r['項目'])] = { 値: String(r['値'] ?? ''), 値2: String(r['値2'] ?? '') };
  return out;
}

/** 値を画面に出す形にする（範囲は「最小〜最大」、複数は「・」区切り） */
export function specText(it: SpecItem, v?: SpecValue) {
  if (!v || v.値 === '') return '—';
  if (it.種類 === '範囲') return v.値 === v.値2 || !v.値2 ? `${v.値}${it.単位 ? ` ${it.単位}` : ''}（固定）` : `${v.値}〜${v.値2}${it.単位 ? ` ${it.単位}` : ''}`;
  if (it.種類 === '複数') return v.値.split('|').filter(Boolean).join('・') || 'なし';
  return `${v.値}${it.単位 && it.種類 === '数値' ? ` ${it.単位}` : ''}`;
}

/** 出図版があるプロジェクトだけがコピー元になれる */
export const hasReleased = (p: Row) => Number(p['出図版']) > 0 && !!p['TOPアセンブリ'];

export type SpecCond = { min?: string; max?: string; pick?: string[] };
export type Query = { text: string; 向け先: string[]; メーカー: string; 開発区分: string; 認証: string[]; 雛形: string; 製品分類: string; onlyReleased: boolean; spec: Record<string, SpecCond> };
export const emptyQuery = (cat = 'フロントサスペンション'): Query => ({ text: '', 向け先: [], メーカー: '', 開発区分: '', 認証: [], 雛形: '', 製品分類: cat, onlyReleased: false, spec: {} });

const num = (s: string) => (s === '' || s == null ? NaN : Number(s));
/** 数値・範囲の条件：範囲の値は「最小〜最大」が条件の幅と重なれば合う */
function specMatch(it: SpecItem, v: SpecValue | undefined, c: SpecCond) {
  if (it.種類 === '選択' || it.種類 === '複数') {
    if (!c.pick?.length) return true;
    const have = (v?.値 ?? '').split('|');
    return it.種類 === '選択' ? c.pick.includes(v?.値 ?? '') : c.pick.every((x) => have.includes(x));
  }
  const lo = num(c.min ?? ''), hi = num(c.max ?? '');
  if (isNaN(lo) && isNaN(hi)) return true;
  if (!v || v.値 === '') return false;
  const a = Number(v.値), b = it.種類 === '範囲' && v.値2 !== '' ? Number(v.値2) : a;
  return (isNaN(lo) || b >= lo) && (isNaN(hi) || a <= hi);
}

export function searchProjects(d: DemoData, q: Query) {
  const items = specItems(d, q.製品分類);
  const t = q.text.trim().toLowerCase();
  return sheet(d, 'プロジェクト').filter((p) => {
    if (q.製品分類 && p['製品分類'] !== q.製品分類) return false;
    if (t && !['プロジェクト名', '機種', 'コード'].some((k) => String(p[k] ?? '').toLowerCase().includes(t))) return false;
    const dest = String(p['向け先'] ?? '').split('|');
    if (q.向け先.length && !q.向け先.every((x) => dest.includes(x))) return false;
    if (q.メーカー && p['メーカー'] !== q.メーカー) return false;
    if (q.開発区分 && p['開発区分'] !== q.開発区分) return false;
    const cert = String(p['認証'] ?? '').split('|');
    if (q.認証.length && !q.認証.every((x) => cert.includes(x))) return false;
    if (q.雛形 && p['雛形'] !== q.雛形) return false;
    if (q.onlyReleased && !hasReleased(p)) return false;
    const sv = specOf(d, String(p['プロジェクトID']));
    return items.every((it) => specMatch(it, sv[it.項目], q.spec[it.項目] ?? {}));
  });
}

/** 新しい品番・ファイル名：コピー元のコードを新しいコードに置き換える（自動採番）。共通部品はそのまま */
export const renameFile = (f: string, from: string, to: string) => (f.startsWith(`${from}_`) ? `${to}_${f.slice(from.length + 1)}` : f);
export const renumber = (pn: string, from: string, to: string) => (pn.startsWith(`${from}-`) ? `${to}-${pn.slice(from.length + 1)}` : pn);

export type CopyPlan = { files: { from: string; to: string; 品番: string; 新品番: string; 品名: string; 区分: string }[]; common: number; clash: string[] };
export function copyPlan(d: DemoData, srcId: string, newCode: string): CopyPlan {
  const src = sheet(d, 'プロジェクト').find((p) => p['プロジェクトID'] === srcId);
  const from = String(src?.['コード'] ?? '');
  const mine = sheet(d, 'CADデータ').filter((c) => c['プロジェクト'] === srcId);
  const files = mine.map((c) => ({ from: String(c['ファイル名']), to: renameFile(String(c['ファイル名']), from, newCode), 品番: String(c['品番']), 新品番: renumber(String(c['品番']), from, newCode), 品名: String(c['品名']), 区分: String(c['区分']) }));
  const mineSet = new Set(files.map((f) => f.from));
  const used = new Set<string>();
  const walk = (f: string) => { for (const r of sheet(d, '構成').filter((x) => x['親ファイル'] === f)) { const c = String(r['子ファイル']); if (mineSet.has(c)) walk(c); else used.add(c); } };
  walk(String(src?.['TOPアセンブリ'] ?? ''));
  const existing = new Set(sheet(d, 'CADデータ').map((c) => String(c['ファイル名'])));
  return { files, common: used.size, clash: newCode && newCode !== from ? files.filter((f) => existing.has(f.to)).map((f) => f.to) : files.map((f) => f.to) };
}

export type CopyForm = ProjectForm & { 向け先: string; メーカー: string; 開発区分: string; 認証: string };
export function copyProject(srcData: DemoData, srcId: string, f: CopyForm, noteIds: string[], specs: Record<string, SpecValue>, user: string) {
  const src = sheet(srcData, 'プロジェクト').find((p) => p['プロジェクトID'] === srcId)!;
  const from = String(src['コード']);
  const to = f.コード;
  // メンバーと雛形を引き継ぐ（作った人が管理者）
  const members = parseMembers(src['メンバー']).filter((m) => m.user !== user && m.perm !== '管理者') as Member[];
  const r = createProject(srcData, { 機種: f.機種, コード: f.コード, プロジェクト名: f.プロジェクト名, 開始: f.開始, 終了: f.終了, 雛形: f.雛形 }, members, user);
  const d: DemoData = clone(r.data);
  const id = r.id;
  const map = (x: string) => renameFile(x, from, to);
  const srcTop = String(src['TOPアセンブリ']);
  const top = map(srcTop);
  const pj = sheet(d, 'プロジェクト').find((p) => p['プロジェクトID'] === id)!;
  Object.assign(pj, { 製品分類: src['製品分類'], 向け先: f.向け先, メーカー: f.メーカー, 開発区分: f.開発区分, 認証: f.認証, コピー元: srcId, TOPアセンブリ: top, 出図版: '' });
  // ドキュメントのフォルダ：コピー元にしかないフォルダも足す
  const have = new Set(sheet(d, 'PJ_文書').filter((x) => x['プロジェクトID'] === id).map((x) => String(x['フォルダ'])));
  const extraFolders = sheet(d, 'PJ_文書').filter((x) => x['プロジェクトID'] === srcId && x['種類'] === 'フォルダ' && !have.has(String(x['フォルダ'])));
  let dn = sheet(d, 'PJ_文書').length;
  d['PJ_文書'] = [...sheet(d, 'PJ_文書'), ...extraFolders.map((x) => ({ ...x, 文書ID: `D-${String(++dn).padStart(4, '0')}`, プロジェクトID: id, 更新者: user, 更新日: now().slice(0, 10) }))];
  // CADデータ：出図版を新しい品番の別ファイルにする（版1・登録済）。派生元を残す
  const srcCad = sheet(d, 'CADデータ').filter((c) => c['プロジェクト'] === srcId);
  const srcFiles = new Set(srcCad.map((c) => String(c['ファイル名'])));
  d['CADデータ'] = [...sheet(d, 'CADデータ'), ...srcCad.map((c) => ({
    ...c, ファイル名: map(String(c['ファイル名'])), 品番: renumber(String(c['品番']), from, to),
    品名: c['ファイル名'] === srcTop ? String(c['品名']).replace(String(src['機種']), f.機種) : c['品名'],
    版: 1, 状態: '登録済', フォルダ: f.プロジェクト名, プロジェクト: id, 登録者: user, 登録日: now().slice(0, 10), 派生元: `${c['ファイル名']}（版${c['版']}・${src['機種']}）`,
  }))];
  d['版履歴'] = [...sheet(d, '版履歴'), ...srcCad.map((c) => ({ ファイル名: map(String(c['ファイル名'])), 版: 1, 区分: '登録済', 登録日: now().slice(0, 10), サイズKB: 40 }))];
  // 構成：子が共通部品ならそのまま参照する
  d['構成'] = [...sheet(d, '構成'), ...sheet(d, '構成').filter((s) => srcFiles.has(String(s['親ファイル']))).map((s) => ({ ...s, 親ファイル: map(String(s['親ファイル'])), 子ファイル: srcFiles.has(String(s['子ファイル'])) ? map(String(s['子ファイル'])) : s['子ファイル'] }))];
  // EBOM：出図版のEBOMを新しい品番に置き換えて版1にする（手で足した品目も引き継ぐ）
  const ebom = sheet(d, 'EBOM').filter((e) => e['製品'] === srcTop).map((e) => ({
    ...e, 製品: top, 品番: renumber(String(e['品番']), from, to), CADファイル: e['CADファイル'] ? map(String(e['CADファイル'])) : '',
    構成パス: String(e['構成パス'] ?? '').split('/').map(map).join('/'),
  }));
  d['EBOM'] = [...sheet(d, 'EBOM'), ...ebom];
  d['EBOM_版履歴'] = [...sheet(d, 'EBOM_版履歴'), ...ebom.map((e) => ({ ...e, 版: 1 }))];
  d['EBOM_版'] = [...sheet(d, 'EBOM_版'), { 製品: top, 版: 1, 作成者: user, 作成日時: now(), メモ: `${src['機種']} の出図版からコピー` }];
  const setInfo = (k: string, v: string) => { const rows = sheet(d, '情報'); const x = rows.find((y) => y['項目'] === k); if (x) x['値'] = v; else d['情報'] = [...rows, { 項目: k, 値: v }]; };
  setInfo(`EBOM版:${top}`, '1');
  setInfo(`EBOM作成:${top}`, `${now()} ${user}`);
  // note：選んだものだけ。親子のつながりは両方コピーしたときだけ残す
  const idMap = new Map<string, string>();
  for (const n of sheet(d, 'ノート').filter((x) => noteIds.includes(String(x['ページID'])))) {
    const nid = newNoteId(d);
    idMap.set(String(n['ページID']), nid);
    d['ノート'] = [...sheet(d, 'ノート'), {
      ...n, ページID: nid, プロジェクト: id, 作成者: user, 作成日時: now(), 更新日時: now(), 共有: '',
      紐づけCAD: String(n['紐づけCAD'] ?? '').split(',').filter(Boolean).map(map).join(','), コピー元: n['ページID'],
    }];
  }
  for (const n of sheet(d, 'ノート').filter((x) => x['プロジェクト'] === id && x['親ID'])) n['親ID'] = idMap.get(String(n['親ID'])) ?? '';
  // スペック：引き継いで書き換えた値
  d['PJ_スペック'] = [...sheet(d, 'PJ_スペック'), ...Object.entries(specs).map(([項目, v]) => ({ プロジェクトID: id, 項目, 値: v.値, 値2: v.値2 }))];
  return { data: d, id, files: srcCad.length };
}
