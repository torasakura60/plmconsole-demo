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
const local = [...seen.values()];
const structure = rows.map(([lv, file, , , , , parent, qty]) => ({ 親ファイル: parent, 子ファイル: file, 員数: Number(qty), Lv: Number(lv) }));

const users = [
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
  { ルート: '量産移行', 段: 3, 承認者: 'shiro', 有効: 1 },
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
const cad = cv.map(([f, n, c, k, pn, v, s]) => ({ ファイル名: f, 品名: n, CAD: c, 区分: k, 品番: pn, 版: v, 状態: s, フォルダ: '全社/製品開発/搬送ユニット', 登録者: 'taro', 登録日: '2026-11-20' }));
const requests = [
  { 依頼ID: 'R-0001', ファイル名: 'CV_CONVEYOR_UNIT.SLDASM', 版: 2, ルート: '設計審査', 現在段: 1, 依頼者: 'taro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-30 16:20', コメント: 'ベルト幅を600mmに変更しました。' },
  { 依頼ID: 'R-0002', ファイル名: 'CV_DRIVE_ROLLER.SLDPRT', 版: 3, ルート: '標準承認', 現在段: 1, 依頼者: 'taro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-29 10:05', コメント: 'ローラ径の公差を見直しました。' },
  { 依頼ID: 'R-0003', ファイル名: 'CV_MOTOR_BRACKET.CATPart', 版: 2, ルート: '設計審査', 現在段: 1, 依頼者: 'shiro', 追加承認者: '', 状態: '承認待ち', 依頼日時: '2026-11-28 11:05', コメント: '取付穴位置を修正しました。' },
];
const history = cad.map((c) => ({ ファイル名: c.ファイル名, 版: c.版, 処理: '新規チェックイン', 処理者: 'taro', 日時: '2026-11-20 10:00' }));
const folders = [
  { パス: '全社' }, { パス: '全社/製品開発' }, { パス: '全社/製品開発/フロントサスペンション' },
  { パス: '全社/製品開発/搬送ユニット' }, { パス: '全社/共通部品' }, { パス: '全社/技術文書' },
];
const info = [
  { 項目: 'データ名', 値: 'PLMconsole 操作デモ用データ' },
  { 項目: '説明', 値: '表示されるデータはすべて架空のサンプルです' },
  { 項目: '作成日', 値: '2026-12-07' },
  { 項目: '最終同期日時', 値: '' },
];
// 文書はSharePointで管理（PDMには登録しない）。デモではリンクの見本と本文の抜粋を持つ
const sharepoint = [
  { 文書名: '整備要領書_フロントフォーク.pdf', サイト: '設計部 > 技術文書', URL: 'https://example.sharepoint.com/sites/design/docs/fork-service.pdf', 本文: 'インナーチューブの振れは0.2mm以内とする。オイルシール交換時はアウターチューブを加熱しない。', 紐づけ先: 'FS_FORK_L_ASSY.CATProduct' },
  { 文書名: '強度計算書_インナーチューブφ48.xlsx', サイト: '設計部 > 計算書', URL: 'https://example.sharepoint.com/sites/design/calc/inner-tube-48.xlsx', 本文: 'インナーチューブ外径φ48、肉厚2.0mmでの曲げ応力を確認した。安全率1.8。', 紐づけ先: 'FS_INNER_TUBE_L_ASSY.CATProduct' },
  { 文書名: 'DR議事録_2026-11-25.docx', サイト: '設計部 > 会議', URL: 'https://example.sharepoint.com/sites/design/meeting/dr-20261125.docx', 本文: 'アウターチューブの肉抜き形状を見直す。ステアリングダンパの取付位置は現状維持。', 紐づけ先: 'FS_OUTER_TUBE_L.CATPart' },
];

const wb = XLSX.utils.book_new();
const add = (name, data) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), name);
add('情報', info);
add('ローカルPC', local);
add('構成', structure);
add('CADデータ', cad);
add('履歴', history);
add('ユーザ', users);
add('承認ルート', routes);
add('承認依頼', requests);
add('承認記録', []);
add('フォルダ', folders);
add('取出', []);
add('SharePoint', sharepoint);
mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/PLM_Demo.xlsx', import.meta.url), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log(`PLM_Demo.xlsx: ローカルPC ${local.length} / 構成 ${structure.length} / CADデータ ${cad.length}`);
