// 共通部品（設計書 v0.8・F13-05）：プロジェクトに関係なく登録・管理する部品。
// 全員が見られる。登録・変更は誰でも依頼でき、ワークフロー（共通部品ルート）の承認で確定する
import { useMemo, useState } from 'react';
import { COMMON_ROUTE, isCommon, makerName, PurchaseInfo, purchaseOf, requestCommonChange, requestNewCommon, routeSteps, sheet, userName } from '../store';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

export default function Common({ data, setData, me, toast, initialView = 'all' }: PageProps & { initialView?: 'all' | 'buy' }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState('');
  const [dialog, setDialog] = useState<'new' | 'change' | null>(null);
  const [view, setView] = useState<'all' | 'buy'>(initialView);
  const [maker, setMaker] = useState('');
  const makers = sheet(data, 'メーカー');
  const buyRows = useMemo(() => {
    const k = q.trim().toLowerCase();
    return sheet(data, '購入品')
      .filter((b) => !maker || b['製造元'] === maker || b['購入元'] === maker)
      .filter((b) => !k || `${b['部品名']} ${b['社内品番']} ${b['社外品番']}`.toLowerCase().includes(k));
  }, [data, q, maker]);
  const fileOfPart = (partNo: unknown) => String(sheet(data, 'CADデータ').find((c) => isCommon(c) && c['品番'] === partNo)?.['ファイル名'] ?? '');
  const parts = sheet(data, 'CADデータ').filter((c) => isCommon(c));
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? parts.filter((c) => `${c['ファイル名']} ${c['品名']} ${c['品番']}`.toLowerCase().includes(k)) : parts;
  }, [parts, q]);
  // どのプロジェクトで使われているか（構成から）
  const usedIn = (file: string) => {
    const tops = new Set<string>();
    const ps = sheet(data, 'プロジェクト');
    for (const p of ps) {
      const top = String(p['TOPアセンブリ'] ?? '');
      if (!top) continue;
      const seen = new Set([top]); const queue = [top];
      while (queue.length) { const x = queue.shift()!; for (const r of sheet(data, '構成')) if (r['親ファイル'] === x && !seen.has(String(r['子ファイル']))) { seen.add(String(r['子ファイル'])); queue.push(String(r['子ファイル'])); } }
      if (seen.has(file)) tops.add(String(p['プロジェクト名']));
    }
    return [...tops];
  };
  const c = parts.find((x) => x['ファイル名'] === sel);
  const route = routeSteps(data, COMMON_ROUTE);
  const approvers = route.flatMap((s) => s.approvers).map((u) => userName(data, u)).join(' → ');

  return (
    <div className="page">
      <div className="page-title">
        <h1>共通部品</h1>
        <span className="muted">ボルトなど複数の機種で使う部品。プロジェクトに関係なく管理し、アップロードでは登録し直さず参照します</span>
        <span className="grow" />
        <button type="button" className="btn primary" onClick={() => setDialog('new')}>＋ 新規登録を依頼</button>
      </div>
      <div className="row">
        <div className="seg" role="radiogroup" aria-label="表示">
          <button type="button" role="radio" aria-checked={view === 'all'} className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>すべての共通部品</button>
          <button type="button" role="radio" aria-checked={view === 'buy'} className={view === 'buy' ? 'on' : ''} onClick={() => setView('buy')}>購入品View</button>
        </div>
        {view === 'buy' && <>
          <label htmlFor="mk" className="small">メーカー</label>
          <select id="mk" className="input sm" value={maker} onChange={(e) => setMaker(e.target.value)}>
            <option value="">すべて</option>
            <optgroup label="製造元">{makers.filter((m) => m['区分'] === '製造元').map((m) => <option key={String(m['メーカーID'])} value={String(m['メーカーID'])}>{m['名称']}</option>)}</optgroup>
            <optgroup label="仕入先（購入元）">{makers.filter((m) => m['区分'] === '仕入先').map((m) => <option key={String(m['メーカーID'])} value={String(m['メーカーID'])}>{m['名称']}</option>)}</optgroup>
          </select>
        </>}
      </div>
      <p className="muted small">全員が見られます。登録と変更は誰でも依頼でき、承認（{approvers || '共通部品ルート'}）で確定します。</p>
      <div className="split">
        <section className="panel grow-2">
          <div className="toolbar">
            <label htmlFor="cq" className="sr-only">共通部品を絞り込む</label>
            <input id="cq" className="input sm" placeholder="品名・品番で絞り込み" value={q} onChange={(e) => setQ(e.target.value)} />
            <span className="grow" /><span className="muted small">{view === 'buy' ? `${buyRows.length} / ${sheet(data, '購入品').length}` : `${shown.length} / ${parts.length}`} 件</span>
          </div>
          {view === 'buy' ? (
          <div className="table-wrap tall">
            <table>
              <thead><tr><th>部品名</th><th>社内品番</th><th>社外品番</th><th>購入単位</th><th className="right">単価（円）</th><th>製造元</th><th>購入元</th></tr></thead>
              <tbody>
                {buyRows.length === 0 && <tr><td colSpan={7} className="muted empty">条件に合う購入品はありません。</td></tr>}
                {buyRows.map((b) => {
                  const f = fileOfPart(b['社内品番']);
                  return (
                    <tr key={String(b['社内品番'])} className="clickable" title="すべての共通部品で詳細を見る" onClick={() => { if (f) { setSel(f); setView('all'); } }}>
                      <td>{b['部品名']}</td><td className="mono">{b['社内品番']}</td><td className="mono">{b['社外品番']}</td><td>{b['購入単位']}</td>
                      <td className="mono right">{Number(b['単価']).toLocaleString('ja-JP', { minimumFractionDigits: 1 })}</td>
                      <td>{makerName(data, b['製造元'])}</td><td>{makerName(data, b['購入元'])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          ) : (
          <div className="table-wrap tall">
            <table>
              <thead><tr><th>品番</th><th>品名</th><th>CAD</th><th>版</th><th>状態</th><th>区分</th></tr></thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={String(x['ファイル名'])} className={`clickable${sel === x['ファイル名'] ? ' sel' : ''}`} onClick={() => setSel(String(x['ファイル名']))}>
                    <td className="mono">{x['品番']}</td><td>{x['品名']}</td><td><CadBadge cad={x['CAD']} /></td><td className="mono">{x['版']}</td><td><StatusPill s={x['状態']} /></td><td>{purchaseOf(data, x['品番']) ? '購入品' : '社内'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>
        {view === 'all' && <aside className="panel">
          <div className="panel-head"><b>詳細</b></div>
          {!c ? <div className="detail-body"><p className="muted small">一覧から部品を選ぶと、使われているプロジェクトや履歴が出ます。</p></div> : (
            <div className="detail-body">
              <b className="break">{c['ファイル名']}</b>
              <div className="kv small">
                <span>品名</span><span>{c['品名']}</span><span>品番</span><span className="mono">{c['品番']}</span>
                <span>版</span><span className="mono">{c['版']}</span><span>状態</span><span><StatusPill s={c['状態']} /></span>
                <span>登録者</span><span>{userName(data, String(c['登録者']))}</span>
                {(() => { const b = purchaseOf(data, c['品番']); return b ? <>
                  <span>社外品番</span><span className="mono">{b['社外品番']}</span><span>購入単位・単価</span><span>{b['購入単位']}・{Number(b['単価']).toLocaleString('ja-JP')}円</span>
                  <span>製造元</span><span>{makerName(data, b['製造元'])}</span><span>購入元</span><span>{makerName(data, b['購入元'])}</span>
                </> : <><span>区分</span><span>社内（購入品ではない）</span></>; })()}
                <span>使用プロジェクト</span><span>{usedIn(String(c['ファイル名'])).join('、') || 'まだありません'}</span>
              </div>
              <button type="button" className="btn sm" disabled={c['状態'] === '承認待ち'} onClick={() => setDialog('change')}>変更を依頼</button>
              {c['状態'] === '承認待ち' && <span className="muted small">承認待ちのため、承認が終わるまで次の変更は依頼できません。</span>}
              <b className="small">履歴</b>
              {sheet(data, '履歴').filter((h) => h['ファイル名'] === sel).slice().reverse().map((h, i) => (
                <div key={i} className="hist-row"><span>{h['処理']}</span><span className="muted small">版{h['版']}・{userName(data, String(h['処理者']))}・<span className="mono">{h['日時']}</span></span></div>
              ))}
            </div>
          )}
        </aside>}
      </div>
      {dialog && <RequestDialog kind={dialog} file={sel} part={c} makers={makers} onCancel={() => setDialog(null)} onOk={(f, comment, buy) => {
        if (dialog === 'new') {
          if (sheet(data, 'CADデータ').some((x) => x['ファイル名'] === f.ファイル名)) { toast('同じファイル名がすでに登録されています'); return; }
          setData(requestNewCommon(data, f, comment, me.userId, buy)); setSel(f.ファイル名);
        } else setData(requestCommonChange(data, sel, comment, me.userId));
        setDialog(null);
        toast('承認を依頼しました。承認者の「承認待ち」に届きます');
      }} />}
    </div>
  );
}

type Form = { 品名: string; 品番: string; CAD: string; ファイル名: string };
function RequestDialog({ kind, file, part, makers, onCancel, onOk }: { kind: 'new' | 'change'; file: string; part: Record<string, unknown> | undefined; makers: Record<string, unknown>[]; onCancel: () => void; onOk: (f: Form, comment: string, buy?: PurchaseInfo) => void }) {
  const [isBuy, setIsBuy] = useState(true);
  const [buy, setBuy] = useState<PurchaseInfo>({ 社外品番: 'KN-HM8x30', 購入単位: '100個', 単価: 16.5, 製造元: 'MK01', 購入元: 'MK11' });
  const mk = (kind2: string) => makers.filter((m) => m['区分'] === kind2).map((m) => <option key={String(m['メーカーID'])} value={String(m['メーカーID'])}>{String(m['名称'])}</option>);
  const [f, setF] = useState<Form>({ 品名: '六角穴付きボルト M8×30', 品番: 'STD-H-M8x30', CAD: 'CATIA V5', ファイル名: 'STD_BOLT_HEX_SOCKET_M8x30.CATPart' });
  const [comment, setComment] = useState(kind === 'new' ? 'FS-750で新しく使うため登録します。' : '');
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="creq-title">
      <div className="modal">
        <div className="modal-head"><h2 id="creq-title">{kind === 'new' ? '共通部品の新規登録を依頼' : '共通部品の変更を依頼'}</h2></div>
        <div className="modal-body">
          {kind === 'new' ? (
            <div className="form-grid">
              {(['品名', '品番', 'ファイル名'] as const).map((k) => <div key={k} className={k === 'ファイル名' ? 'field span2' : 'field'}><label htmlFor={`cr-${k}`}>{k}</label><input id={`cr-${k}`} className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>)}
              <div className="field"><label htmlFor="cr-cad">CAD</label><select id="cr-cad" className="input" value={f.CAD} onChange={(e) => setF({ ...f, CAD: e.target.value })}>{['CATIA V5', 'NX', 'SOLIDWORKS'].map((x) => <option key={x}>{x}</option>)}</select></div>
              <label className="check span2"><input type="checkbox" checked={isBuy} onChange={(e) => setIsBuy(e.target.checked)} />購入品（メーカーから買う部品）</label>
              {isBuy && <>
                <div className="field"><label htmlFor="cr-ext">社外品番</label><input id="cr-ext" className="input" value={buy.社外品番} onChange={(e) => setBuy({ ...buy, 社外品番: e.target.value })} /></div>
                <div className="field"><label htmlFor="cr-unit">購入単位</label><input id="cr-unit" className="input" value={buy.購入単位} onChange={(e) => setBuy({ ...buy, 購入単位: e.target.value })} /></div>
                <div className="field"><label htmlFor="cr-price">単価（円）</label><input id="cr-price" className="input" type="number" min={0} step={0.1} value={buy.単価} onChange={(e) => setBuy({ ...buy, 単価: Number(e.target.value) })} /></div>
                <div className="field"><label htmlFor="cr-maker">製造元</label><select id="cr-maker" className="input" value={buy.製造元} onChange={(e) => setBuy({ ...buy, 製造元: e.target.value })}>{mk('製造元')}</select></div>
                <div className="field"><label htmlFor="cr-vendor">購入元</label><select id="cr-vendor" className="input" value={buy.購入元} onChange={(e) => setBuy({ ...buy, 購入元: e.target.value })}>{mk('仕入先')}</select></div>
              </>}
            </div>
          ) : <p><b>{String(part?.['品名'] ?? '')}</b><span className="muted small">・{file}・版{String(part?.['版'] ?? '')} → 版{Number(part?.['版'] ?? 0) + 1}</span></p>}
          <div className="field"><label htmlFor="cr-c">{kind === 'new' ? 'コメント' : '変更内容'}</label><textarea id="cr-c" className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="例：ねじ長さを12→14mmに変更" /></div>
          <p className="muted small">共通部品はすべての機種に効くため、承認されるまで確定しません。</p>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>キャンセル</button>
          <button type="button" className="btn primary" disabled={!comment.trim() || (kind === 'new' && (!f.品名 || !f.ファイル名))} onClick={() => onOk(f, comment.trim(), kind === 'new' && isBuy ? buy : undefined)}>承認を依頼</button>
        </div>
      </div>
    </div>
  );
}
