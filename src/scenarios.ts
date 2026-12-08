export type RoleId = 'designer' | 'user' | 'approver' | 'admin';

export type MenuItem = { id: string; label: string; icon: string; stage: number };

export type Scenario = {
  id: RoleId;
  title: string;
  person: string;
  userId: string;
  dept: string;
  minutes: number;
  steps: string[];
  menu: MenuItem[];
};

const common = {
  portal: { id: 'portal', label: 'ポータル', icon: 'home', stage: 1 },
  search: { id: 'search', label: 'データ検索', icon: 'search', stage: 2 },
  note: { id: 'note', label: 'note', icon: 'note', stage: 5 },
  scrap: { id: 'scrap', label: 'スクラップ', icon: 'clip', stage: 7 },
  projects: { id: 'projects', label: 'プロジェクト', icon: 'folder', stage: 6 },
  common: { id: 'common', label: '共通部品', icon: 'layers', stage: 6 },
  project: { id: 'project', label: 'スケジュール', icon: 'gantt', stage: 5 },
  bom: { id: 'bom', label: 'BOMエディター', icon: 'tree', stage: 5 },
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'designer', title: '設計者', person: '設計 三郎', userId: 'saburo', dept: '設計一部', minutes: 3,
    steps: ['新規プロジェクトを作成（機種・コード・期間・メンバー）', 'ローカルPCのTOPアセンブリを選んでアップロード', 'アップロード対象を確認してOK（プロジェクトに登録＋EBOM作成）', 'プロジェクト画面でEBOMを確認'],
    menu: [common.portal, common.projects, common.common, common.project, common.bom, common.note, common.scrap],
  },
  {
    id: 'user', title: '一般ユーザー', person: '設計 太郎', userId: 'taro', dept: '設計一部', minutes: 5,
    steps: ['ローカルPCの総組をドラッグして、プロジェクトに構成ごと登録（共通部品は参照）', '全文検索で部品を探してチェックアウト', 'CADで編集したあと「同期」で差分を確認', 'チェックインして登録', '承認ルートを選んで承認依頼'],
    menu: [common.portal, common.projects, { id: 'work', label: '作業フォルダ', icon: 'cube', stage: 2 }, common.search, { id: 'request', label: '承認依頼', icon: 'send', stage: 2 }, common.common, common.bom, common.project, common.note, common.scrap],
  },
  {
    id: 'approver', title: '承認者', person: '承認 花子', userId: 'hanako', dept: '設計一部 課長', minutes: 3,
    steps: ['承認待ちの依頼を開く', 'ビューワで3D形状を確認（XVL／PDF／Web3D）', 'コメントを付けて承認し、次の段へ回付', '履歴で承認の記録を確認'],
    menu: [common.portal, { id: 'inbox', label: '承認待ち', icon: 'check', stage: 3 }, common.projects, common.search, common.common, common.project, common.note, common.scrap],
  },
  {
    id: 'admin', title: '管理者', person: '管理 一郎', userId: 'ichiro', dept: '情報システム部', minutes: 4,
    steps: ['ユーザに承認者フラグを付ける', 'WFマネージャーでルートに承認者を設定', '旧版を世代数で整理（承認済の版は保護）', 'プロジェクトのメンバーと権限を更新'],
    menu: [common.portal, { id: 'users', label: 'ユーザ管理', icon: 'users', stage: 4 }, { id: 'wf', label: 'WFマネージャー', icon: 'route', stage: 4 }, { id: 'retention', label: '旧版保存ルール', icon: 'layers', stage: 4 }, { id: 'members', label: 'メンバーと権限', icon: 'lock', stage: 6 }, { id: 'cadMaster', label: 'CADマスタ', icon: 'cube', stage: 4 }, common.projects, common.common, common.note, common.scrap],
  },
];
