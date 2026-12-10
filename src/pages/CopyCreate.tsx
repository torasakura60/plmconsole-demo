// 似たプロジェクトからの新規作成（設計書 v1.1 §11.7）
// 検索 → 2〜3件を比較 → コピー元を選ぶ → コピーするnoteを選ぶ → 新しいプロジェクトの項目を入力 → 作成
import { Fragment, useMemo, useState } from 'react';
import { copyPlan, copyProject, CopyForm, CERTS, DESTS, emptyQuery, hasReleased, KINDS, Query, searchProjects, SpecItem, specItems, specOf, specText, SpecValue } from '../copy';
import { noteAccess, sheet, templateBars, templateNames, userName } from '../store';
import { PageProps } from './types';

type Step = 'search' | 'compare' | 'notes' | 'form';
const STEPS: { id: Step; label: string }[] = [
  { id: 'search', label: '検索' }, { id: 'compare', label: '比較' }, { id: 'notes', label: 'コピーする内容' }, { id: 'form', label: '新しいプロジェクト' },
];
/** 一覧に並べるスペック（全部は比較の画面で見る） */
const LIST_SPECS = ['形式', 'インナーチューブ径', '調整機構', '伸び側 減衰力'];
const CREATE_SECONDS = 2;

const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
const join = (v: unknown) => String(v ?? '').split('|').filter(Boolean).join('・') || '—';

/** 手順ガイドがコピー元に勧めるプロジェクト（機種） */
const GUIDE_SRC = 'FS-800R';
export default function CopyCreate(props: PageProps & { onClose: (id?: string) => void; onBack: () => void }) {
  const { data, setData, me, toast, onClose, onBack, hl } = props;
  const [step, setStep] = useState<Step>('search');
  const [q, setQ] = useState<Query>(() => emptyQuery());
  const [specOpen, setSpecOpen] = useState(true);
  const [cmp, setCmp] = useState<string[]>([]);
  const [srcId, setSrcId] = useState('');
  const [noteIds, setNoteIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const items = specItems(data, q.製品分類);
  const hits = useMemo(() => searchProjects(data, q), [data, q]);
  const makers = [...new Set(sheet(data, 'プロジェクト').filter((p) => p['製品分類'] === q.製品分類).map((p) => String(p['メーカー'] ?? '')).filter(Boolean))];
  const cats = [...new Set(sheet(data, 'スペック項目').map((r) => String(r['製品分類'])))];
  const tpls = templateNames(data);
  const pjOf = (id: string) => sheet(data, 'プロジェクト').find((p) => p['プロジェクトID'] === id);
  const src = srcId ? pjOf(srcId) : undefined;
  const srcNotes = sheet(data, 'ノート').filter((n) => n['プロジェクト'] === srcId && Number(n['アーカイブ']) !== 1);
  const chosenNotes = noteIds ?? srcNotes.map((n) => String(n['ページID']));

  // 新しいプロジェクトの項目（コピー元から引き継いで書き換える）
  const [f, setF] = useState<CopyForm | null>(null);
  const [specs, setSpecs] = useState<Record<string, SpecValue>>({});
  const endOf = (tpl: string, start: string) => templateBars(data, tpl, start).reduce((m, x) => (x.終了日 > m ? x.終了日 : m), start);
  const choose = (id: string) => {
    const p = pjOf(id)!;
    setSrcId(id); setNoteIds(null);
    const tpl = String(p['雛形'] ?? '') || '中型';
    setF({ 機種: 'FS-750', コード: 'FS750', プロジェクト名: 'FS-750 フロントサスペンション開発', 開始: '2027-01-06', 終了: endOf(tpl, '2027-01-06'), 雛形: tpl, 向け先: String(p['向け先'] ?? ''), メーカー: String(p['メーカー'] ?? ''), 開発区分: '派生', 認証: String(p['認証'] ?? '') });
    setSpecs(specOf(data, id));
    setStep('notes');
  };
  const plan = src && f ? copyPlan(data, srcId, f.コード) : null;
  const ebomRows = src ? sheet(data, 'EBOM').filter((e) => e['製品'] === src['TOPアセンブリ']) : [];
  const formOk = !!f && f.機種 && f.コード && f.プロジェクト名 && f.開始 && f.終了 && f.開始 <= f.終了 && plan && plan.clash.length === 0;

  const setSpecCond = (item: string, c: Query['spec'][string]) => setQ({ ...q, spec: { ...q.spec, [item]: c } });
  const condCount = Object.values(q.spec).filter((c) => c.min || c.max || c.pick?.length).length + q.向け先.length + q.認証.length + [q.text, q.メーカー, q.開発区分, q.雛形].filter(Boolean).length + (q.onlyReleased ? 1 : 0);

  const create = () => {
    if (!src || !f) return;
    setBusy(true);
    window.setTimeout(() => {
      const r = copyProject(data, srcId, f, chosenNotes, specs, me.userId);
      setData(r.data);
      toast(`「${src['機種']}」の出図版をコピーして「${f.プロジェクト名}」を作りました（CAD ${r.files}件を新しい品番で登録・note ${chosenNotes.length}件）。あなたが管理者です`);
      onClose(r.id);
    }, CREATE_SECONDS * 1000);
  };

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="cp-title">
      <div className="modal huge copy-modal">
        <div className="modal-head">
          <h2 id="cp-title">既存プロジェクトから作る</h2>
          <ol className="cp-steps">
            {STEPS.map((s, i) => {
              const idx = STEPS.findIndex((x) => x.id === step);
              return <li key={s.id} className={i === idx ? 'now' : i < idx ? 'done' : ''}><span className="no">{i + 1}</span>{s.label}</li>;
            })}
          </ol>
        </div>

        {step === 'search' && (
          <div className="modal-body cp-search">
            <aside className="cp-filter" aria-label="検索の条件">
              <div className="field"><label htmlFor="cp-text">プロジェクト名・機種・コード</label><input id="cp-text" className="input" value={q.text} placeholder="例：FS-800" onChange={(e) => setQ({ ...q, text: e.target.value })} /></div>
              <div className="field"><label htmlFor="cp-cat">製品の分類</label>
                <select id="cp-cat" className="input" value={q.製品分類} onChange={(e) => setQ({ ...emptyQuery(e.target.value), text: q.text })}>{cats.map((c) => <option key={c}>{c}</option>)}</select>
              </div>
              <div className="field"><span className="lbl">向け先（すべて含む）</span>
                <div className="chips">{DESTS.map((x) => <button key={x} type="button" className={`chip-btn${q.向け先.includes(x) ? ' on' : ''}`} aria-pressed={q.向け先.includes(x)} onClick={() => setQ({ ...q, 向け先: toggle(q.向け先, x) })}>{x}</button>)}</div>
              </div>
              <div className="form-grid">
                <div className="field"><label htmlFor="cp-maker">メーカー</label>
                  <select id="cp-maker" className="input" value={q.メーカー} onChange={(e) => setQ({ ...q, メーカー: e.target.value })}><option value="">すべて</option>{makers.map((m) => <option key={m}>{m}</option>)}</select>
                </div>
                <div className="field"><label htmlFor="cp-kind">開発区分</label>
                  <select id="cp-kind" className="input" value={q.開発区分} onChange={(e) => setQ({ ...q, 開発区分: e.target.value })}><option value="">すべて</option>{KINDS.map((m) => <option key={m}>{m}</option>)}</select>
                </div>
                <div className="field"><label htmlFor="cp-tpl">雛形</label>
                  <select id="cp-tpl" className="input" value={q.雛形} onChange={(e) => setQ({ ...q, 雛形: e.target.value })}><option value="">すべて</option>{tpls.map((m) => <option key={m}>{m}</option>)}</select>
                </div>
                <div className="field"><span className="lbl">認証・規格</span>
                  <div className="chips">{CERTS.map((x) => <button key={x} type="button" className={`chip-btn${q.認証.includes(x) ? ' on' : ''}`} aria-pressed={q.認証.includes(x)} onClick={() => setQ({ ...q, 認証: toggle(q.認証, x) })}>{x}</button>)}</div>
                </div>
              </div>
              <label className="inline"><input type="checkbox" checked={q.onlyReleased} onChange={(e) => setQ({ ...q, onlyReleased: e.target.checked })} />出図版があるものだけ</label>
              <button type="button" className="cp-spec-head" aria-expanded={specOpen} onClick={() => setSpecOpen(!specOpen)}>{specOpen ? '▾' : '▸'} スペックで絞る<span className="muted small">（数値は範囲、減衰力は最弱〜最強の幅で重なるもの）</span></button>
              {specOpen && (
                <div className="cp-spec">
                  {items.map((it) => <SpecCondField key={it.項目} it={it} c={q.spec[it.項目] ?? {}} set={(c) => setSpecCond(it.項目, c)} />)}
                </div>
              )}
              {condCount > 0 && <button type="button" className="btn sm ghost" onClick={() => setQ(emptyQuery(q.製品分類))}>条件をクリア</button>}
            </aside>
            <section className="cp-results" aria-label="検索の結果">
              <div className="panel-head"><b>見つかったプロジェクト</b><span className="muted small">{hits.length}件・比べたいものに印を付けます（3件まで）</span><span className="grow" />
                <button type="button" className="btn sm primary" disabled={cmp.length < 2} onClick={() => setStep('compare')}>選んだ{cmp.length}件を比べる</button>
              </div>
              <div className="table-wrap">
                <table className="cp-table">
                  <thead><tr><th aria-label="比べる" /><th>プロジェクト</th><th>向け先</th><th>メーカー</th><th>区分</th><th>出図版</th>{LIST_SPECS.filter((s) => items.some((it) => it.項目 === s)).map((s) => <th key={s}>{s}</th>)}<th /></tr></thead>
                  <tbody>
                    {hits.length === 0 && <tr><td colSpan={12} className="muted empty">条件に合うプロジェクトはありません。条件をゆるめてください。</td></tr>}
                    {hits.map((p) => {
                      const id = String(p['プロジェクトID']);
                      const sv = specOf(data, id);
                      const ok = hasReleased(p);
                      return (
                        <tr key={id} className={cmp.includes(id) ? 'sel' : ''}>
                          <td><input type="checkbox" aria-label={`${p['機種']}を比べる`} checked={cmp.includes(id)} disabled={!cmp.includes(id) && cmp.length >= 3} onChange={() => setCmp(toggle(cmp, id))} /></td>
                          <td><b>{p['機種']}</b><div className="muted small ellipsis">{p['プロジェクト名']}</div></td>
                          <td>{join(p['向け先'])}</td><td className="small">{p['メーカー'] || '—'}</td><td>{p['開発区分'] || '—'}</td>
                          <td>{ok ? <span className="status st-承認済">版{p['出図版']}</span> : <span className="muted small" title={String(p['備考'] || 'まだ出図していません')}>なし</span>}</td>
                          {LIST_SPECS.filter((s) => items.some((it) => it.項目 === s)).map((s) => <td key={s} className="small">{specText(items.find((it) => it.項目 === s)!, sv[s])}</td>)}
                          <td><button type="button" className={`btn sm ${p['機種'] === GUIDE_SRC ? hl('pj-new') : ''}`} disabled={!ok} title={ok ? undefined : String(p['備考'] || '出図版がないプロジェクトはコピー元にできません')} onClick={() => choose(id)}>コピー元にする</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted small">出図版がないプロジェクトは、検索には出ますがコピー元にはできません。</p>
            </section>
          </div>
        )}

        {step === 'compare' && (
          <div className="modal-body">
            <p className="muted small">違う値に色を付けています。コピー元にするプロジェクトの「コピー元にする」を押します。</p>
            <div className="table-wrap">
              <table className="cp-compare">
                <thead>
                  <tr><th>項目</th>{cmp.map((id) => { const p = pjOf(id)!; return <th key={id}><b>{p['機種']}</b><div className="muted small">{p['プロジェクト名']}</div></th>; })}</tr>
                </thead>
                <tbody>
                  {(['向け先', 'メーカー', '開発区分', '認証', '雛形', '出図版'] as const).map((k) => {
                    const vals = cmp.map((id) => (k === '出図版' ? (hasReleased(pjOf(id)!) ? `版${pjOf(id)!['出図版']}` : 'なし') : join(pjOf(id)![k])));
                    return <tr key={k} className={new Set(vals).size > 1 ? 'diff' : ''}><th>{k}</th>{vals.map((v, i) => <td key={i}>{v}</td>)}</tr>;
                  })}
                  {items.map((it) => {
                    const vals = cmp.map((id) => specText(it, specOf(data, id)[it.項目]));
                    return <tr key={it.項目} className={new Set(vals).size > 1 ? 'diff' : ''}><th>{it.項目}</th>{vals.map((v, i) => <td key={i} className="mono small">{v}</td>)}</tr>;
                  })}
                  <tr><th /> {cmp.map((id) => { const ok = hasReleased(pjOf(id)!); return <td key={id}><button type="button" className={`btn sm primary ${pjOf(id)?.['機種'] === GUIDE_SRC ? hl('pj-new') : ''}`} disabled={!ok} title={ok ? undefined : '出図版がないためコピー元にできません'} onClick={() => choose(id)}>コピー元にする</button></td>; })}</tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {step === 'notes' && src && f && plan && (
          <div className="modal-body">
            <div className="cp-src"><span className="muted small">コピー元</span><b>{src['機種']}</b><span>{src['プロジェクト名']}</span><span className="status st-承認済">出図版 版{src['出図版']}</span></div>
            <div className="cp-two">
              <section>
                <b className="small">コピーするもの</b>
                <ul className="cp-what">
                  <li><b>CADデータ</b>：出図版の {plan.files.length}ファイルを、新しい品番の別ファイルにします（版1）。共通部品 {plan.common}点は品番を変えずに参照します</li>
                  <li><b>EBOM</b>：出図版の {ebomRows.length}行を、新しい品番に置き換えて版1にします（手で足した品目 {ebomRows.filter((e) => e['出所'] === '手動').length}行も引き継ぎます）</li>
                  <li><b>スペックの値</b>：引き継いで、次の画面で書き換えます</li>
                  <li><b>雛形</b>（{src['雛形']}）・<b>ドキュメントのフォルダ</b>・<b>メンバー</b>（{String(src['メンバー'] ?? '').split(',').filter((m) => !m.endsWith(':管理者')).map((m) => userName(data, m.split(':')[0])).join('・')}）</li>
                </ul>
                <b className="small">コピーしないもの</b>
                <p className="muted small">カンバンの進み具合、試作・試験の記録、スクラップ</p>
              </section>
              <section>
                <b className="small">コピーするnote（{chosenNotes.length} / {srcNotes.length}）</b>
                <div className="cp-notes">
                  {srcNotes.length === 0 && <p className="muted small">このプロジェクトにはnoteがありません。</p>}
                  {srcNotes.map((n) => {
                    const nid = String(n['ページID']);
                    const can = noteAccess(n, me.userId) || n['作成者'] === me.userId;
                    return (
                      <label key={nid} className="member-row">
                        <input type="checkbox" checked={chosenNotes.includes(nid)} onChange={() => setNoteIds(toggle(chosenNotes, nid))} />
                        <span>{n['タイトル']}<span className="muted small">・{userName(data, String(n['作成者']))}・{String(n['更新日時']).slice(0, 10)}{can ? '' : '（参照のみ）'}</span></span>
                      </label>
                    );
                  })}
                </div>
              </section>
            </div>
            <p className="muted small">コピーはPLM<i>console</i>の中で行います。コピー元の出図版には触りません。新しい品番のファイルは、設計者が必要なときにあとから自分でダウンロード（チェックアウト）します。</p>
          </div>
        )}

        {step === 'form' && src && f && plan && (
          <div className="modal-body">
            <div className="form-grid">
              <Field label="機種" v={f.機種} set={(v) => setF({ ...f, 機種: v })} />
              <Field label="コード（新しい品番・ファイル名の頭になります）" v={f.コード} set={(v) => setF({ ...f, コード: v.toUpperCase() })} />
              <div className="span2"><Field label="プロジェクト名" v={f.プロジェクト名} set={(v) => setF({ ...f, プロジェクト名: v })} /></div>
              <Field label="開始日" type="date" v={f.開始} set={(v) => setF({ ...f, 開始: v, 終了: f.雛形 ? endOf(f.雛形, v) : f.終了 })} />
              <Field label="終了日" type="date" v={f.終了} set={(v) => setF({ ...f, 終了: v })} />
              <div className="field"><span className="lbl">向け先</span>
                <div className="chips">{DESTS.map((x) => { const on = f.向け先.split('|').includes(x); return <button key={x} type="button" className={`chip-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setF({ ...f, 向け先: toggle(f.向け先.split('|').filter(Boolean), x).join('|') })}>{x}</button>; })}</div>
              </div>
              <div className="field"><label htmlFor="cpf-kind">開発区分</label><select id="cpf-kind" className="input" value={f.開発区分} onChange={(e) => setF({ ...f, 開発区分: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
              <Field label="メーカー" v={f.メーカー} set={(v) => setF({ ...f, メーカー: v })} />
              <div className="field"><span className="lbl">認証・規格</span>
                <div className="chips">{CERTS.map((x) => { const on = f.認証.split('|').includes(x); return <button key={x} type="button" className={`chip-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setF({ ...f, 認証: toggle(f.認証.split('|').filter(Boolean), x).join('|') })}>{x}</button>; })}</div>
              </div>
            </div>
            <b className="small">新しい品番（自動採番：コピー元のコード「{src['コード']}」を「{f.コード || '？'}」に置き換えます）</b>
            {plan.clash.length > 0 && <p className="warn small">{f.コード === src['コード'] ? 'コピー元と違うコードにしてください。' : `同じ名前のファイルがすでに${plan.clash.length}件あります（例：${plan.clash[0]}）。別のコードにしてください。`}</p>}
            <div className="table-wrap cp-numbers">
              <table>
                <thead><tr><th>品名</th><th>コピー元</th><th>新しい品番</th><th>新しいファイル名</th></tr></thead>
                <tbody>{plan.files.slice(0, 6).map((x) => <tr key={x.from}><td>{x.品名}</td><td className="mono small">{x.品番}</td><td className="mono">{x.新品番}</td><td className="mono small ellipsis">{x.to}</td></tr>)}</tbody>
              </table>
              <p className="muted small">ほか {plan.files.length - Math.min(6, plan.files.length)}ファイル。共通部品 {plan.common}点はそのまま参照します。</p>
            </div>
            <b className="small">スペック（コピー元の値を引き継いでいます。変えたいところを書き換えます）</b>
            <div className="cp-spec-edit">
              {items.map((it) => (
                <Fragment key={it.項目}>
                  <span className={`k${(specs[it.項目]?.値 ?? '') !== (specOf(data, srcId)[it.項目]?.値 ?? '') || (specs[it.項目]?.値2 ?? '') !== (specOf(data, srcId)[it.項目]?.値2 ?? '') ? ' changed' : ''}`}>{it.項目}{it.単位 && <span className="muted small">（{it.単位}）</span>}</span>
                  <SpecInput it={it} v={specs[it.項目] ?? { 値: '', 値2: '' }} set={(v) => setSpecs({ ...specs, [it.項目]: v })} />
                </Fragment>
              ))}
            </div>
          </div>
        )}

        <div className="modal-foot">
          <button type="button" className="btn" onClick={() => onClose()}>キャンセル</button>
          <span className="grow" />
          {step === 'search' && <button type="button" className="btn" onClick={onBack}>← 作り方を選び直す</button>}
          {step === 'compare' && <button type="button" className="btn" onClick={() => setStep('search')}>← 検索に戻る</button>}
          {step === 'notes' && <><button type="button" className="btn" onClick={() => setStep('search')}>← コピー元を選び直す</button><button type="button" className={`btn primary ${hl('pj-new')}`} onClick={() => setStep('form')}>次へ</button></>}
          {step === 'form' && <><button type="button" className="btn" onClick={() => setStep('notes')}>← 戻る</button><button type="button" className={`btn primary ${hl('pj-new')}`} disabled={!formOk || busy} onClick={create}>コピーして作成</button></>}
        </div>
      </div>
      {busy && f && src && (
        <div className="loading-back" role="alertdialog" aria-modal="true" aria-busy="true" aria-labelledby="copying-title">
          <div className="loading-box">
            <span className="spinner" aria-hidden="true" />
            <b id="copying-title">プロジェクトをコピーして作成中…</b>
            <span className="muted small">{src['機種']} の出図版から、CAD {plan?.files.length}ファイルを新しい品番で登録し、EBOM・note・スケジュールを用意しています</span>
            <div className="bar"><div className="fill-anim" style={{ animationDuration: `${CREATE_SECONDS}s` }} /></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, v, set, type = 'text' }: { label: string; v: string; set: (v: string) => void; type?: string }) {
  const id = `cpf-${label.slice(0, 6)}`;
  return <div className="field"><label htmlFor={id}>{label}</label><input id={id} className="input" type={type} value={v} onChange={(e) => set(e.target.value)} /></div>;
}

function SpecCondField({ it, c, set }: { it: SpecItem; c: Query['spec'][string]; set: (c: Query['spec'][string]) => void }) {
  if (it.種類 === '選択' || it.種類 === '複数') {
    return (
      <div className="cp-cond"><span className="k">{it.項目}</span>
        <div className="chips">{it.選択肢.map((x) => <button key={x} type="button" className={`chip-btn${c.pick?.includes(x) ? ' on' : ''}`} aria-pressed={!!c.pick?.includes(x)} onClick={() => set({ ...c, pick: toggle(c.pick ?? [], x) })}>{x}</button>)}</div>
      </div>
    );
  }
  return (
    <div className="cp-cond"><span className="k">{it.項目}{it.単位 && <span className="muted small">（{it.単位}）</span>}</span>
      <span className="range">
        <input className="input sm" inputMode="decimal" aria-label={`${it.項目} 下限`} placeholder="下限" value={c.min ?? ''} onChange={(e) => set({ ...c, min: e.target.value })} />〜
        <input className="input sm" inputMode="decimal" aria-label={`${it.項目} 上限`} placeholder="上限" value={c.max ?? ''} onChange={(e) => set({ ...c, max: e.target.value })} />
      </span>
    </div>
  );
}

function SpecInput({ it, v, set }: { it: SpecItem; v: SpecValue; set: (v: SpecValue) => void }) {
  if (it.種類 === '選択') return <select className="input sm" aria-label={it.項目} value={v.値} onChange={(e) => set({ ...v, 値: e.target.value })}><option value="">—</option>{it.選択肢.map((x) => <option key={x}>{x}</option>)}</select>;
  if (it.種類 === '複数') {
    const have = v.値.split('|').filter(Boolean);
    return <div className="chips">{it.選択肢.map((x) => <button key={x} type="button" className={`chip-btn${have.includes(x) ? ' on' : ''}`} aria-pressed={have.includes(x)} onClick={() => set({ ...v, 値: toggle(have, x).join('|') })}>{x}</button>)}</div>;
  }
  if (it.種類 === '範囲') return <span className="range"><input className="input sm" aria-label={`${it.項目} 最弱`} value={v.値} onChange={(e) => set({ ...v, 値: e.target.value })} />〜<input className="input sm" aria-label={`${it.項目} 最強`} value={v.値2} onChange={(e) => set({ ...v, 値2: e.target.value })} /></span>;
  return <input className="input sm" aria-label={it.項目} value={v.値} onChange={(e) => set({ ...v, 値: e.target.value })} />;
}

