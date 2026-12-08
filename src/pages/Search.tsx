import { FormEvent, Fragment, useMemo, useState } from 'react';
import { EDIT_FILE } from '../guide';
import { Row } from '../data';
import { cadOf, checkout, checkoutOf, children, isCommon, now, parents, projectName, sheet, userName } from '../store';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

type Hit = { kind: 'cad'; row: Row } | { kind: 'doc'; row: Row; snippet: string };

function snippet(text: string, kw: string) {
  const i = text.indexOf(kw);
  if (i < 0) return '';
  return `${i > 12 ? '…' : ''}${text.slice(Math.max(0, i - 12), i + kw.length + 18)}…`;
}

export default function Search({ data, setData, me, hl, toast }: PageProps) {
  const [kw, setKw] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const [cadFilter, setCadFilter] = useState('すべて');
  const [stFilter, setStFilter] = useState('すべて');
  const [sel, setSel] = useState('');
  const [tab, setTab] = useState<'struct' | 'attr' | 'hist'>('struct');
  const [mode, setMode] = useState<'down' | 'up'>('down');

  const cad = sheet(data, 'CADデータ');
  const hits: Hit[] = useMemo(() => {
    if (query === null) return [];
    const k = query.trim();
    const cadHits = cad.filter((r) => (!k || `${r['ファイル名']} ${r['品名']} ${r['品番']}`.includes(k))
      && (cadFilter === 'すべて' || r['CAD'] === cadFilter) && (stFilter === 'すべて' || r['状態'] === stFilter));
    const docHits = k ? sheet(data, 'SharePoint').filter((r) => `${r['文書名']} ${r['本文']}`.includes(k)) : [];
    return [...cadHits.slice(0, 200).map((row) => ({ kind: 'cad' as const, row })), ...docHits.map((row) => ({ kind: 'doc' as const, row, snippet: snippet(String(row['本文']), k) }))];
  }, [query, cad, data, cadFilter, stFilter]);

  const submit = (e: FormEvent) => { e.preventDefault(); setQuery(kw); setSel(''); };
  const selRow = cadOf(data, sel);
  const canCheckout = selRow && (selRow['状態'] === '登録済' || selRow['状態'] === '承認済') && checkoutOf(data, sel)?.['取出方法'] !== 'チェックアウト';
  const cadKinds = [...new Set(cad.map((r) => String(r['CAD'])))];

  return (
    <div className="page">
      <h1>データ検索</h1>
      <form className="panel searchbar" onSubmit={submit}>
        <div className="field grow-3">
          <label htmlFor="kw">キーワード（ファイル名・品名・品番・SharePoint文書の本文）</label>
          <input id="kw" className={`input ${hl('checkout') && query === null ? hl('checkout') : ''}`} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="例：アウターチューブ" />
        </div>
        <div className="field">
          <label htmlFor="cad">CAD</label>
          <select id="cad" className="input" value={cadFilter} onChange={(e) => setCadFilter(e.target.value)}>
            <option>すべて</option>{cadKinds.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="st">状態</label>
          <select id="st" className="input" value={stFilter} onChange={(e) => setStFilter(e.target.value)}>
            {['すべて', '登録済', '編集中', '承認待ち', '承認済'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <button type="submit" className="btn primary">検索</button>
        <button type="button" className="btn ghost dashed" onClick={() => toast('3D形状検索はオプションです（形状が似た部品を探します）')}>3D形状で探す（オプション）</button>
      </form>

      <div className="split">
        <section className="panel grow-2" aria-label="検索結果">
          <div className="toolbar">
            <button type="button" className={`btn sm primary ${sel === EDIT_FILE ? hl('checkout') : ''}`} disabled={!canCheckout} onClick={() => { setData(checkout(data, sel, me.userId)); toast(`${sel} をチェックアウトしました。作業フォルダに取り出しました`); }}>チェックアウト</button>
            <button type="button" className="btn sm" disabled={!selRow} onClick={() => {
              if (checkoutOf(data, sel)) { toast('すでにPCに取り出しています'); return; }
              setData({ ...data, '取出': [...sheet(data, '取出'), { ファイル名: sel, 版: selRow!['版'], 取出方法: '参照取出', 取出者: me.userId, 取出日時: now(), 同期: '未判定' }] });
              toast(`${sel} を参照用に取り出しました`);
            }}>参照取出</button>
            <span className="grow" />
            <span className="muted small">{query === null ? 'キーワードを入れて検索してください' : `${hits.length} 件`}</span>
          </div>
          <div className="table-wrap tall">
            <table>
              <thead><tr><th>ファイル名</th><th>版</th><th>状態</th><th>品名</th></tr></thead>
              <tbody>
                {query !== null && hits.length === 0 && <tr><td colSpan={4} className="muted empty">見つかりませんでした。別のキーワードを試してください。</td></tr>}
                {hits.map((h) => h.kind === 'cad' ? (
                  <tr key={String(h.row['ファイル名'])} className={`clickable${h.row['ファイル名'] === sel ? ' sel' : ''}${h.row['ファイル名'] === EDIT_FILE && sel !== EDIT_FILE ? ' ' + hl('checkout') : ''}`} onClick={() => { setSel(String(h.row['ファイル名'])); setTab('struct'); }}>
                    <td><span className="name"><CadBadge cad={h.row['CAD']} /><span className="ellipsis">{h.row['ファイル名']}</span></span></td>
                    <td className="mono">{h.row['版']}</td>
                    <td><StatusPill s={h.row['状態']} /></td>
                    <td>{h.row['品名']}</td>
                  </tr>
                ) : (
                  <tr key={String(h.row['文書名'])}>
                    <td colSpan={4}>
                      <div className="doc-hit">
                        <span className="name"><span className="cad cad-doc">SP</span><a href={String(h.row['URL'])} target="_blank" rel="noreferrer">{h.row['文書名']}</a><span className="muted small">{h.row['サイト']}（SharePointのリンク見本）</span></span>
                        <span className="muted small">本文：{h.snippet}</span>
                        <span className="muted small">紐づけ先：{h.row['紐づけ先']}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel detail" aria-label="詳細">
          {!selRow ? <div className="muted empty">結果からCADデータを選ぶと、構成・属性・履歴が表示されます。</div> : (
            <>
              <div className="detail-head"><b className="break">{sel}</b><span className="muted small">{selRow['品番']}・{selRow['品名']}・版 {selRow['版']}</span></div>
              <div className="tabs" role="tablist">
                {([['struct', '構成'], ['attr', '属性'], ['hist', '履歴']] as const).map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
                ))}
              </div>
              {tab === 'struct' && (
                <div className="detail-body">
                  <div className="seg">
                    <button type="button" className={mode === 'down' ? 'on' : ''} onClick={() => setMode('down')}>正展開</button>
                    <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>逆展開</button>
                  </div>
                  <div className="struct">
                    <div className="struct-row head"><span>{mode === 'down' ? '子' : '使われている親'}</span><span className="right">員数</span></div>
                    {(mode === 'down' ? children(data, sel) : parents(data, sel)).map((r, i) => {
                      const f = String(mode === 'down' ? r['子ファイル'] : r['親ファイル']);
                      return (
                        <button type="button" key={f + i} className="struct-row" onClick={() => setSel(f)}>
                          <span className="ellipsis">{f}</span>
                          <span className="right mono">{Number(r['員数']) > 1 ? <b>×{r['員数']}</b> : r['員数']}</span>
                        </button>
                      );
                    })}
                    {(mode === 'down' ? children(data, sel) : parents(data, sel)).length === 0 && <span className="muted small">{mode === 'down' ? '下位の構成はありません（部品）' : '最上位のアセンブリです'}</span>}
                  </div>
                  <p className="muted small">同じボルトなどは1つのファイルを複数か所で使う「インスタンス」として、員数で表します。</p>
                </div>
              )}
              {tab === 'attr' && (
                <div className="detail-body kv">
                  {['品番', '品名', 'CAD', '区分', '版', '状態', 'プロジェクト', '登録者', '登録日'].map((k) => (
                    <Fragment key={k}><span>{k}</span><span>{k === '登録者' ? userName(data, String(selRow[k])) : k === 'プロジェクト' ? (isCommon(selRow) ? '共通部品' : projectName(data, selRow[k]) || '—') : String(selRow[k] ?? '')}</span></Fragment>
                  ))}
                </div>
              )}
              {tab === 'hist' && (
                <div className="detail-body">
                  {sheet(data, '履歴').filter((h) => h['ファイル名'] === sel).slice().reverse().map((h, i) => (
                    <div key={i} className="hist-row"><span>{h['処理']}</span><span className="muted small">版{h['版']}・{userName(data, String(h['処理者']))}・<span className="mono">{h['日時']}</span></span></div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
