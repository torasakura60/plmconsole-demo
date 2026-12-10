// シナリオ（設計書 v1.1 §11.8）：「開発フロー」と「フリー操作」の2つ。
// 開発フローは1つの流れの中で、操作するユーザー（役割）を切り替えながら進める。
export type ScenarioId = 'flow' | 'free';
export type PersonaId = 'lead' | 'designer' | 'buyer' | 'chief' | 'tester' | 'approver' | 'admin';

export type MenuItem = { id: string; label: string; icon: string; stage: number };

/** 操作するユーザー。画面（PageProps.me）にはこれが渡る */
export type Persona = {
  id: PersonaId;
  title: string;
  person: string;
  userId: string;
  dept: string;
  menu: MenuItem[];
  /** メニューには出さないが、ポータルなどから開ける画面（例：承認） */
  pages?: MenuItem[];
};
/** 以前の名前（画面側は me.person・me.userId・me.menu だけを使う） */
export type Scenario = Persona;

export type ScenarioDef = {
  id: ScenarioId;
  title: string;
  minutes: number;
  lead: string;
  steps: { who: PersonaId; text: string }[];
  personas: PersonaId[];
  start: PersonaId;
};

const m = {
  portal: { id: 'portal', label: 'ポータル', icon: 'home', stage: 1 },
  search: { id: 'search', label: 'データ検索', icon: 'search', stage: 2 },
  note: { id: 'note', label: 'note', icon: 'note', stage: 5 },
  scrap: { id: 'scrap', label: 'スクラップ', icon: 'clip', stage: 7 },
  projects: { id: 'projects', label: 'プロジェクト', icon: 'folder', stage: 6 },
  common: { id: 'common', label: '共通部品', icon: 'layers', stage: 6 },
  project: { id: 'project', label: 'スケジュール', icon: 'gantt', stage: 5 },
  bom: { id: 'bom', label: 'BOMエディター', icon: 'tree', stage: 5 },
  work: { id: 'work', label: '作業フォルダ', icon: 'cube', stage: 2 },
  inbox: { id: 'inbox', label: '承認', icon: 'check', stage: 3 },
  // カンバン版（v1.1）。part は作るパート（①〜⑤）
  protoList: { id: 'protoList', label: '試作手配の一覧', icon: 'send', stage: 4 },
  purchase: { id: 'purchase', label: '購入品View', icon: 'layers', stage: 0 },
  testList: { id: 'testList', label: '試験の一覧', icon: 'route', stage: 4 },
  booking: { id: 'booking', label: '試験機の予約状況', icon: 'gantt', stage: 4 },
};
/** 試作管理係・試作管理 上長のメニュー（設計書 v1.1 §11.6-9.5：担当部分だけ） */
const protoMenu = [m.portal, m.projects, m.protoList, m.purchase];

export const PERSONAS: Persona[] = [
  { id: 'lead', title: '設計責任者', person: '設計 太郎', userId: 'taro', dept: '設計一部', menu: [m.portal, m.projects, m.inbox, m.project, m.common, m.search, m.bom, m.note, m.scrap] },
  { id: 'designer', title: '設計担当者', person: '設計 三郎', userId: 'saburo', dept: '設計一部', menu: [m.portal, m.projects, m.inbox, m.project, m.work, m.search, m.common, m.bom, m.note, m.scrap] },
  { id: 'buyer', title: '試作管理係', person: '試作 六子', userId: 'rokuko', dept: '試作管理課', menu: protoMenu, pages: [m.inbox] },
  { id: 'chief', title: '試作管理 上長', person: '試作 八郎', userId: 'hachiro', dept: '試作管理課 課長', menu: protoMenu, pages: [m.inbox] },
  { id: 'tester', title: '試験部', person: '試験 七郎', userId: 'shichiro', dept: '試験部', menu: [m.portal, m.projects, m.testList, m.booking], pages: [m.inbox] },
  { id: 'approver', title: '承認者', person: '承認 花子', userId: 'hanako', dept: '設計一部 課長', menu: [m.portal, m.inbox, m.projects, m.search, m.common, m.project, m.note, m.scrap] },
  {
    id: 'admin', title: '管理者', person: '管理 一郎', userId: 'ichiro', dept: '情報システム部',
    menu: [m.portal, { id: 'users', label: 'ユーザ管理', icon: 'users', stage: 4 }, { id: 'wf', label: 'WFマネージャー', icon: 'route', stage: 4 }, { id: 'retention', label: '旧版保存ルール', icon: 'layers', stage: 4 }, { id: 'members', label: 'メンバーと権限', icon: 'lock', stage: 6 }, { id: 'cadMaster', label: 'CADマスタ', icon: 'cube', stage: 4 }, m.projects, m.common, m.note, m.scrap],
  },
];
export const personaOf = (id: PersonaId) => PERSONAS.find((p) => p.id === id)!;
/** その人が開ける画面（メニュー＋メニューに出さない画面） */
export const pagesOf = (p: Persona) => [...p.menu, ...(p.pages ?? [])];
export const canOpen = (p: Persona, id: string) => pagesOf(p).some((x) => x.id === id);

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'flow', title: '開発フロー', minutes: 20, start: 'lead', personas: ['lead', 'designer', 'buyer', 'chief', 'tester'],
    lead: '似たプロジェクトをコピーして新しい機種 FS-750 を作り、設計・試作手配・試験の3つのカンバンを進めて出図まで1サイクル通して操作します。手順ごとに操作するユーザーを切り替えます。',
    steps: [
      { who: 'lead', text: '似たプロジェクトを探してコピーし、新しく作る' },
      { who: 'designer', text: '設計カードを作って「設計中」へ。CADを取り出して直し、再登録して変化点Viewで比べる' },
      { who: 'designer', text: '試作依頼書を書いて依頼書WFを申請 → 設計責任者が承認（STEPに変換）' },
      { who: 'buyer', text: '試作管理係が試作発注WFを申請 → 上長が承認 → 納品済' },
      { who: 'designer', text: '納品を確認して試験依頼書 → 設計責任者が承認' },
      { who: 'tester', text: '試験部が試験機を予約して試験し、データと画像を入れる' },
      { who: 'designer', text: '結果を確認し、テンプレートでPDFを出力' },
      { who: 'lead', text: '出図申請を承認して「出図」' },
      { who: 'designer', text: 'あとはフリー操作' },
    ],
  },
  {
    id: 'free', title: 'フリー操作', minutes: 0, start: 'designer', personas: ['lead', 'designer', 'buyer', 'chief', 'tester', 'approver', 'admin'],
    lead: '手順ガイドなしで、好きな画面を自由に操作します。上のバーで操作するユーザーを切り替えられます。',
    steps: [],
  },
];
