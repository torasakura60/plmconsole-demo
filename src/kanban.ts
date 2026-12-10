// カンバン（設計書 v1.1 §11.6）。
// 1階層目：プロジェクト一覧（列＝現在のステータス）。2階層目：プロジェクトの中の3レーン（設計／試作手配／試験）。
// ステータス＝列、WF＝ある列から次の列へ進むときに要る承認。WFが要る移動はドラッグではできない。
import { DemoData, Row } from './data';
import { clone, now, PROJECT_STATUSES, projectOf, projectPerm, sheet } from './store';

export type Lane = '設計' | '試作手配' | '試験';
export const LANES: Lane[] = ['設計', '試作手配', '試験'];
export const LANE_COLUMNS: Record<Lane, string[]> = {
  設計: ['未着手', '設計中', 'DR待ち', '指摘対応', '出図申請中', '出図済'],
  試作手配: ['依頼書作成', '設計責任者承認', '見積', '発注承認', '発注済', '納品済', '納品確認済'],
  試験: ['依頼書作成', '試験部確認', '試験予定', '試験中', '試験終了', '結果確認済'],
};
/** デモの「今日」。予定日を過ぎたカードに ⏰ 遅れ を付ける */
export const DEMO_TODAY = '2026-12-10';

/** 役割：カードを動かせる人を決める */
export type Role = 'designer' | 'lead' | 'proto' | 'chief' | 'tester';
export const ROLE_LABEL: Record<Role, string> = { designer: '設計担当者', lead: '設計責任者', proto: '試作管理係', chief: '試作管理 上長', tester: '試験部' };

/**
 * 列から次の列への進み方。who がドラッグで動かせる人。wf があればドラッグでは進めず、承認で自動で進む（差戻しで戻る）。
 * submit は「この列へ入れる＝申請を出す」（申請の画面はパート④で作る）
 */
type Move = { who: Role; wf?: string; submit?: string };
const MOVES: Record<Lane, Record<string, Move>> = {
  設計: {
    未着手: { who: 'designer' }, 設計中: { who: 'designer' }, DR待ち: { who: 'designer' },
    指摘対応: { who: 'designer', submit: '出図申請（CADの承認WF）' },
    出図申請中: { who: 'lead', wf: '出図申請（設計責任者が承認）' },
  },
  試作手配: {
    依頼書作成: { who: 'designer', submit: '依頼書WF' },
    設計責任者承認: { who: 'lead', wf: '依頼書WF（設計責任者が承認）' },
    見積: { who: 'proto', submit: '試作発注WF' },
    発注承認: { who: 'chief', wf: '試作発注WF（試作管理 上長が承認）' },
    発注済: { who: 'proto' },
    納品済: { who: 'designer' },
  },
  試験: {
    依頼書作成: { who: 'lead', wf: '試験依頼書（設計責任者が承認）' },
    試験部確認: { who: 'tester' }, 試験予定: { who: 'tester' }, 試験中: { who: 'tester' },
    試験終了: { who: 'designer' },
  },
};
export const moveOf = (lane: Lane, col: string): Move | undefined => MOVES[lane][col];
export const nextCol = (lane: Lane, col: string) => { const cs = LANE_COLUMNS[lane]; return cs[cs.indexOf(col) + 1]; };

/** その人がそのプロジェクトで持つ役割 */
export function rolesOf(d: DemoData, pid: string, user: string): Role[] {
  const u = sheet(d, 'ユーザ').find((x) => x['ユーザID'] === user);
  const set = String(u?.['権限セット'] ?? '');
  if (set === '試作管理係') return ['proto'];
  if (set === '試作管理上長') return ['chief'];
  if (set === '試験部担当') return ['tester'];
  const p = projectOf(d, pid);
  const perm = projectPerm(p, user);
  const roles: Role[] = [];
  if (perm === '管理者' || perm === '編集') roles.push('designer');
  if (p && p['管理者'] === user) roles.push('lead');
  return roles;
}

export const cardsOf = (d: DemoData, pid: string) => sheet(d, 'カンバン').filter((c) => c['プロジェクトID'] === pid);
export const cardOf = (d: DemoData, id: string) => sheet(d, 'カンバン').find((c) => c['カードID'] === id);
export const linksOf = (d: DemoData, id: string) => sheet(d, 'カード連携').filter((l) => l['元カードID'] === id || l['先カードID'] === id)
  .map((l) => String(l['元カードID'] === id ? l['先カードID'] : l['元カードID']));

/**
 * from から to へドラッグで動かせるか。隣の列（前へ1つ・後ろへ1つ）だけ。
 * 前へ：その列の担当で、WFがないこと。後ろへ（戻す）：戻す先の列の担当で、WFがないこと
 */
export function canDrag(d: DemoData, card: Row, to: string, user: string): { ok: boolean; why?: string; submit?: string } {
  const lane = card['レーン'] as Lane;
  const cols = LANE_COLUMNS[lane];
  const from = String(card['列']);
  const i = cols.indexOf(from); const j = cols.indexOf(to);
  if (i === j) return { ok: false };
  if (Math.abs(i - j) !== 1) return { ok: false, why: '隣の列にだけ動かせます' };
  const mv = moveOf(lane, j > i ? from : to);
  if (!mv) return { ok: false, why: 'この列からは動かせません' };
  if (mv.wf) return { ok: false, why: j > i ? `「${mv.wf}」の承認で進みます（ドラッグでは進めません）` : `「${mv.wf}」の差戻しで戻ります` };
  const roles = rolesOf(d, String(card['プロジェクトID']), user);
  if (!roles.includes(mv.who)) return { ok: false, why: `${ROLE_LABEL[mv.who]}が動かします` };
  return { ok: true, submit: j > i ? mv.submit : undefined };
}

/** カードの次の手番の役割（印の 🔴 自分の担当 に使う）。最後の列なら null */
export function turnOf(card: Row): Role | null {
  const mv = moveOf(card['レーン'] as Lane, String(card['列']));
  return mv?.who ?? null;
}
export function isMyTurn(d: DemoData, card: Row, user: string) {
  const t = turnOf(card);
  if (!t) return false;
  if (!rolesOf(d, String(card['プロジェクトID']), user).includes(t)) return false;
  // 設計担当者の番は、カードの担当者本人だけ
  return t !== 'designer' || card['担当者'] === user;
}
export const isLate = (card: Row) => !!card['予定日'] && String(card['予定日']) < DEMO_TODAY && turnOf(card) !== null;

/** プロジェクトの現在のステータスを、中のカードから決める（設計書 §11.6-8） */
export function autoStatus(d: DemoData, pid: string): string {
  const cs = cardsOf(d, pid);
  const lane = (l: Lane) => cs.filter((c) => c['レーン'] === l);
  const idx = (l: Lane, c: Row) => LANE_COLUMNS[l].indexOf(String(c['列']));
  const design = lane('設計'); const proto = lane('試作手配'); const test = lane('試験');
  let s = '準備中';
  if (design.some((c) => idx('設計', c) >= 1)) s = 'DR1前';
  if (proto.some((c) => idx('試作手配', c) >= 2)) s = '試作出図済';
  if (test.some((c) => idx('試験', c) >= 2)) s = '試験';
  if (test.length > 0 && test.every((c) => c['列'] === '結果確認済')) s = '最終レビュー';
  if (design.length > 0 && design.every((c) => c['列'] === '出図済')) s = '出図';
  return s;
}
/** カードが動いたあと：自動の条件がいまの列より先なら進める（手で動かしたものは、次の条件までそのまま） */
function applyAuto(d: DemoData, pid: string) {
  const p = projectOf(d, pid);
  if (!p) return;
  const auto = autoStatus(d, pid);
  const cur = PROJECT_STATUSES.indexOf(String(p['現在のステータス'] ?? ''));
  if (PROJECT_STATUSES.indexOf(auto) > cur) p['現在のステータス'] = auto;
}

export function moveCard(src: DemoData, id: string, to: string, user: string): DemoData {
  const d = clone(src);
  const c = cardOf(d, id);
  if (!c) return src;
  c['列'] = to; c['更新日時'] = now(); c['更新者'] = user;
  applyAuto(d, String(c['プロジェクトID']));
  return d;
}

export function addDesignCard(src: DemoData, pid: string, f: { タイトル: string; 対象CAD: string; 予定日: string }, user: string): { data: DemoData; id: string } {
  const d = clone(src);
  const max = Math.max(0, ...sheet(d, 'カンバン').map((c) => Number(String(c['カードID']).replace(/\D/g, '')) || 0));
  const id = `K-${String(max + 1).padStart(4, '0')}`;
  const ver = f.対象CAD ? Number(sheet(d, 'CADデータ').find((x) => x['ファイル名'] === f.対象CAD)?.['版'] ?? '') || '' : '';
  d['カンバン'] = [...sheet(d, 'カンバン'), { カードID: id, プロジェクトID: pid, レーン: '設計', 列: '未着手', タイトル: f.タイトル, 担当者: user, 対象CAD: f.対象CAD, 版: ver, 予定日: f.予定日, 設計変更あり: 0, 作成者: user, 作成日時: now(), 更新日時: now() }];
  applyAuto(d, pid);
  return { data: d, id };
}

/** CADを登録し直したら（files＝TOPと版が上がったファイル）：そのCADの設計カードの版をそろえ、つながった試作・試験のカードに「設計変更あり」を付ける */
export function markDesignChange(d: DemoData, files: string[]) {
  const set = new Set(files);
  for (const c of sheet(d, 'カンバン')) {
    if (c['レーン'] !== '設計' || !set.has(String(c['対象CAD']))) continue;
    const ver = Number(sheet(d, 'CADデータ').find((x) => x['ファイル名'] === c['対象CAD'])?.['版'] ?? 0);
    {
      if (ver) c['版'] = ver;
      for (const other of linksOf(d, String(c['カードID']))) {
        const o = cardOf(d, other);
        if (o && o['レーン'] !== '設計' && o['列'] !== LANE_COLUMNS[o['レーン'] as Lane].slice(-1)[0]) o['設計変更あり'] = 1;
      }
    }
  }
}
export function clearDesignChange(src: DemoData, id: string): DemoData {
  const d = clone(src);
  const c = cardOf(d, id);
  if (c) c['設計変更あり'] = 0;
  return d;
}

/** 自分のプロジェクト：管理者か編集のメンバー（参照だけは入れない）、自分が担当のカードがある、
 *  または試作管理係・試験部なら自分のレーンのカードがあるプロジェクト */
export function isMyProject(d: DemoData, pid: string, user: string) {
  const p = sheet(d, 'プロジェクト').find((x) => x['プロジェクトID'] === pid);
  if (!p) return false;
  // 参照だけのメンバーは「自分のプロジェクト」に入れない（管理者・編集のメンバーだけ）
  if (String(p['メンバー'] ?? '').split(',').some((m) => m.split(':')[0] === user && m.split(':')[1] !== '参照')) return true;
  const cs = cardsOf(d, pid);
  if (cs.some((c) => c['担当者'] === user)) return true;
  const set = String(sheet(d, 'ユーザ').find((u) => u['ユーザID'] === user)?.['権限セット'] ?? '');
  const lane = set === '試作管理係' || set === '試作管理上長' ? '試作手配' : set === '試験部担当' ? '試験' : '';
  return !!lane && cs.some((c) => c['レーン'] === lane);
}
