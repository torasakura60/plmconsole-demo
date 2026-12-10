// 手順ガイド：データの状態から、いまどの手順か・次にどこを押すかを決める
import { DemoData } from './data';
import { allRouteRows, cadOf, checkoutOf, FS_PROJECT, info, isApprover, localOf, projectOf, projectPerm, sheet, TOP_FILE } from './store';
import { RoleId } from './scenarios';

export const EDIT_FILE = 'FS_OUTER_TUBE_L.CATPart';

export type GuideStep = {
  title: string;
  hint: string;
  page: string;
  /** 光らせる場所（data-guide 属性の値） */
  target: string | ((d: DemoData) => string);
  /** ui：画面で起きた出来事（開いた・見たなど）。データに残らない操作の判定に使う */
  done: (d: DemoData, ui: Set<string>) => boolean;
};

const userSteps: GuideStep[] = [
  {
    title: 'プロジェクトに構成ごと登録', page: 'work', target: 'register',
    hint: `作業フォルダを開き、左のローカルPCにある ${TOP_FILE} を右の枠へドラッグします（「PDMへ登録」ボタンでも同じです）。登録先は「フロントサスペンション開発」プロジェクト。下位のファイルも構成ごと登録され、ボルトなどの共通部品は登録し直さず参照します。`,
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

export const DEMO_REQUEST = 'R-0001';
const approved = (d: DemoData) => sheet(d, '承認記録').some((r) => r['依頼ID'] === DEMO_REQUEST && r['承認者'] === 'hanako');

const approverSteps: GuideStep[] = [
  {
    title: '承認待ちの依頼を開く', page: 'inbox', target: `req-${DEMO_REQUEST}`,
    hint: `承認待ちの一覧から ${DEMO_REQUEST}（搬送ユニット 総組・設計審査ルート）を選びます。依頼者のコメントと、承認ルートのどこまで進んでいるかが表示されます。`,
    done: (d, ui) => ui.has(`open:${DEMO_REQUEST}`) || approved(d),
  },
  {
    title: 'ビューワで3D形状を確認', page: 'inbox', target: 'viewer',
    hint: 'XVL・PDF・Web3Dを切り替えて形状を確認します。XVLでは断面と分解、PDFでは三面図、Web3Dはブラウザだけで回して見られます。ドラッグで回転できます。',
    done: (d, ui) => ui.has(`view:${DEMO_REQUEST}`) || approved(d),
  },
  {
    title: 'コメントを付けて承認し、次の段へ回付', page: 'inbox', target: 'approve',
    hint: '設計審査ルートは2段です。コメントを書いて「承認」を押すと第1段が完了し、第2段の承認者（品証 次郎）へ自動で回付されます。',
    done: (d) => approved(d),
  },
  {
    title: '履歴で承認の記録を確認', page: 'inbox', target: 'hist-tab',
    hint: '「承認記録・履歴」タブを開くと、誰がいつ、どの段で承認したかとコメントが残っています。承認済の版は証跡として削除されません。',
    done: (d, ui) => approved(d) && ui.has(`hist:${DEMO_REQUEST}`),
  },
];

const adminSteps: GuideStep[] = [
  {
    title: 'ユーザに承認者フラグを付ける', page: 'users', target: 'flag-shiro',
    hint: '量産移行ルートに製造部の確認を加えるため、製造 四郎（shiro）の「承認者フラグ」をオンにします。フラグのない人は、承認ルートにも追加承認者にも選べません。',
    done: (d) => isApprover(d, 'shiro'),
  },
  {
    title: 'WFマネージャーでルートに承認者を設定', page: 'wf', target: 'wf-add',
    hint: '「量産移行」ルートを選び「＋ 段を追加」で第3段を作り、承認者に製造 四郎を選びます。依頼者がこのルートを選ぶと、3段目まで自動で入ります。',
    done: (d) => allRouteRows(d, '量産移行').some((r) => Number(r['段']) >= 3 && r['承認者'] === 'shiro'),
  },
  {
    title: '旧版を世代数で整理（承認済の版は保護）', page: 'retention', target: 'prune',
    hint: '残す世代数を「2世代」にすると、削除される版が赤、承認済で残る版が🔒で表示されます。確認したら「いま整理する」を押します。',
    done: (d) => !!info(d, '最終整理日時'),
  },
  {
    title: 'プロジェクトのメンバーと権限を更新', page: 'members', target: 'member-add',
    hint: '「フロントサスペンション開発」を選び、量産準備に加わる製造 四郎を「参照」で追加します。アクセス権はフォルダではなくプロジェクトに付けます（ふだんはプロジェクトを作った人が管理者として設定します）。',
    done: (d) => !!projectPerm(projectOf(d, FS_PROJECT), 'shiro'),
  },
];

// 設計者：新しい機種のプロジェクトを作り、ローカルPCのTOPアセンブリをアップロードする
const myProject = (d: DemoData) => sheet(d, 'プロジェクト').filter((p) => p['管理者'] === 'saburo').slice(-1)[0];
const uploaded = (d: DemoData) => { const p = myProject(d); return !!p && !!p['TOPアセンブリ'] && cadOf(d, String(p['TOPアセンブリ']))?.['プロジェクト'] === p['プロジェクトID']; };
const designerSteps: GuideStep[] = [
  {
    title: '新規プロジェクトを作成', page: 'projects', target: 'pj-new',
    hint: '「＋ 新規プロジェクト」を押し、機種・コード・プロジェクト名・期間・メンバーを入れて「作成」します（見本の値が入っています）。プロジェクトは基本、機種ごとに1つ。誰でも作れて、作った人が管理者になります。',
    done: (d) => !!myProject(d),
  },
  {
    title: 'TOPアセンブリを選んでアップロード', page: 'projects', target: 'pj-upload',
    hint: 'プロジェクトの画面で「ローカルPCからアップロード」を押し、TOPの印が付いた FS750_FRONT_SUSPENSION.CATProduct を選んで「アップロード」します。子ファイルも一緒にアップロードされます。',
    done: (d, ui) => ui.has('pj-uploaded') || uploaded(d),
  },
  {
    title: '対象ファイルを確認してOK', page: 'projects', target: 'pj-ok',
    hint: '新しく登録するファイルと、登録し直さず参照する共通部品（ボルトなど）を確認して「OK」を押します。CADデータがプロジェクトに登録され、同時にEBOMの構成も作られます。',
    done: (d) => uploaded(d),
  },
  {
    title: 'プロジェクト画面でEBOMを確認', page: 'projects', target: 'pj-ebom',
    hint: '「EBOM」タブを開くと、アップロードした構成から作られたEBOMが見られます。▸ で下の階層を開けます。品目を選ぶと、右側にCADから取り込んだマテリアル情報（材質・質量など）と3D形状が出ます。',
    done: (d, ui) => uploaded(d) && ui.has('pj-ebom'),
  },
];

export const GUIDES: Record<RoleId, GuideStep[]> = { designer: designerSteps, user: userSteps, approver: approverSteps, admin: adminSteps };

export function currentStep(role: RoleId, d: DemoData, ui: Set<string> = new Set()) {
  const steps = GUIDES[role];
  const i = steps.findIndex((s) => !s.done(d, ui));
  const step = i === -1 ? null : steps[i];
  const target = step ? (typeof step.target === 'function' ? step.target(d) : step.target) : '';
  return { steps, index: i === -1 ? steps.length : i, step, target };
}
