// 手順ガイド：データの状態から、いまどの手順か・次にどこを押すかを決める
import { DemoData } from './data';
import { cadOf, checkoutOf, localOf, sheet, TOP_FILE } from './store';
import { RoleId } from './scenarios';

export const EDIT_FILE = 'FS_OUTER_TUBE_L.CATPart';

export type GuideStep = {
  title: string;
  hint: string;
  page: string;
  /** 光らせる場所（data-guide 属性の値） */
  target: string | ((d: DemoData) => string);
  done: (d: DemoData) => boolean;
};

const userSteps: GuideStep[] = [
  {
    title: '198ファイルを構成ごと登録', page: 'work', target: 'register',
    hint: `作業フォルダを開き、左のローカルPCにある ${TOP_FILE} を右の枠へドラッグします（「PDMへ登録」ボタンでも同じです）。下位の197ファイルも構成ごと登録されます。`,
    done: (d) => !!cadOf(d, TOP_FILE),
  },
  {
    title: '全文検索してチェックアウト', page: 'search', target: 'checkout',
    hint: `データ検索で「アウターチューブ」と入れて検索します。ファイル名や品名に加えて、SharePointの文書の本文も見つかります。結果から ${EDIT_FILE} を選んで「チェックアウト」を押しましょう。`,
    done: (d) => checkoutOf(d, EDIT_FILE)?.['取出方法'] === 'チェックアウト' || Number(cadOf(d, EDIT_FILE)?.['版'] ?? 0) >= 2,
  },
  {
    title: 'CADで編集して同期する', page: 'work', target: (d) => (Number(localOf(d, EDIT_FILE)?.['編集済'] ?? 0) === 1 ? 'sync' : 'edit'),
    hint: `ローカルPCで ${EDIT_FILE} を選んで「CADで編集」を押し、右上の「同期」を押します。PC上の変更が「ローカル更新あり」と判定され、最終同期日時が更新されます。同期は自動では行われません。`,
    done: (d) => checkoutOf(d, EDIT_FILE)?.['同期'] === 'ローカル更新あり' || Number(cadOf(d, EDIT_FILE)?.['版'] ?? 0) >= 2,
  },
  {
    title: 'チェックインして登録', page: 'work', target: 'checkin',
    hint: `取出状況の一覧で ${EDIT_FILE} を選び「チェックイン」を押します。版が1つ上がり、編集のロックが外れます。`,
    done: (d) => Number(cadOf(d, EDIT_FILE)?.['版'] ?? 0) >= 2,
  },
  {
    title: '承認ルートを選んで承認依頼', page: 'request', target: 'request',
    hint: '承認依頼の画面でルートを選ぶと、承認者が自動で入ります。承認者フラグのある人を追加することもできます。コメントを書いて「承認を依頼」を押しましょう。',
    done: (d) => sheet(d, '承認依頼').some((r) => r['ファイル名'] === EDIT_FILE && r['依頼者'] === 'taro'),
  },
];

export const GUIDES: Record<RoleId, GuideStep[]> = { user: userSteps, approver: [], admin: [] };

export function currentStep(role: RoleId, d: DemoData) {
  const steps = GUIDES[role];
  const i = steps.findIndex((s) => !s.done(d));
  const step = i === -1 ? null : steps[i];
  const target = step ? (typeof step.target === 'function' ? step.target(d) : step.target) : '';
  return { steps, index: i === -1 ? steps.length : i, step, target };
}
