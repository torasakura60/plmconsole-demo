// 手順ガイド：データの状態から、いまどの手順か・次にどこを押すかを決める（設計書 v1.1 §11.8 カンバン版のデモシナリオ 14手順）
import { DemoData, Row } from './data';
import { cardsOf, Lane, LANE_COLUMNS } from './kanban';
import { checkedOutBy, info, isRevised, sheet } from './store';
import { PersonaId, ScenarioId } from './scenarios';

type ByData<T> = T | ((d: DemoData) => T);
export type GuideStep = {
  title: string;
  /** この手順を操作するユーザー（役割）。途中で替わる手順は、データから決める */
  who: ByData<PersonaId>;
  hint: string;
  page: ByData<string>;
  /** プロジェクトの画面なら、開くタブ */
  tab?: ByData<string>;
  /** 光らせる場所（hl に渡す値） */
  target: string | ((d: DemoData, ui: Set<string>) => string);
  /** ui：画面で起きた出来事（開いた・見たなど）。データに残らない操作の判定に使う */
  done: (d: DemoData, ui: Set<string>) => boolean;
  /** 最後の「フリー操作」。ここまで来たら完了 */
  end?: boolean;
};
export type ResolvedStep = Omit<GuideStep, 'who' | 'page' | 'tab'> & { who: PersonaId; page: string; tab: string };

/** 見本として最初から入っているプロジェクト。開発フローで作るのはこれ以外 */
const SAMPLE_PROJECTS = new Set(['P-0001', 'P-0002']);
/** 開発フローで設計責任者が作ったプロジェクト（いちばん新しいもの） */
export const flowProject = (d: DemoData) => sheet(d, 'プロジェクト').filter((p) => !SAMPLE_PROJECTS.has(String(p['プロジェクトID'])) && p['管理者'] === 'taro' && p['状態'] !== '完了').slice(-1)[0];
export const flowProjectId = (d: DemoData) => String(flowProject(d)?.['プロジェクトID'] ?? '');
const flowTop = (d: DemoData) => String(flowProject(d)?.['TOPアセンブリ'] ?? '');
const ebomVer = (d: DemoData) => Number(info(d, `EBOM版:${flowTop(d)}`) || 0);

/** 流れのカード：そのレーンで最初に作られたカード */
const card = (d: DemoData, lane: Lane): Row | undefined => (flowProjectId(d) ? cardsOf(d, flowProjectId(d)).find((c) => c['レーン'] === lane) : undefined);
const idOf = (c: Row | undefined) => String(c?.['カードID'] ?? '');
/** カードがその列まで進んだか */
const reached = (c: Row | undefined, col: string) => !!c && LANE_COLUMNS[c['レーン'] as Lane].indexOf(String(c['列'])) >= LANE_COLUMNS[c['レーン'] as Lane].indexOf(col);
const design = (d: DemoData) => card(d, '設計');
const proto = (d: DemoData) => card(d, '試作手配');
const test = (d: DemoData) => card(d, '試験');
const pdfSaved = (d: DemoData) => sheet(d, 'PJ_文書').some((r) => r['プロジェクトID'] === flowProjectId(d) && r['種類'] === 'PDF');

const flowSteps: GuideStep[] = [
  {
    title: '似たプロジェクトをコピーして作成', who: 'lead', page: 'projects', target: 'pj-new',
    hint: '設計責任者として「＋ 新規プロジェクト」→「既存プロジェクトから作る」を選びます。向け先やスペック（調整幅まで）で似たプロジェクトを探せます。2〜3件にチェックを入れて比べ、出図版のある「FS-800R」を「コピー元にする」。コピーするnoteを選んで「次へ」、機種 FS-750 の見本を確かめて「コピーして作成」します。CADは新しい品番（FS750-…）でコピーされます。',
    done: (d) => !!flowProject(d),
  },
  {
    title: '設計カードを作って「設計中」へ', who: 'designer', page: 'projects', tab: 'kanban',
    target: (d) => (design(d) ? `card:${idOf(design(d))}` : 'kb-add'),
    hint: '設計担当者に切り替えて、プロジェクトの「カンバン」タブで「＋ 設計カード」を押します。紐づけるCADに TOPアセンブリ（FS750_FRONT_SUSPENSION）を選んで作ります。できたカードを「設計中」の列へドラッグするか、カードを開いて「「設計中」へ進める」を押します。プロジェクトのステータスは自動で「DR1前」になります。',
    done: (d) => reached(design(d), '設計中'),
  },
  {
    title: 'CADを取り出して直し、再登録して変化点Viewで比べる', who: 'designer', page: 'projects', tab: (d) => (ebomVer(d) >= 2 ? 'ebom' : 'cad'),
    target: (d) => (ebomVer(d) >= 2 ? 'pj-diff' : isRevised(d) ? 'pj-upload' : checkedOutBy(d, flowTop(d), 'saburo') ? 'pj-revise' : 'pj-download'),
    hint: '「CADデータ」タブで「CADデータをダウンロード」を押し、TOPアセンブリを「チェックアウト（編集する）」でローカルPCへ取り出します（子ファイルも一緒。PCに同じファイルがあるときは、上書きする・しないを選べます）。次に「ローカルPCからアップロード」を開き、「CADで設計変更（デモ）」を押します（フェンダまわりの部品を足す・消す、員数と材質を変える、という変更をしたことにします）。「変更あり」になったTOPアセンブリを選んでアップロードし、OKで再登録するとEBOMが版2になります。最後に「EBOM」タブの「変化点View」で、追加（緑）・削除（赤）・変更（黄）を見ます。',
    done: (d, ui) => ebomVer(d) >= 2 && ui.has('pj-diff'),
  },
  {
    title: '試作依頼書を書いて依頼書WFを申請', who: 'designer', page: 'projects', tab: 'kanban',
    target: (d) => (proto(d) ? `card:${idOf(proto(d))}` : `proto:${idOf(design(d))}`),
    hint: '「カンバン」タブで設計カードを開き、「＋ 試作依頼書を書く」を押します。試作手配のレーンにカードができ、試作依頼書（品目・数量・希望納期・依頼先候補・材質・対象CAD）が開きます。中身を確かめて「依頼書WFを申請」を押すと、設計責任者の承認待ちになります。',
    done: (d) => reached(proto(d), '設計責任者承認'),
  },
  {
    title: '依頼書を承認（STEPに変換）', who: 'lead', page: 'inbox', target: (d) => `card:${idOf(proto(d))}`,
    hint: '設計責任者に切り替えて、左のメニューの「承認」を開きます。「カンバンの承認」に届いた試作依頼を開き「承認する」を押すと、対象CADがSTEPに変換されて（見本）、カードは「見積」へ進みます。プロジェクトのステータスは自動で「試作出図済」になります。',
    done: (d) => reached(proto(d), '見積'),
  },
  {
    title: '見積の結果を入れて試作発注WFを申請', who: 'buyer', page: 'portal', target: (d) => `card:${idOf(proto(d))}`,
    hint: '試作管理係に切り替えます。メニューは担当分（ポータル・プロジェクト・試作手配の一覧・購入品View）だけです。ポータルの「自分の仕事」にある試作のカードを開き、「見積の結果を入れて発注WFを申請」を押します。見積のやり取りはメールなど外で行い、決まった発注先・金額・納期だけを入れます。',
    done: (d) => reached(proto(d), '発注承認'),
  },
  {
    title: '発注を承認（発注済・納品日が決まる）', who: 'chief', page: 'inbox', target: (d) => `card:${idOf(proto(d))}`,
    hint: '試作管理 上長に切り替えて、「承認」の「カンバンの承認」から発注の依頼を開き「承認する」を押します。カードは「発注済」になり、納品日が決まります。',
    done: (d) => reached(proto(d), '発注済'),
  },
  {
    title: '「納品済」へ進める', who: 'buyer', page: 'portal', target: (d) => `card:${idOf(proto(d))}`,
    hint: '試作管理係に戻り、試作品が届いたことにして、カードを「納品済」へドラッグするか、開いて「「納品済」へ進める」を押します。',
    done: (d) => reached(proto(d), '納品済'),
  },
  {
    title: '納品を確認して試験依頼書を書く', who: 'designer', page: 'projects', tab: 'kanban', target: (d) => `card:${idOf(proto(d))}`,
    hint: '設計担当者に戻り、試作のカードを「納品確認済」へ進めます。続けて試験依頼書が開くので、試験名・種類・条件・判定基準・希望時期を確かめて「試験依頼書を出す」を押します。試験のレーンにカードができ、設計責任者の承認待ちになります。',
    done: (d) => !!test(d),
  },
  {
    title: '試験依頼書を承認', who: 'lead', page: 'inbox', target: (d) => `card:${idOf(test(d))}`,
    hint: '設計責任者に切り替えて、「承認」の「カンバンの承認」から試験依頼書を開き「承認する」を押します。カードは試験部の「試験部確認」に届きます。',
    done: (d) => reached(test(d), '試験部確認'),
  },
  {
    title: '試験機を予約して試験し、結果を入れる', who: 'tester', page: 'testList', target: (d) => `card:${idOf(test(d))}`,
    hint: '試験部に切り替えます。「試験の一覧」で試験を開き「試験機を予約する」を押すと、号機×日付のカレンダーとスペックが出ます。空いているマスをクリックして期間を選び、予約すると「試験予定」になります（ステータスは自動で「試験」）。続けて「「試験中」へ進める」、「結果を入れて「試験終了」にする」で、見本の測定データと画像を試験タブに入れます。',
    done: (d) => reached(test(d), '試験終了'),
  },
  {
    title: '結果を確認してPDFを出力', who: 'designer', page: 'projects', tab: 'kanban',
    target: (d, ui) => (!reached(test(d), '結果確認済') ? `card:${idOf(test(d))}` : ui.has('pdf-open') ? 'pdf-save' : `pdf:${idOf(test(d))}`),
    hint: '設計担当者に戻り、試験のカードを開いて「「結果確認済」へ進める」を押します（ステータスは自動で「最終レビュー」）。「試験」タブでデータと画像を見て、テンプレート（社内レビュー用・メーカー提出用・国土交通省提出用・品質保証部向け）を選ぶとA4のプレビューが出ます。上で切り替えて見比べ、「ドキュメントに保存」を押します。',
    done: (d) => reached(test(d), '結果確認済') && pdfSaved(d),
  },
  {
    title: '出図申請して承認（出図済）',
    who: (d) => (reached(design(d), '出図申請中') ? 'lead' : 'designer'),
    page: (d) => (reached(design(d), '出図申請中') ? 'inbox' : 'projects'), tab: 'kanban',
    target: (d) => `card:${idOf(design(d))}`,
    hint: '設計担当者が設計カードを開き、「DR待ち」「指摘対応」（デモでは中身なし）を進めて「出図申請」を出します。次に設計責任者が「承認」の「カンバンの承認」から出図申請を開いて「承認する」と「出図済」になり、プロジェクトのステータスは自動で「出図」になります。',
    done: (d) => reached(design(d), '出図済'),
  },
  { title: 'あとはフリー操作', who: 'designer', page: 'portal', target: '', hint: '', done: () => false, end: true },
];

export const GUIDES: Record<ScenarioId, GuideStep[]> = { flow: flowSteps, free: [] };

const resolve = <T,>(v: ByData<T>, d: DemoData): T => (typeof v === 'function' ? (v as (d: DemoData) => T)(d) : v);

export function currentStep(scenario: ScenarioId, d: DemoData, ui: Set<string> = new Set()) {
  const steps: ResolvedStep[] = GUIDES[scenario].map((s) => ({ ...s, who: resolve(s.who, d), page: resolve(s.page, d), tab: resolve(s.tab ?? '', d) }));
  const i = steps.findIndex((s) => !s.done(d, ui));
  const step = i === -1 || steps[i].end ? null : steps[i];
  const target = step ? (typeof step.target === 'function' ? step.target(d, ui) : step.target) : '';
  const built = steps.filter((s) => !s.end).length;
  return { steps, index: i === -1 ? steps.length : i, step, target, page: step?.page ?? '', tab: step?.tab ?? '', built };
}

/** 以前のシナリオで使っていた見本（フリー操作の画面が既定で選ぶもの） */
export const EDIT_FILE = 'FS_OUTER_TUBE_L.CATPart';
export const DEMO_REQUEST = 'R-0001';
