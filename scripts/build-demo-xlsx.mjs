// デモ用データ（PLM_Demo.xlsx）を生成する。1ブック・複数シート。
// 入力: data/fs_front_suspension_bom.csv（フロントサスペンション 198ファイル）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import * as XLSX from 'xlsx';

const csv = readFileSync(new URL('../data/fs_front_suspension_bom.csv', import.meta.url), 'utf8').replace(/^﻿/, '');
const rows = csv.trim().split(/\r?\n/).slice(1).map((l) => l.split(','));

// ローカルPC：ユニークなファイル（インスタンスは構成シートで表す）
const seen = new Map();
for (const [lv, file, name, cad, kind, pn] of rows) {
  if (!seen.has(file)) seen.set(file, { ファイル名: file, 品名: name, CAD: cad, 区分: kind, 品番: pn, 更新日時: '2026-12-01 09:12', サイズKB: 30 + ((file.length * 97) % 900), 存在: 1, 編集済: 0 });
}
const local = [...seen.values()].map((r) => ({ ...r, 所有者: 'taro' }));
const structure = rows.map(([lv, file, , , , , parent, qty]) => ({ 親ファイル: parent, 子ファイル: file, 員数: Number(qty), Lv: Number(lv) }));

// 共通部品：ボルトなどの標準品はプロジェクトに関係なく登録済み（承認済）。アップロードでは登録し直さず参照する
const stdFiles = local.filter((r) => r.区分 === 'STD');
const commonCad = stdFiles.map((r) => ({ ファイル名: r.ファイル名, 品名: r.品名, CAD: r.CAD, 区分: r.区分, 品番: r.品番, 版: 1, 状態: '承認済', フォルダ: '共通部品', プロジェクト: '', 共通部品: 1, 登録者: 'ichiro', 登録日: '2026-06-01' }));

// 購入品：共通部品のうち購入するもの。メーカー（製造元・仕入先）で管理する。会社名はすべて架空
const makers = [
  { メーカーID: 'MK01', 名称: '架空ねじ製作所', 区分: '製造元' },
  { メーカーID: 'MK02', 名称: '東和シール化成（架空）', 区分: '製造元' },
  { メーカーID: 'MK03', 名称: '架空ベアリング工業', 区分: '製造元' },
  { メーカーID: 'MK04', 名称: '架空ばね・止め輪', 区分: '製造元' },
  { メーカーID: 'MK11', 名称: '架空商事', 区分: '仕入先' },
  { メーカーID: 'MK12', 名称: '中央部品販売（架空）', 区分: '仕入先' },
];
const purchase = stdFiles.map((r, i) => {
  const n = r.品名;
  const [maker, vendor, unit, base, pre] =
    /Oリング|グロメット/.test(n) ? ['MK02', 'MK12', '50個', 18, 'TW'] :
    /軸受/.test(n) ? ['MK03', 'MK12', '1個', 420, 'KB'] :
    /止め輪|座金|割りピン/.test(n) ? ['MK04', 'MK11', '100個', 6, 'KS'] :
    ['MK01', 'MK11', '100個', 12, 'KN'];
  const price = Math.round(base * (1 + ((n.length * 37 + i * 11) % 60) / 100) * 10) / 10;
  return { 社内品番: r.品番, 部品名: n, 社外品番: `${pre}-${String(r.品番).replace(/^STD-/, '').replace(/[^A-Za-z0-9]/g, '')}`, 購入単位: unit, 単価: price, 製造元: maker, 購入元: vendor };
});

// 設計者（saburo）のPC：派生機種 FS-750 のファイル。構成は同じで、標準品は共通部品をそのまま使う
const to750 = (f) => (f && f.startsWith('FS_') ? f.replace(/^FS_/, 'FS750_') : f);
const local750 = [...seen.values()].filter((r) => r.区分 !== 'STD').map((r) => ({ ...r, ファイル名: to750(r.ファイル名), 品番: String(r.品番).replace(/^FS-/, 'FS750-'), 更新日時: '2026-12-07 18:40', 所有者: 'saburo' }));
const top750 = local750.find((r) => r.ファイル名 === 'FS750_FRONT_SUSPENSION.CATProduct');
if (top750) top750.品名 = 'フロントサスペンション FS-750 総組';
const structure750 = structure.map((r) => ({ ...r, 親ファイル: to750(r.親ファイル), 子ファイル: to750(r.子ファイル) }));

const users = [
  { ユーザID: 'saburo', 氏名: '設計 三郎', 部門: '設計一部', 権限セット: '一般設計者', 承認者フラグ: 0, 有効: 1 },
  { ユーザID: 'taro', 氏名: '設計 太郎', 部門: '設計一部', 権限セット: '一般設計者', 承認者フラグ: 0, 有効: 1 },
  { ユーザID: 'hanako', 氏名: '承認 花子', 部門: '設計一部', 権限セット: '設計承認者', 承認者フラグ: 1, 有効: 1 },
  { ユーザID: 'jiro', 氏名: '品証 次郎', 部門: '品質保証部', 権限セット: '設計承認者', 承認者フラグ: 1, 有効: 1 },
  { ユーザID: 'goro', 氏名: '検図 五郎', 部門: '設計二部', 権限セット: '設計検図者', 承認者フラグ: 0, 有効: 1 },
  { ユーザID: 'shiro', 氏名: '製造 四郎', 部門: '製造部', 権限セット: '製造担当者', 承認者フラグ: 0, 有効: 1 },
  { ユーザID: 'ichiro', 氏名: '管理 一郎', 部門: '情報システム部', 権限セット: 'システム管理者', 承認者フラグ: 0, 有効: 1 },
];
const routes = [
  { ルート: '標準承認', 段: 1, 承認者: 'hanako', 有効: 1 },
  { ルート: '設計審査', 段: 1, 承認者: 'hanako', 有効: 1 },
  { ルート: '設計審査', 段: 2, 承認者: 'jiro', 有効: 1 },
  { ルート: '量産移行', 段: 1, 承認者: 'hanako', 有効: 1 },
  { ルート: '量産移行', 段: 2, 承認者: 'jiro', 有効: 1 },
  { ルート: '共通部品', 段: 1, 承認者: 'hanako', 有効: 1 },
];
// 承認者・管理者のシナリオを単独で試せるよう、別製品（搬送ユニット）を登録済みにしておく
const cv = [
  ['CV_CONVEYOR_UNIT.SLDASM', '搬送ユニット 総組', 'SOLIDWORKS', 'ASSY', 'CV-0000', 2, '承認待ち'],
  ['CV_DRIVE_ROLLER.SLDPRT', '駆動ローラ', 'SOLIDWORKS', 'PART', 'CV-0001', 3, '承認待ち'],
  ['CV_FRAME_SIDE_L.SLDPRT', 'サイドフレーム（左）', 'SOLIDWORKS', 'PART', 'CV-0002', 1, '承認済'],
  ['CV_FRAME_SIDE_R.SLDPRT', 'サイドフレーム（右）', 'SOLIDWORKS', 'PART', 'CV-0003', 1, '承認済'],
  ['CV_BELT.SLDPRT', '搬送ベルト', 'SOLIDWORKS', 'PART', 'CV-0004', 4, '登録済'],
  ['CV_MOTOR_BRACKET.CATPart', 'モータブラケット', 'CATIA V5', 'PART', 'CV-0005', 2, '承認待ち'],
];
const cad = cv.map(([f, n, c, k, pn, v, s]) => ({ ファイル名: f, 品名: n, CAD: c, 区分: k, 品番: pn, 版: v, 状態: s, フォルダ: '搬送ユニット CV-600 開発', プロジェクト: 'P-0001', 共通部品: 0, 登録者: 'taro', 登録日: '2026-11-20' }));
const requests = [
  { 依頼ID: 'R-0001', ファイル名: 'CV_CONVEYOR_UNIT.SLDASM', 版: 2, ルート: '設計審査', 現在段: 1, 依頼者: 'taro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-30 16:20', コメント: 'ベルト幅を600mmに変更しました。' },
  { 依頼ID: 'R-0002', ファイル名: 'CV_DRIVE_ROLLER.SLDPRT', 版: 3, ルート: '標準承認', 現在段: 1, 依頼者: 'taro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-29 10:05', コメント: 'ローラ径の公差を見直しました。' },
  { 依頼ID: 'R-0003', ファイル名: 'CV_MOTOR_BRACKET.CATPart', 版: 2, ルート: '設計審査', 現在段: 1, 依頼者: 'shiro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-28 11:05', コメント: '取付穴位置を修正しました。' },
];
const history = cad.map((c) => ({ ファイル名: c.ファイル名, 版: c.版, 処理: '新規チェックイン', 処理者: 'taro', 日時: '2026-11-20 10:00' }));
const info = [
  { 項目: 'データ名', 値: 'PLMconsole 操作デモ用データ' },
  { 項目: '説明', 値: '表示されるデータはすべて架空のサンプルです' },
  { 項目: '作成日', 値: '2026-12-07' },
  { 項目: '最終同期日時', 値: '' },
  { 項目: '保存世代数', 値: 3 },
  { 項目: '自動整理', 値: 0 },
];
// 文書はSharePointで管理（PDMには登録しない）。デモではリンクの見本と本文の抜粋を持つ
const sharepoint = [
  { 文書名: '整備要領書_フロントフォーク.pdf', サイト: '設計部 > 技術文書', URL: 'https://example.sharepoint.com/sites/design/docs/fork-service.pdf', 本文: 'インナーチューブの振れは0.2mm以内とする。オイルシール交換時はアウターチューブを加熱しない。', 紐づけ先: 'FS_FORK_L_ASSY.CATProduct' },
  { 文書名: '強度計算書_インナーチューブφ48.xlsx', サイト: '設計部 > 計算書', URL: 'https://example.sharepoint.com/sites/design/calc/inner-tube-48.xlsx', 本文: 'インナーチューブ外径φ48、肉厚2.0mmでの曲げ応力を確認した。安全率1.8。', 紐づけ先: 'FS_INNER_TUBE_L_ASSY.CATProduct' },
  { 文書名: 'DR議事録_2026-11-25.docx', サイト: '設計部 > 会議', URL: 'https://example.sharepoint.com/sites/design/meeting/dr-20261125.docx', 本文: 'アウターチューブの肉抜き形状を見直す。ステアリングダンパの取付位置は現状維持。', 紐づけ先: 'FS_OUTER_TUBE_L.CATPart' },
];

// 版履歴：PDMに残っている版。承認済の版は証跡として世代整理の対象外
const versions = [
  ['CV_CONVEYOR_UNIT.SLDASM', 1, '承認済', '2026-10-02', 2400], ['CV_CONVEYOR_UNIT.SLDASM', 2, '通常', '2026-11-30', 2460],
  ['CV_DRIVE_ROLLER.SLDPRT', 1, '通常', '2026-09-10', 310], ['CV_DRIVE_ROLLER.SLDPRT', 2, '承認済', '2026-10-01', 318], ['CV_DRIVE_ROLLER.SLDPRT', 3, '通常', '2026-11-29', 322],
  ['CV_FRAME_SIDE_L.SLDPRT', 1, '承認済', '2026-10-01', 880], ['CV_FRAME_SIDE_R.SLDPRT', 1, '承認済', '2026-10-01', 880],
  ['CV_BELT.SLDPRT', 1, '通常', '2026-08-20', 420], ['CV_BELT.SLDPRT', 2, '承認済', '2026-09-05', 432], ['CV_BELT.SLDPRT', 3, '通常', '2026-10-14', 436], ['CV_BELT.SLDPRT', 4, '通常', '2026-11-18', 441],
  ['CV_MOTOR_BRACKET.CATPart', 1, '通常', '2026-10-20', 205], ['CV_MOTOR_BRACKET.CATPart', 2, '通常', '2026-11-28', 212],
].map(([f, v, k, dt, kb]) => ({ ファイル名: f, 版: v, 区分: k, 登録日: dt, サイズKB: kb }));
const cadMaster = [
  { CAD: 'CATIA V5', 拡張子: 'CATPart, CATProduct', 既定の表示形式: 'XVL', 構成の読取: 1, 有効: 1 },
  { CAD: 'NX', 拡張子: 'prt', 既定の表示形式: 'XVL', 構成の読取: 1, 有効: 1 },
  { CAD: 'SOLIDWORKS', 拡張子: 'SLDPRT, SLDASM', 既定の表示形式: 'Web3D', 構成の読取: 1, 有効: 1 },
  { CAD: 'Creo', 拡張子: 'prt, asm', 既定の表示形式: 'XVL', 構成の読取: 1, 有効: 0 },
];


// note：Notion風のページ。本文はエディタのHTML。共有は「ユーザID:参照|編集」をカンマ区切り
const notes = [
  { ページID: 'N-0001', 親ID: '', タイトル: 'フロントフォーク設計メモ', 作成者: 'taro', 作成日時: '2026-11-20 09:30', 更新日時: '2026-12-01 17:40', ピン: 1, 色: 'yellow', アーカイブ: 0, 紐づけCAD: 'FS_OUTER_TUBE_L.CATPart,FS_FORK_L_ASSY.CATProduct', 共有: 'hanako:参照',
    本文: '<h2>目的</h2><p>アウターチューブの軽量化（目標 −8%）と、取付剛性の維持を両立する。</p><h2>検討メモ</h2><ul><li>肉抜きは内側のリブ形状で行う</li><li>ボトムケースとの勘合長は現状 45mm を維持</li><li>関連部品：<a href="#cad/FS_OUTER_TUBE_L.CATPart">FS_OUTER_TUBE_L.CATPart</a></li></ul><h2>やること</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>現行形状の強度確認</p></li><li data-type="taskItem" data-checked="false"><p>肉抜き案を2つ作る</p></li><li data-type="taskItem" data-checked="false"><p>DRで案を決める</p></li></ul>' },
  { ページID: 'N-0002', 親ID: 'N-0001', タイトル: '課題表', 作成者: 'taro', 作成日時: '2026-11-21 10:00', 更新日時: '2026-12-02 11:15', ピン: 0, 色: '', アーカイブ: 0, 紐づけCAD: '', 共有: 'hanako:編集',
    本文: '<p>表のセルをクリックすると、その場で書き換えられます。</p><table><tbody><tr><th><p>No</p></th><th><p>課題</p></th><th><p>担当</p></th><th><p>期限</p></th><th><p>状態</p></th></tr><tr><td><p>1</p></td><td><p>肉抜き後のたわみ量の確認</p></td><td><p>設計 太郎</p></td><td><p>12/10</p></td><td><p>対応中</p></td></tr><tr><td><p>2</p></td><td><p>オイルシール圧入部の真円度</p></td><td><p>品証 次郎</p></td><td><p>12/15</p></td><td><p>未着手</p></td></tr><tr><td><p>3</p></td><td><p>ステアリングダンパの干渉</p></td><td><p>設計 太郎</p></td><td><p>12/05</p></td><td><p>完了</p></td></tr></tbody></table>' },
  { ページID: 'N-0003', 親ID: '', タイトル: 'DR議事録 2026-11-25', 作成者: 'hanako', 作成日時: '2026-11-25 15:00', 更新日時: '2026-11-25 16:10', ピン: 0, 色: 'blue', アーカイブ: 0, 紐づけCAD: 'FS_OUTER_TUBE_L.CATPart', 共有: 'taro:編集,jiro:参照',
    本文: '<h2>出席者</h2><p>承認 花子、品証 次郎、設計 太郎</p><h2>決定事項</h2><ol><li><p>アウターチューブの肉抜き形状を見直す</p></li><li><p>ステアリングダンパの取付位置は現状維持</p></li></ol><h2>宿題</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>肉抜き案の提出（設計 太郎）</p></li></ul>' },
  { ページID: 'N-0004', 親ID: '', タイトル: '搬送ユニット 量産移行チェック', 作成者: 'jiro', 作成日時: '2026-11-27 13:20', 更新日時: '2026-11-30 09:05', ピン: 0, 色: 'green', アーカイブ: 0, 紐づけCAD: 'CV_CONVEYOR_UNIT.SLDASM', 共有: 'hanako:参照,taro:参照,ichiro:参照',
    本文: '<h2>確認項目</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>ベルト幅 600mm の図面反映</p></li><li data-type="taskItem" data-checked="false"><p>駆動ローラの公差</p></li><li data-type="taskItem" data-checked="false"><p>モータブラケットの取付穴</p></li></ul>' },
  { ページID: 'N-0005', 親ID: '', タイトル: '旧案：倒立フォークの検討', 作成者: 'taro', 作成日時: '2026-10-02 10:00', 更新日時: '2026-10-05 18:00', ピン: 0, 色: 'gray', アーカイブ: 1, 紐づけCAD: '', 共有: '',
    本文: '<p>コストが合わず見送り。参考のため残す。</p>' },
];
const comments = [
  { ページID: 'N-0003', 投稿者: 'hanako', 本文: '@設計 太郎 肉抜き案は次回のDRまでにお願いします。', 日時: '2026-11-25 16:12' },
  { ページID: 'N-0001', 投稿者: 'hanako', 本文: '目標の −8% は量産時の重量で見ていますか？', 日時: '2026-12-01 18:02' },
];

// プロジェクト管理：スケジュールボードの一覧表形式（シート名は PJ_ ＋ ボードのシート名）
const pjRows = [];
const pjRow = (id, parent, kind, vendor, name, st, bid = '', cat = '', label = '', s = '', e = '', pred = '', note = '') =>
  pjRows.push({ プロジェクトID: id === 'R6' || id === 'R7' ? 'P-0001' : 'P-0002', スケジュールID: id, 親スケジュールID: parent, 種別: kind, 担当: vendor, 対象名: name, Status: st, 項目ID: bid, 項目: cat, ラベル: label, 開始日: s, 終了日: e, 先行項目ID: pred, ずらし日数: pred ? 1 : '', 備考: note });
pjRow('R1', '', '見出し', '', 'フロントサスペンション 開発', '');
pjRow('R2', 'R1', '通常', '設計一部', 'フロントフォーク', '進行中', 'FSP-01', '設計', '構想・基本設計', '2026-11-02', '2026-11-20');
pjRow('R2', 'R1', '通常', '設計一部', 'フロントフォーク', '進行中', 'FSP-02', '設計', '詳細設計（肉抜き）', '2026-11-24', '2026-12-18', 'FSP-01');
pjRow('R2', 'R1', '通常', '設計一部', 'フロントフォーク', '進行中', 'FSP-03', 'DR', 'DR', '2026-11-25', '2026-11-25');
pjRow('R3', 'R1', '通常', '設計二部', 'ステアリング・ブラケット', '進行中', 'FSP-04', '設計', '詳細設計', '2026-11-16', '2026-12-11');
pjRow('R4', 'R1', '通常', '品質保証部', '試作・評価', '未着手', 'FSP-05', '試作', '試作品手配', '2026-12-21', '2027-01-15', 'FSP-02');
pjRow('R4', 'R1', '通常', '品質保証部', '試作・評価', '未着手', 'FSP-06', '評価', '強度・耐久評価', '2027-01-18', '2027-02-19', 'FSP-05');
pjRow('R5', 'R1', '通常', '製造部', '量産準備', '未着手', 'FSP-07', '承認', '量産移行の承認', '2027-02-26', '2027-02-26', 'FSP-06');
pjRow('R6', '', '見出し', '', '搬送ユニット 改良', '');
pjRow('R7', 'R6', '通常', '設計一部', 'ベルト幅変更', '完了間近', 'FSP-08', '設計', 'ベルト幅 600mm 化', '2026-11-09', '2026-11-30');
pjRow('R7', 'R6', '通常', '設計一部', 'ベルト幅変更', '完了間近', 'FSP-09', '承認', '設計審査', '2026-12-01', '2026-12-09', 'FSP-08');
const pjSet = [
  { 項目: 'プロジェクト名', 値: '製品開発 日程' }, { 項目: 'サブタイトル', 値: 'PLMconsole デモ用（架空）' },
  { 項目: 'プロジェクト開始日', 値: '2026-11-01' }, { 項目: 'スケール（1列の日数）', 値: 7 }, { 項目: '表示開始（開始日から何日後）', 値: 0 },
  { 項目: '週の始まり', 値: '月曜' }, { 項目: '今日線', 値: '表示する' }, { 項目: '休みの曜日', 値: '土・日' }, { 項目: '認識コード', 値: 'FSP' },
  { 項目: '日数の数え方', 値: '稼働日で数える' }, { 項目: '非稼働日を塗る', 値: '塗る（日スケールのとき）' },
];
const pjCats = [
  { 項目ID: 'FSP-C1', 項目: '設計', 色: '#2f6fb0', 凡例に出す: '○', 有効: '○', 並び順: 1 },
  { 項目ID: 'FSP-C2', 項目: 'DR', 色: '#c0392b', 凡例に出す: '○', 有効: '○', 並び順: 2 },
  { 項目ID: 'FSP-C3', 項目: '試作', 色: '#d68910', 凡例に出す: '○', 有効: '○', 並び順: 3 },
  { 項目ID: 'FSP-C4', 項目: '評価', 色: '#6c3483', 凡例に出す: '○', 有効: '○', 並び順: 4 },
  { 項目ID: 'FSP-C5', 項目: '承認', 色: '#1e8449', 凡例に出す: '○', 有効: '○', 並び順: 5 },
];
const pjSts = [
  { ステータスID: 'S1', ステータス: '未着手', 色: '#9aa5b1' }, { ステータスID: 'S2', ステータス: '進行中', 色: '#2f80ed' },
  { ステータスID: 'S3', ステータス: '完了間近', 色: '#27ae60' }, { ステータスID: 'S4', ステータス: '完了', 色: '#6b7785' },
];
const pjHol = [
  { 日付: '2026-12-29', 区分: '休日', 名称: '年末休暇' }, { 日付: '2026-12-30', 区分: '休日', 名称: '年末休暇' }, { 日付: '2026-12-31', 区分: '休日', 名称: '年末休暇' },
  { 日付: '2027-01-01', 区分: '休日', 名称: '元日' }, { 日付: '2027-01-11', 区分: '休日', 名称: '成人の日' },
];
// バー（項目）とCADデータ・noteの紐づけ。PLMconsole側で持つ
const pjLinks = [
  { 項目ID: 'FSP-02', 種類: 'CAD', 対象: 'FS_OUTER_TUBE_L.CATPart' },
  { 項目ID: 'FSP-02', 種類: 'note', 対象: 'N-0001' },
  { 項目ID: 'FSP-03', 種類: 'note', 対象: 'N-0003' },
  { 項目ID: 'FSP-08', 種類: 'CAD', 対象: 'CV_CONVEYOR_UNIT.SLDASM' },
  { 項目ID: 'FSP-09', 種類: 'note', 対象: 'N-0004' },
];

const wb = XLSX.utils.book_new();
const add = (name, data) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), name);
add('情報', info);
add('ローカルPC', [...local, ...local750]);
add('構成', [...structure, ...structure750]);
add('CADデータ', [...cad, ...commonCad]);
add('履歴', history);
add('ユーザ', users);
add('承認ルート', routes);
add('承認依頼', requests);
add('承認記録', []);
add('版履歴', [...versions, ...commonCad.map((c) => ({ ファイル名: c.ファイル名, 版: 1, 区分: '承認済', 登録日: c.登録日, サイズKB: 40 }))]);
add('CADマスタ', cadMaster);
add('ノート', notes);
add('コメント', comments);
add('PJ_一覧', pjRows);
add('PJ_設定', pjSet);
add('PJ_非稼働日', pjHol);
add('PJ_項目マスタ', pjCats);
add('PJ_ステータスマスタ', pjSts);
add('PJ_紐づけ', pjLinks);
add('EBOM', []);
add('メーカー', makers);
add('購入品', purchase);
// スクラップ（v0.9）：メールやWebの記事を気軽に集める。共有は note と同じ「ユーザID:参照|編集」。URLはすべて架空
add('スクラップ', [
  { スクラップID: 'S-0001', 種類: 'URL', タイトル: 'アルミ鍛造フォークの軽量化事例 ― リブ配置で8%減', URL: 'https://mono-tech.example/articles/forged-fork-rib', サイト: 'ものづくり技術ジャーナル', 要約: '倒立フォークのアウターチューブで、内側リブの配置を見直して剛性を保ったまま8%軽くした事例。CAEでの評価手順も紹介。', 出どころ: '', メモ: 'FS-700のアウターチューブ肉抜きの参考に', タグ: '軽量化,フォーク', ピン: 1, 色: 'yellow', アーカイブ: 0, プロジェクト: 'P-0002', 変換note: '', 作成者: 'taro', 共有: 'saburo:参照', 作成日時: '2026-12-03 08:42', 更新日時: '2026-12-03 08:50' },
  { スクラップID: 'S-0002', 種類: '本文', タイトル: '【見積回答】フランジボルト M6×12 単価改定のお知らせ', URL: '', サイト: '', 要約: 'いつもお世話になっております。標準ボルトの一部につき、1月出荷分から単価を改定いたします。対象：フランジボルト M6×12／M8×20 …', 出どころ: '差出人: 営業部（架空商事）', メモ: '共通部品の手配区分を見直すときに確認', タグ: '購買,共通部品', ピン: 0, 色: '', アーカイブ: 0, プロジェクト: '', 変換note: '', 作成者: 'taro', 共有: '', 作成日時: '2026-12-04 17:15', 更新日時: '2026-12-04 17:15' },
  { スクラップID: 'S-0003', 種類: 'URL', タイトル: 'サスペンション用Oリングの選び方（材質と硬度）', URL: 'https://seal-guide.example/o-ring/suspension', サイト: 'シール技術ガイド', 要約: 'NBR・FKM・HNBRの違いと、フォークオイルに合う硬度の目安。低温でのつぶれ率にも注意。', 出どころ: '', メモ: '', タグ: 'シール', ピン: 0, 色: 'blue', アーカイブ: 0, プロジェクト: '', 変換note: '', 作成者: 'saburo', 共有: '', 作成日時: '2026-12-06 12:30', 更新日時: '2026-12-06 12:30' },
  { スクラップID: 'S-0004', 種類: 'URL', タイトル: '設計審査（DR）を短くする5つのコツ', URL: 'https://pm-note.example/dr-tips', サイト: '開発マネジメント便り', 要約: '事前に3Dデータを共有しておく、論点を3つに絞る、宿題は担当と期限をその場で決める、など。', 出どころ: '', メモ: '次のDRで試す', タグ: 'DR', ピン: 0, 色: 'green', アーカイブ: 0, プロジェクト: '', 変換note: '', 作成者: 'hanako', 共有: 'taro:参照,jiro:参照', 作成日時: '2026-12-05 09:10', 更新日時: '2026-12-05 09:10' },
  { スクラップID: 'S-0005', 種類: 'URL', タイトル: '展示会レポート：二輪部品の最新トレンド', URL: 'https://mono-tech.example/reports/expo-2026', サイト: 'ものづくり技術ジャーナル', 要約: '電動化に合わせた軽量サスペンション、樹脂フェンダーの一体成形などが目立った。', 出どころ: '', メモ: '', タグ: '展示会', ピン: 0, 色: 'gray', アーカイブ: 1, プロジェクト: '', 変換note: '', 作成者: 'taro', 共有: '', 作成日時: '2026-11-15 19:00', 更新日時: '2026-11-15 19:00' },
]);
// プロジェクト（v0.8）：作業の単位。基本は機種ごとに1つ。メンバーは「ユーザID:管理者|編集|参照」をカンマ区切り
add('プロジェクト', [
  { プロジェクトID: 'P-0001', 機種: 'CV-600', コード: 'CV600', プロジェクト名: '搬送ユニット CV-600 開発', 開始: '2026-09-01', 終了: '2027-03-31', 管理者: 'taro', メンバー: 'taro:管理者,saburo:編集,hanako:参照,jiro:参照', TOPアセンブリ: 'CV_CONVEYOR_UNIT.SLDASM', 状態: '進行中', 作成日時: '2026-09-01 09:00' },
  { プロジェクトID: 'P-0002', 機種: 'FS-700', コード: 'FS700', プロジェクト名: 'フロントサスペンション開発', 開始: '2026-11-01', 終了: '2027-03-31', 管理者: 'taro', メンバー: 'taro:管理者,goro:編集,hanako:参照,jiro:参照', TOPアセンブリ: 'FS_FRONT_SUSPENSION.CATProduct', 状態: '進行中', 作成日時: '2026-11-01 09:00' },
]);
add('取出', []);
add('SharePoint', sharepoint);
mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/PLM_Demo.xlsx', import.meta.url), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log(`PLM_Demo.xlsx: ローカルPC ${local.length + local750.length} / 構成 ${structure.length + structure750.length} / CADデータ ${cad.length + commonCad.length}`);
