// 試験結果のPDF出力（v1.0 → v1.1 で4つ）：テンプレートから選び、A4の見た目でプレビューする。デモはプレビューだけ（ファイルは作らない）
import { renderToStaticMarkup } from 'react-dom/server';
import { DemoData, Row } from '../data';
import { parseGrid, projectOf, userName } from '../store';

export const REPORT_TEMPLATES = [
  { id: 'internal', name: '社内レビュー用', file: '試験結果報告書（社内レビュー用）', note: '社内のレビュー会で使う。所見と次の対応、作成・確認・承認の欄つき' },
  { id: 'maker', name: 'メーカー提出用', file: '試験成績書（メーカー提出用）', note: '提出先メーカー向け。社内の所見は載せず、条件と結果と判定だけ' },
  { id: 'mlit', name: '国土交通省提出用', file: '試験成績表（国土交通省提出用・様式見本）', note: '届出用の様式に合わせた成績表。型式・試験機関・試験項目の表' },
  { id: 'qa', name: '品質保証部向け', file: '試験結果報告書（品質保証部向け・量産判定用）', note: '量産に進めてよいかを判定するための報告。判定基準との比較と、量産判定の欄つき' },
] as const;
export type ReportTemplate = typeof REPORT_TEMPLATES[number]['id'];

function Table({ value }: { value: unknown }) {
  const g = parseGrid(value);
  if (!g.length) return null;
  return (
    <table className="rp-table">
      <thead><tr>{g[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
      <tbody>{g.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

/** A4の1ページ。テンプレートごとに見出しと並びを変える。会社名などはすべて架空 */
export function ReportPage({ data, test, tpl }: { data: DemoData; test: Row; tpl: ReportTemplate }) {
  const pj = projectOf(data, String(test['プロジェクトID']));
  const t = REPORT_TEMPLATES.find((x) => x.id === tpl)!;
  const by = userName(data, String(test['依頼者'] ?? ''));
  const tester = userName(data, String(test['担当'] ?? ''));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className={`rp-page rp-${tpl}`}>
      <div className="rp-watermark" aria-hidden="true">見本</div>
      {tpl === 'internal' && (
        <>
          <div className="rp-head"><span>社外秘</span><span>文書番号 TR-{String(test['試験ID'])}</span></div>
          <h1>試験結果報告書</h1>
          <p className="rp-sub">{String(pj?.['プロジェクト名'] ?? '')}（{String(pj?.['機種'] ?? '')}）</p>
          <div className="rp-stamps">{['作成', '確認', '承認'].map((s, i) => <div key={s}><small>{s}</small><span>{i === 0 ? by : ''}</span></div>)}</div>
        </>
      )}
      {tpl === 'maker' && (
        <>
          <div className="rp-head"><span>架空モータース株式会社 御中</span><span>発行日 {today}</span></div>
          <h1>試験成績書</h1>
          <p className="rp-sub">株式会社サンプル精工（架空）　設計一部</p>
        </>
      )}
      {tpl === 'mlit' && (
        <>
          <div className="rp-head"><span>様式見本（デモ用・架空）</span><span>提出日 {today}</span></div>
          <h1>試験成績表</h1>
          <table className="rp-form">
            <tbody>
              <tr><th>申請者</th><td>株式会社サンプル精工（架空）</td><th>型式</th><td>{String(pj?.['機種'] ?? '')}</td></tr>
              <tr><th>装置の名称</th><td>{String(test['対象'] ?? '')}</td><th>試験機関</th><td>同社 試験部（架空）</td></tr>
              <tr><th>試験実施日</th><td>{String(test['開始'] ?? '')} 〜 {String(test['終了'] ?? '')}</td><th>試験担当者</th><td>{tester}</td></tr>
            </tbody>
          </table>
        </>
      )}

      {tpl === 'qa' && (
        <>
          <div className="rp-head"><span>品質保証部 提出</span><span>文書番号 QA-{String(test['試験ID'])}</span></div>
          <h1>試験結果報告書（量産判定用）</h1>
          <p className="rp-sub">{String(pj?.['プロジェクト名'] ?? '')}（{String(pj?.['機種'] ?? '')}）</p>
          <div className="rp-stamps">{['設計', '試験部', '品質保証部'].map((s2, i) => <div key={s2}><small>{s2}</small><span>{i === 0 ? by : i === 1 ? tester : ''}</span></div>)}</div>
        </>
      )}
      <h2>1. 試験の概要</h2>
      <dl className="rp-kv">
        <dt>試験名</dt><dd>{String(test['試験名'])}（{String(test['種類'])}）</dd>
        <dt>対象</dt><dd>{String(test['対象'])}</dd>
        <dt>試験装置</dt><dd>{String(test['装置'])}</dd>
        <dt>期間</dt><dd>{String(test['開始'])} 〜 {String(test['終了'])}</dd>
        {tpl !== 'mlit' && <><dt>試験担当</dt><dd>{tester}（試験部）</dd></>}
      </dl>
      <h2>2. 結果</h2>
      <Table value={test['結果データ']} />
      <h2>3. 判定</h2>
      <p className="rp-judge"><b>{String(test['判定'])}</b>　{String(test['結果'])}</p>
      {tpl === 'internal' && (
        <>
          <h2>4. 所見と次の対応</h2>
          <ul>
            <li>目標の回数を満たした。最終レビューに向けて、ダストシールの摩耗量を次の試作でも確認する。</li>
            <li>フェンダ補強プレート（版2で追加）は、取付部の割れ・緩みなし。</li>
          </ul>
        </>
      )}
      {tpl === 'qa' && (
        <>
          <h2>4. 量産判定</h2>
          <table className="rp-form"><tbody>
            <tr><th>判定基準との比較</th><td>{String(test['判定基準'] ?? '判定基準を満たす')}</td></tr>
            <tr><th>量産への影響</th><td>なし（量産の工程・検査基準の変更は不要）</td></tr>
            <tr><th>量産判定</th><td>□ 可　□ 条件付き可　□ 否（品質保証部が記入）</td></tr>
          </tbody></table>
        </>
      )}
      {tpl === 'mlit' && <p className="rp-foot-note">上記のとおり試験を行ったことを報告します。</p>}
      <div className="rp-foot"><span>PLMconsole で作成（{t.name}）</span><span>1 / 1</span></div>
    </div>
  );
}

/** ドキュメントに保存するとき用の、HTMLにした中身 */
export const reportHtml = (data: DemoData, test: Row, tpl: ReportTemplate) => renderToStaticMarkup(<ReportPage data={data} test={test} tpl={tpl} />);
