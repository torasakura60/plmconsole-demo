// デモのデータ層。DBは使わず、PLM_Demo.xlsx（1ブック・複数シート）を読み込んで使う。
// 画面の操作はメモリ上のデータを書き換え、「残す」にしたときはExcelとしてダウンロードできる。
import * as XLSX from 'xlsx';

export type Row = Record<string, string | number>;
export type DemoData = Record<string, Row[]>;

export const SHEETS = ['情報', 'ローカルPC', '構成', 'CADデータ', '履歴', 'ユーザ', '承認ルート', '承認依頼', '承認記録', '版履歴', 'CADマスタ', 'ノート', 'コメント', 'PJ_一覧', 'PJ_設定', 'PJ_非稼働日', 'PJ_項目マスタ', 'PJ_ステータスマスタ', 'PJ_紐づけ', 'EBOM', 'プロジェクト', 'スクラップ', 'メーカー', '購入品', 'PJ_文書', 'PJ_試験', 'PJ_試作', '取出', 'SharePoint', 'Teams_チャネル', 'Teams_投稿', 'EBOM_版', 'EBOM_版履歴', 'PJ_雛形'] as const;

export async function loadDemoData(): Promise<DemoData> {
  const base = import.meta.env.BASE_URL;
  const res = await fetch(`${base}PLM_Demo.xlsx`);
  let wb: XLSX.WorkBook;
  if (res.ok) {
    wb = XLSX.read(await res.arrayBuffer(), { type: 'array' });
  } else {
    // .xlsx を置けない環境（社内確認用のプレビューなど）向け：base64のテキスト版を読む
    const alt = await fetch(`${base}PLM_Demo.xlsx.b64.txt`);
    if (!alt.ok) throw new Error(`PLM_Demo.xlsx を読み込めませんでした（${res.status}）`);
    wb = XLSX.read((await alt.text()).trim(), { type: 'base64' });
  }
  const data: DemoData = {};
  for (const name of wb.SheetNames) data[name] = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name]);
  return data;
}

export function downloadDemoData(data: DemoData) {
  const wb = XLSX.utils.book_new();
  for (const name of Object.keys(data)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data[name]), name);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  XLSX.writeFile(wb, `PLM_Demo_${stamp}.xlsx`);
}

// ダウンロードしたExcelを読み込んで続きから操作する
export async function readDemoFile(file: File): Promise<DemoData> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const missing = ['ローカルPC', 'CADデータ', 'ユーザ'].filter((s) => !wb.SheetNames.includes(s));
  if (missing.length) throw new Error(`このファイルはデモ用データではありません（シート「${missing.join('」「')}」がありません）`);
  const data: DemoData = {};
  for (const name of wb.SheetNames) data[name] = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name]);
  return data;
}
