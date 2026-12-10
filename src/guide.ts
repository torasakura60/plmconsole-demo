// 手順ガイド：データの状態から、いまどの手順か・次にどこを押すかを決める（設計書 v1.0 §11.5 開発フロー）
import { DemoData } from './data';
import { cadOf, FLOW_ROUTE, info, isRevised, scheduleRows, sheet } from './store';
import { PersonaId, ScenarioId } from './scenarios';

export type GuideStep = {
  title: string;
  /** この手順を操作するユーザー（役割） */
  who: PersonaId;
  hint: string;
  page: string | ((d: DemoData) => string);
  /** 光らせる場所（data-guide 属性の値） */
  target: string | ((d: DemoData, ui: Set<string>) => string);
  /** ui：画面で起きた出来事（開いた・見たなど）。データに残らない操作の判定に使う */
  done: (d: DemoData, ui: Set<string>) => boolean;
  /** まだ作っていない手順（次のパートで作る） */
  later?: boolean;
};

/** 見本として最初から入っているプロジェクト。開発フローで作るのはこれ以外 */
const SAMPLE_PROJECTS = new Set(['P-0001', 'P-0002']);
/** 開発フローで設計責任者が作ったプロジェクト（いちばん新しいもの） */
export const flowProject = (d: DemoData) => sheet(d, 'プロジェクト').filter((p) => !SAMPLE_PROJECTS.has(String(p['プロジェクトID'])) && p['管理者'] === 'taro' && p['状態'] !== '完了').slice(-1)[0];
export const flowProjectId = (d: DemoData) => String(flowProject(d)?.['プロジェクトID'] ?? '');
const flowTop = (d: DemoData) => String(flowProject(d)?.['TOPアセンブリ'] ?? '');
const uploaded = (d: DemoData) => { const p = flowProject(d); const top = flowTop(d); return !!p && !!top && cadOf(d, top)?.['プロジェクト'] === p['プロジェクトID']; };
const ebomVer = (d: DemoData) => Number(info(d, `EBOM版:${flowTop(d)}`) || 0);
const scheduleLinked = (d: DemoData) => {
  const ids = new Set(scheduleRows(d, flowProjectId(d)).map((r) => String(r['項目ID'] ?? '')).filter(Boolean));
  return sheet(d, 'PJ_紐づけ').some((l) => l['種類'] === 'CAD' && ids.has(String(l['項目ID'])));
};
const flowNote = (d: DemoData) => sheet(d, 'ノート').some((n) => n['プロジェクト'] === flowProjectId(d) && flowProjectId(d) !== '');
const noteLinked = (d: DemoData) => sheet(d, 'ノート').some((n) => n['プロジェクト'] === flowProjectId(d) && String(n['紐づけCAD'] ?? '') !== '');

const flowReq = (d: DemoData) => sheet(d, '承認依頼').find((r) => r['ルート'] === FLOW_ROUTE && r['ファイル名'] === flowTop(d) && r['状態'] !== '差戻し' && flowTop(d) !== '');
const flowReqId = (d: DemoData) => String(flowReq(d)?.['依頼ID'] ?? '');
const designApproved = (d: DemoData) => sheet(d, '承認記録').some((r) => r['依頼ID'] === flowReqId(d) && Number(r['段']) === 1 && r['結果'] === '承認') && !!flowReq(d)?.['STEP'];
const flowProto = (d: DemoData) => sheet(d, 'PJ_試作').find((r) => r['依頼ID'] && r['依頼ID'] === flowReqId(d));
const flowTest = (d: DemoData) => { const p = flowProto(d); return p ? sheet(d, 'PJ_試験').find((t) => t['試作ID'] === p['試作ID']) : undefined; };
const pdfSaved = (d: DemoData) => sheet(d, 'PJ_文書').some((r) => r['プロジェクトID'] === flowProjectId(d) && r['種類'] === 'PDF');
const inboxTarget = (user: string) => (d: DemoData, ui: Set<string>) => (ui.has(`open:${flowReqId(d)}:${user}`) ? 'approve' : 'req-flow');

const later = (who: PersonaId, title: string): GuideStep => ({ title, who, hint: '', page: 'portal', target: '', done: () => false, later: true });

const flowSteps: GuideStep[] = [
  {
    title: 'プロジェクトを作成（雛形・権限）', who: 'lead', page: 'projects', target: 'pj-new',
    hint: '設計責任者として「＋ 新規プロジェクト」を押します。機種 FS-750 の見本が入っています。スケジュール雛形（小型・中型・大型・EU向け・アジア向け）を選ぶと、マイルストーンの日程が自動で入ります。メンバーの権限とTeamsのチャネルも選んで「作成」します。ドキュメントのフォルダ、note・スクラップの置き場もできます。',
    done: (d) => !!flowProject(d),
  },
  {
    title: 'TOPアセンブリをアップロード', who: 'designer', page: 'projects', target: 'pj-upload',
    hint: '設計担当者に切り替えて、作ったプロジェクトを開き「ローカルPCからアップロード」を押します（ボタンは「CADデータ」タブを開くと出ます）。TOPの印が付いた FS750_FRONT_SUSPENSION.CATProduct を選んで「アップロード」。子ファイルも一緒にアップロードされます。',
    done: (d, ui) => ui.has('pj-uploaded') || uploaded(d),
  },
  {
    title: '対象を確認してOK（EBOM 版1）', who: 'designer', page: 'projects', target: 'pj-ok',
    hint: '新しく登録するファイルと、登録し直さず参照する共通部品（ボルトなど）を確認して「OK」を押します。CADデータがプロジェクトに登録され、EBOMの版1が作られます。プロジェクトのステータスは「DR1前」になります。',
    done: (d) => uploaded(d),
  },
  {
    title: '設計を変えて再登録（EBOM 版2）', who: 'designer', page: 'projects', target: (d) => (isRevised(d) ? 'pj-upload' : 'pj-revise'),
    hint: '「CADデータ」タブでもう一度「ローカルPCからアップロード」を開き、「CADで設計変更（デモ）」を押します（フェンダまわりの部品を足す・消す・員数と材質を変える、という変更をしたことにします）。変更ありになったTOPアセンブリを選んでアップロードし、OKで再登録するとEBOMが版2になります。',
    done: (d) => ebomVer(d) >= 2,
  },
  {
    title: '変化点Viewで版1と版2を比べる', who: 'designer', page: 'projects', target: 'pj-diff',
    hint: 'EBOMタブの「変化点View」を押します。追加は緑、削除は赤、変更は黄色で表示されます。「変化点だけ」にすると、変わった行だけに絞れます。',
    done: (d, ui) => ebomVer(d) >= 2 && ui.has('pj-diff'),
  },
  {
    title: 'スケジュールのバーにCADを紐づけ', who: 'designer', page: 'project', target: 'link-cad',
    hint: 'スケジュールでは雛形から作った日程が見られます。「試作出図」のバーをクリックし、右の紐づけで「＋ CADデータを紐づける」から FS750_FRONT_SUSPENSION.CATProduct を選びます。noteも同じ場所で紐づけられます。',
    done: (d) => scheduleLinked(d),
  },
  {
    title: 'noteを作ってCADを紐づけ', who: 'designer', page: (d) => (flowNote(d) ? 'note' : 'projects'), target: (d) => (flowNote(d) ? 'note-cad' : 'pj-note'),
    hint: 'プロジェクトの「note」タブで「このプロジェクトのnoteを作る」を押すと、プロジェクトに紐づいたnoteができます。タイトル（例：試作出図までの課題）を入れ、上の「紐づけたCADデータ」の「＋ 紐づける」から部品を選びます。「プロジェクトに戻る」で元の画面に戻れます。',
    done: (d) => noteLinked(d),
  },
  {
    title: '承認申請（試作出図）', who: 'designer', page: 'inbox', target: 'pj-request',
    hint: '左のメニューの「承認」を開き、「承認申請」タブでプロジェクトの「承認申請（試作出図）」を押します。ルートは「試作出図」で、第1段が設計承認（設計 太郎）、第2段が購買承認（購買 六子）です。コメントを確認して「申請する」を押します。',
    done: (d) => !!flowReq(d),
  },
  {
    title: '設計承認（STEPに変換）', who: 'lead', page: 'inbox', target: inboxTarget('taro'),
    hint: '設計責任者に切り替えて、「承認」画面の承認待ちから試作出図の依頼を開きます。3Dで形状を確かめて「承認して第2段へ回付」を押すと、STEPへの変換が始まります（見本）。STEPはドキュメントの「試作・試験」に入り、プロジェクトのステータスは「試作出図済」になります。',
    done: (d) => designApproved(d),
  },
  {
    title: '購買承認', who: 'buyer', page: 'inbox', target: inboxTarget('rokuko'),
    hint: '購買担当に切り替えて、「承認」画面の承認待ちから同じ依頼を開き「承認（最終）」を押します。プロジェクトの購買手配欄に「手配待ち」の行ができます。',
    done: (d) => flowReq(d)?.['状態'] === '承認済',
  },
  {
    title: '購買手配（手配待ち→購買手配中→発注済→納品済）', who: 'buyer', page: 'projects',
    target: (d) => ({ 手配待ち: 'buy-send', 購買手配中: 'buy-order', 発注済: 'buy-deliver' } as Record<string, string>)[String(flowProto(d)?.['状況'] ?? '')] ?? 'buy-send',
    hint: 'プロジェクトを開き「試作・試験情報」タブの購買手配欄で進めます。発注先を選んで「メーカーへ送付（FTP）」（デモでは送りません）→「見積を受けて発注」→「納品を受けた」の順です。',
    done: (d) => flowProto(d)?.['状況'] === '納品済',
  },
  {
    title: '納品を確認して試験申請', who: 'designer', page: 'projects', target: 'test-request',
    hint: '設計担当者に戻ります。「試作・試験情報」タブで「納品を確認して試験申請」を押し、試験名と希望日を確かめて「試験を申請」します。プロジェクトのステータスは「試験」になります。',
    done: (d) => !!flowTest(d),
  },
  {
    title: '試験（試験待ち→試験中→試験終了）', who: 'tester', page: 'projects', target: (d) => (flowTest(d)?.['状況'] === '試験中' ? 'test-finish' : 'test-start'),
    hint: '試験担当に切り替えて、プロジェクトの「試作・試験情報」タブを開きます。「試験を始める」で試験中に、「試験を終える」で見本の測定値と判定を確かめて登録すると試験終了です。',
    done: (d) => flowTest(d)?.['状況'] === '試験終了',
  },
  {
    title: '試験結果を確認してPDF出力', who: 'designer', page: 'projects', target: (_d, ui) => (ui.has('pdf-open') ? 'pdf-save' : ui.has('res-open') ? 'pdf-out' : 'test-result'),
    hint: '設計担当者に戻り、試験の「結果を見る」を押します。PDFのテンプレート（社内レビュー用・メーカー提出用・国土交通省提出用）を選ぶとA4のプレビューが出ます。上で切り替えて見比べ、「ドキュメントに保存」を押します。',
    done: (d) => pdfSaved(d),
  },
  later('lead', '社内最終レビュー'),
  later('lead', '出図（版のステータスが「出図」に）'),
];

export const GUIDES: Record<ScenarioId, GuideStep[]> = { flow: flowSteps, free: [] };

export function currentStep(scenario: ScenarioId, d: DemoData, ui: Set<string> = new Set()) {
  const steps = GUIDES[scenario];
  const i = steps.findIndex((s) => !s.done(d, ui));
  const step = i === -1 || steps[i].later ? null : steps[i];
  const target = step ? (typeof step.target === 'function' ? step.target(d, ui) : step.target) : '';
  const page = step ? (typeof step.page === 'function' ? step.page(d) : step.page) : '';
  return { steps, index: i === -1 ? steps.length : i, step, target, page, built: steps.filter((s) => !s.later).length };
}

/** 以前のシナリオで使っていた見本（フリー操作の画面が既定で選ぶもの） */
export const EDIT_FILE = 'FS_OUTER_TUBE_L.CATPart';
export const DEMO_REQUEST = 'R-0001';
