// プロジェクト画面の「ドキュメント」と「試作・試験情報」タブ（設計書 v0.9.3）
import { useMemo, useState } from 'react';
import { DemoData, Row } from '../data';
import { Icon } from '../Icon';
import { addDocFolder, FLOW_TEST_STEPS, now, parseGrid, projectOf, projectPerm, PURCHASE_STEPS, requestTest, savePdf, sheet, TestForm, updatePurchase, updateTest, userName } from '../store';
import { PageProps } from './types';
import { REPORT_TEMPLATES, ReportPage, ReportTemplate, reportHtml } from './Report';

/** 見本の文書（HTML）を表示する前に、スクリプトやイベント属性を取り除く。読み込んだExcelの中身もここを通る */
function safeHtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((e) => e.remove());
  doc.querySelectorAll('*').forEach((e) => {
    for (const a of [...e.attributes]) {
      if (a.name.startsWith('on') || (['href', 'src'].includes(a.name) && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name);
    }
  });
  return doc.body.firstElementChild?.innerHTML ?? '';
}

function Grid({ value }: { value: unknown }) {
  const g = parseGrid(value);
  if (!g.length) return <p className="muted small">（空のシート）</p>;
  return (
    <div className="table-wrap sheet-grid">
      <table>
        <thead><tr><th className="rowno" />{g[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{g.slice(1).map((r, i) => <tr key={i}><td className="rowno mono">{i + 1}</td>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const kindIcon = (k: unknown) => (k === 'フォルダ' ? '📁' : k === 'シート' ? '📊' : k === 'PDF' ? '📕' : k === 'STEP' ? '🧊' : '📄');

export function ProjectDocs({ data, setData, pid, user, edit, toast }: { data: DemoData; setData: (d: DemoData) => void; pid: string; user: string; edit: boolean; toast: (m: string) => void }) {
  const rows = sheet(data, 'PJ_文書').filter((r) => r['プロジェクトID'] === pid);
  const folders = useMemo(() => rows.filter((r) => r['種類'] === 'フォルダ').map((r) => String(r['フォルダ'])).sort(), [rows]);
  const [cur, setCur] = useState(folders[0] ?? '');
  const [view, setView] = useState<Row | null>(null);
  const [newName, setNewName] = useState('');
  const here = rows.filter((r) => r['種類'] !== 'フォルダ' && r['フォルダ'] === cur);
  const subs = folders.filter((f) => f.startsWith(`${cur}/`) && !f.slice(cur.length + 1).includes('/'));
  const count = (f: string) => rows.filter((r) => r['種類'] !== 'フォルダ' && (r['フォルダ'] === f || String(r['フォルダ']).startsWith(`${f}/`))).length;

  return (
    <div className="docs">
      <nav className="doc-tree" aria-label="フォルダ">
        {folders.length === 0 && <p className="muted small pad">フォルダはまだありません。</p>}
        {folders.map((f) => {
          const depth = f.split('/').length - 1;
          return (
            <button key={f} type="button" className={`pick${cur === f ? ' sel' : ''}`} style={{ paddingLeft: 12 + depth * 14 }} onClick={() => setCur(f)}>
              <span className="ellipsis">📁 {f.split('/').pop()}</span><span className="muted small mono">{count(f)}</span>
            </button>
          );
        })}
        {edit && (
          <form className="row nowrap pad" onSubmit={(e) => { e.preventDefault(); const n = newName.trim().replace(/\//g, '・'); if (!n) return; const path = cur ? `${cur}/${n}` : n; setData(addDocFolder(data, pid, path, user)); setCur(path); setNewName(''); toast(`フォルダ「${n}」を作りました`); }}>
            <label htmlFor="new-folder" className="sr-only">新しいフォルダの名前</label>
            <input id="new-folder" className="input sm" placeholder={cur ? `「${cur.split('/').pop()}」の中にフォルダ` : '新しいフォルダ'} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button type="submit" className="btn sm" disabled={!newName.trim()}>作る</button>
          </form>
        )}
      </nav>
      <section className="doc-list" aria-label="ドキュメント">
        <div className="toolbar">
          <b>{cur || 'ドキュメント'}</b><span className="grow" />
          <span className="muted small">保存先：SharePoint（プロジェクトのサイト）</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>名前</th><th>種類</th><th>更新者</th><th>更新日</th></tr></thead>
            <tbody>
              {subs.map((f) => <tr key={f} className="clickable" onClick={() => setCur(f)}><td>📁 {f.split('/').pop()}</td><td>フォルダ</td><td /><td /></tr>)}
              {here.map((r) => (
                <tr key={String(r['文書ID'])} className="clickable" onClick={() => setView(r)}>
                  <td>{kindIcon(r['種類'])} {r['名前']}</td><td>{r['種類']}</td><td>{userName(data, String(r['更新者']))}</td><td className="mono small">{r['更新日']}</td>
                </tr>
              ))}
              {!subs.length && !here.length && <tr><td colSpan={4} className="muted empty">このフォルダはまだ空です。</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {view && (
        <div className="modal-back" role="presentation" onClick={() => setView(null)}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="doc-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h2 id="doc-title">{kindIcon(view['種類'])} {view['名前']}</h2><span className="muted small">{view['フォルダ']}・{userName(data, String(view['更新者']))}・{view['更新日']}</span></div>
            <div className="modal-body">
              {view['種類'] === 'シート' ? <Grid value={view['内容']} /> : <div className={view['種類'] === 'PDF' ? 'pdf-body' : 'doc-body'} dangerouslySetInnerHTML={{ __html: safeHtml(String(view['内容'] ?? '')) }} />}
              <p className="muted small">デモでは見本を表示しています。製品版はSharePointの文書を開きます。</p>
            </div>
            <div className="modal-foot"><button type="button" className="btn" onClick={() => setView(null)}>閉じる</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

const TEST_STEPS = ['依頼済', '装置手配中', '日程確定', '試験中', '結果あり'];
const PROTO_STEPS = ['見積依頼中', '見積回答済', '発注済', '製作中', '一部納品', '納品済'];

const VENDORS = ['架空精機（試作）', '架空鍛造', '架空プレス工業'];
/** 試験を終えるときに入る見本の結果（すべて架空） */
const SAMPLE_RESULT = {
  判定: '合格',
  結果: 'ストローク20万回を完了。オイル漏れ・異音なし。減衰力の低下 4.2%（基準 10%以内）。フェンダ補強プレートの取付部に割れ・緩みなし',
  結果データ: T([['回数', '減衰力(N)', 'オイル漏れ', '異音', 'フェンダ取付部'], ['0', '1,540', 'なし', 'なし', '異常なし'], ['50,000', '1,528', 'なし', 'なし', '異常なし'], ['100,000', '1,511', 'なし', 'なし', '異常なし'], ['150,000', '1,493', 'なし', 'なし', '異常なし'], ['200,000', '1,475', 'なし', 'なし', '異常なし']]),
};
function T(rows: string[][]) { return rows.map((r) => r.join('\t')).join('\n'); }
const addDays = (n: number) => { const t = new Date(); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };

export function ProjectTrials(props: PageProps & { pid: string }) {
  const { data, setData, me, hl, toast, pid, mark } = props;
  const tests = sheet(data, 'PJ_試験').filter((r) => r['プロジェクトID'] === pid);
  const protos = sheet(data, 'PJ_試作').filter((r) => r['プロジェクトID'] === pid);
  const [res, setRes] = useState<Row | null>(null);
  const [testFor, setTestFor] = useState<Row | null>(null);
  const [finish, setFinish] = useState<Row | null>(null);
  const [pdf, setPdf] = useState<{ test: Row; tpl: ReportTemplate } | null>(null);
  const [vendor, setVendor] = useState(VENDORS[0]);
  const role = String(sheet(data, 'ユーザ').find((u) => u['ユーザID'] === me.userId)?.['権限セット'] ?? '');
  const isBuyer = role === '試作管理係';
  const isTester = role === '試験部担当';
  const pj = projectOf(data, pid);
  const perm = projectPerm(pj, me.userId);
  const isDesigner = perm === '管理者' || perm === '編集';
  const qty = protos.reduce((a, r) => a + Number(r['数量'] || 0), 0);
  const got = protos.reduce((a, r) => a + Number(r['納品数'] || 0), 0);
  const yen = (v: unknown) => (v === '' || v == null ? '—' : `${Number(v).toLocaleString('ja-JP')}円`);
  const tiles = [
    { label: '試験の依頼', value: tests.length, unit: '件' },
    { label: '結果あり', value: tests.filter((t) => t['状況'] === '結果あり' || t['状況'] === '試験終了').length, unit: '件' },
    { label: '装置手配中', value: tests.filter((t) => t['装置手配'] !== '手配済').length, unit: '件' },
    { label: '試作の手配', value: protos.length, unit: '件' },
    { label: '見積依頼中', value: protos.filter((p) => p['状況'] === '見積依頼中').length, unit: '件' },
    { label: '納品数', value: `${got} / ${qty}`, unit: '個' },
  ];
  const buy = (p: Row, patch: Row, msg: string) => { setData(updatePurchase(data, String(p['試作ID']), patch)); toast(msg); };

  /** 購買手配欄の操作（購買担当）と、納品の確認（設計担当者） */
  const protoAction = (p: Row) => {
    const st = String(p['状況']);
    if (isBuyer && st === '手配待ち') return (
      <span className="row nowrap">
        <select className="input sm" aria-label="発注先" value={vendor} onChange={(e) => setVendor(e.target.value)}>{VENDORS.map((v) => <option key={v}>{v}</option>)}</select>
        <button type="button" className={`btn sm primary ${hl('buy-send')}`} onClick={() => buy(p, { 状況: '購買手配中', 発注先: vendor, 送付日時: now(), 見積依頼日: now().slice(0, 10) }, `${vendor}へSTEPを送りました（FTP・デモでは送りません）。購買手配中になりました`)}>メーカーへ送付（FTP）</button>
      </span>
    );
    if (isBuyer && st === '購買手配中') return <button type="button" className={`btn sm primary ${hl('buy-order')}`} onClick={() => buy(p, { 状況: '発注済', 見積金額: 368000, 発注日: now().slice(0, 10), 納期: addDays(10) }, '見積 368,000円で発注しました')}>見積を受けて発注</button>;
    if (isBuyer && st === '発注済') return <button type="button" className={`btn sm primary ${hl('buy-deliver')}`} onClick={() => buy(p, { 状況: '納品済', 納品数: p['数量'] }, `${p['数量']}台が納品されました。設計担当者に戻ります`)}>納品を受けた</button>;
    if (st === '納品済' && !p['納品確認']) return isDesigner ? <button type="button" className={`btn sm primary ${hl('test-request')}`} onClick={() => setTestFor(p)}>納品を確認して試験申請</button> : <span className="muted small">設計担当者の確認待ち</span>;
    if (p['納品確認']) return <span className="tag">試験申請済</span>;
    return <span className="muted small">{isBuyer ? '' : '購買担当が手配中'}</span>;
  };
  /** 試験の操作（試験担当）と、結果の確認（設計担当者） */
  const testAction = (t: Row) => {
    const st = String(t['状況']);
    if (isTester && st === '試験待ち') return <button type="button" className={`btn sm primary ${hl('test-start')}`} onClick={() => { setData(updateTest(data, String(t['試験ID']), { 状況: '試験中', 装置手配: '手配済', 開始: now().slice(0, 10), 担当: me.userId })); toast('試験を始めました（試験中）'); }}>試験を始める</button>;
    if (isTester && st === '試験中') return <button type="button" className={`btn sm primary ${hl('test-finish')}`} onClick={() => setFinish(t)}>試験を終える</button>;
    if (st === '試験待ち' || st === '試験中') return <span className="muted small">試験部が対応中</span>;
    return null;
  };

  return (
    <div className="detail-body">
      <div className="tiles six">{tiles.map((t) => <div key={t.label} className="tile"><span className="muted small">{t.label}</span><b className="mono">{t.value}<small>{t.unit}</small></b></div>)}</div>

      <b>試作（購買手配・試作会社への手配）</b>
      <div className="table-wrap wrap-cells">
        <table>
          <thead><tr><th>品目</th><th>発注先</th><th>数量</th><th>状況</th><th className="right">見積金額</th><th>納期</th><th>納品</th><th>操作</th></tr></thead>
          <tbody>
            {protos.length === 0 && <tr><td colSpan={8} className="muted empty">試作の手配はまだありません。試作出図の承認が終わると、購買手配欄に「手配待ち」で入ります。</td></tr>}
            {protos.map((p) => (
              <tr key={String(p['試作ID'])}>
                <td><b>{p['品目']}</b><div className="muted small mono">{p['品番']}{p['STEP'] ? `・${p['STEP']}` : ''}</div></td>
                <td className="small">{p['発注先'] || '—'}</td>
                <td className="mono">{p['数量']}</td>
                <td><Steps steps={p['依頼ID'] ? PURCHASE_STEPS : PROTO_STEPS} cur={String(p['状況'])} /></td>
                <td className="mono right">{yen(p['見積金額'])}</td>
                <td className="mono small">{p['納期'] || '—'}</td>
                <td className="mono">{p['納品数']} / {p['数量']}</td>
                <td>{p['依頼ID'] ? protoAction(p) : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <b>試験（試験部への依頼）</b>
      <div className="table-wrap wrap-cells">
        <table>
          <thead><tr><th>試験</th><th>対象</th><th>装置</th><th>日程</th><th>状況</th><th>結果</th></tr></thead>
          <tbody>
            {tests.length === 0 && <tr><td colSpan={6} className="muted empty">試験部への依頼はまだありません。</td></tr>}
            {tests.map((t) => {
              const flow = !!t['試作ID'];
              const hasRes = !!t['判定'];
              return (
                <tr key={String(t['試験ID'])} className={hasRes ? 'clickable' : ''} onClick={(e) => { if (hasRes && !(e.target as HTMLElement).closest('button,select')) { setRes(t); mark('res-open'); } }}>
                  <td><b>{t['試験名']}</b><div className="muted small">{t['種類']}・依頼 {t['依頼日']}</div></td>
                  <td className="small">{t['対象']}</td>
                  <td className="small">{t['装置']}<div><span className={`tag ${t['装置手配'] === '手配済' ? '' : 'warn'}`}>{t['装置手配']}</span></div></td>
                  <td className="mono small">{t['開始'] ? `${String(t['開始']).slice(5)} 〜 ${String(t['終了']).slice(5)}` : '未定'}</td>
                  <td><Steps steps={flow ? FLOW_TEST_STEPS : TEST_STEPS} cur={String(t['状況'])} />{flow && <div>{testAction(t)}</div>}</td>
                  <td className="small">{hasRes ? <><span className={`status st-${t["判定"] === "合格" ? "承認済" : "承認待ち"}`}>{t["判定"]}</span><div><button type="button" className={`link ${flow ? hl('test-result') : ''}`} onClick={() => { setRes(t); mark('res-open'); }}>結果を見る</button></div></> : <span className="muted">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {res && (
        <div className="modal-back" role="presentation" onClick={() => setRes(null)}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="res-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h2 id="res-title"><Icon name="check" size={18} /> {res['試験名']}の結果</h2><span className="muted small">{res['対象']}・{res['装置']}・{res['開始']} 〜 {res['終了']}</span></div>
            <div className="modal-body">
              <p><span className={`status st-${res['判定'] === '合格' ? '承認済' : '承認待ち'}`}>{res['判定']}</span> {res['結果']}</p>
              <Grid value={res['結果データ']} />
              <b className="small">PDFを出力（テンプレートを選ぶ）</b>
              <div className="tpl-cards">
                {REPORT_TEMPLATES.map((x, i) => (
                  <button key={x.id} type="button" className={`tpl-card ${i === 0 ? hl('pdf-out') : ''}`} onClick={() => { setPdf({ test: res, tpl: x.id }); setRes(null); mark('pdf-open'); }}>
                    <b>📕 {x.name}</b><span className="muted small">{x.note}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="modal-foot"><button type="button" className="btn" onClick={() => setRes(null)}>閉じる</button></div>
          </div>
        </div>
      )}
      {pdf && <PdfPreview {...props} test={pdf.test} tpl={pdf.tpl} setTpl={(tpl) => setPdf({ ...pdf, tpl })} onClose={() => setPdf(null)} />}
      {testFor && <TestDialog {...props} proto={testFor} onClose={() => setTestFor(null)} />}
      {finish && <FinishDialog {...props} test={finish} onClose={() => setFinish(null)} />}
    </div>
  );
}

/** 納品を確認して試験申請（設計担当者） */
function TestDialog({ data, setData, me, hl, toast, proto, onClose }: PageProps & { proto: Row; onClose: () => void }) {
  const [f, setF] = useState<TestForm>({ 試験名: '試作品 ストローク耐久（20万回）', 種類: '耐久', 装置: '油圧サーボ加振機 #2', 開始: addDays(3), 終了: addDays(10) });
  const field = (k: keyof TestForm, label: string, type = 'text') => <div className="field"><label htmlFor={`tf-${k}`}>{label}</label><input id={`tf-${k}`} className="input" type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="tf-title">
      <div className="modal">
        <div className="modal-head"><h2 id="tf-title">納品を確認して試験申請</h2></div>
        <div className="modal-body">
          <p className="muted small">{String(proto['品目'])}（{String(proto['発注先'])}）が {String(proto['納品数'])}台 届いています。確認して、試験部に試験を申請します。</p>
          <div className="form-grid">
            <div className="span2">{field('試験名', '試験名')}</div>
            {field('種類', '種類')}{field('装置', '試験装置')}
            {field('開始', '希望開始日', 'date')}{field('終了', '希望終了日', 'date')}
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('test-request')}`} disabled={!f.試験名} onClick={() => { setData(requestTest(data, String(proto['試作ID']), f, me.userId)); toast('試験を申請しました。試験部の「試験待ち」に入ります。ステータスは「試験」になりました'); onClose(); }}>試験を申請</button>
        </div>
      </div>
    </div>
  );
}

/** 試験を終える（試験担当）：見本の結果が入っている */
function FinishDialog({ data, setData, hl, toast, test, onClose }: PageProps & { test: Row; onClose: () => void }) {
  const [judge, setJudge] = useState(SAMPLE_RESULT.判定);
  const [summary, setSummary] = useState(SAMPLE_RESULT.結果);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="fn-title">
      <div className="modal wide">
        <div className="modal-head"><h2 id="fn-title">試験を終える：{String(test['試験名'])}</h2></div>
        <div className="modal-body">
          <p className="muted small">測定値は試験装置から取り込んだ見本です。判定と所見を確認して登録します。</p>
          <Grid value={SAMPLE_RESULT.結果データ} />
          <div className="row wrap">
            <label htmlFor="fn-j" className="small">判定</label>
            <select id="fn-j" className="input sm" value={judge} onChange={(e) => setJudge(e.target.value)}><option>合格</option><option>条件付き合格</option><option>不合格</option></select>
          </div>
          <div className="field"><label htmlFor="fn-s">結果のまとめ</label><textarea id="fn-s" className="input" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>キャンセル</button>
          <button type="button" className={`btn primary ${hl('test-finish')}`} onClick={() => { setData(updateTest(data, String(test['試験ID']), { 状況: '試験終了', 判定: judge, 結果: summary, 結果データ: SAMPLE_RESULT.結果データ, 終了: now().slice(0, 10) })); toast('試験を終えました。設計担当者が結果を確認できます'); onClose(); }}>結果を登録して試験終了</button>
        </div>
      </div>
    </div>
  );
}

/** PDFのプレビュー。テンプレートを切り替えられ、ドキュメントに保存できる */
export function PdfPreview({ data, setData, me, hl, toast, test, tpl, setTpl, onClose }: PageProps & { test: Row; tpl: ReportTemplate; setTpl: (t: ReportTemplate) => void; onClose: () => void }) {
  const t = REPORT_TEMPLATES.find((x) => x.id === tpl)!;
  const name = `${t.file}_${String(test['試験ID'])}.pdf`;
  const saved = sheet(data, 'PJ_文書').some((r) => r['プロジェクトID'] === test['プロジェクトID'] && r['名前'] === name);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="pdf-title">
      <div className="modal pdf-modal">
        <div className="modal-head row">
          <h2 id="pdf-title">📕 {name}</h2>
          <span className="grow" />
          <div className="seg" role="radiogroup" aria-label="テンプレート">
            {REPORT_TEMPLATES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={tpl === x.id} className={tpl === x.id ? 'on' : ''} onClick={() => setTpl(x.id)}>{x.name}</button>)}
          </div>
        </div>
        <div className="modal-body pdf-body"><ReportPage data={data} test={test} tpl={tpl} /></div>
        <div className="modal-foot">
          <span className="muted small grow">デモではPDFファイルは作らず、プレビューだけを表示します。</span>
          <button type="button" className="btn" onClick={onClose}>閉じる</button>
          <button type="button" className={`btn primary ${saved ? '' : hl('pdf-save')}`} disabled={saved} onClick={() => { setData(savePdf(data, String(test['プロジェクトID']), name, reportHtml(data, test, tpl), me.userId)); toast(`${name} をドキュメントの「試作・試験」に保存しました`); }}>{saved ? '保存済み' : 'ドキュメントに保存'}</button>
        </div>
      </div>
    </div>
  );
}

function Steps({ steps, cur }: { steps: string[]; cur: string }) {
  const i = steps.indexOf(cur);
  return (
    <span className="steps-mini" title={cur}>
      <span className="dots" aria-hidden="true">{steps.map((s, j) => <i key={s} className={j <= i ? 'on' : ''} />)}</span>
      <span className="small">{cur}</span>
    </span>
  );
}
