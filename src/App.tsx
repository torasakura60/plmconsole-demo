import { useEffect, useRef, useState } from 'react';
import { currentStep } from './guide';
import { CadMaster, Retention, Users, Wf } from './pages/Admin';
import Common from './pages/Common';
import Portal from './pages/Portal';
import Scrap from './pages/Scrap';
import Projects, { ProjectMembers } from './pages/Projects';
import Bom from './pages/Bom';
import Inbox from './pages/Inbox';
import Note from './pages/Note';
import Project from './pages/Project';
import Request from './pages/Request';
import Search from './pages/Search';
import Work from './pages/Work';
import { PageProps } from './pages/types';
import { DemoData, downloadDemoData, loadDemoData, readDemoFile } from './data';
import { Icon } from './Icon';
import { PERSONAS, Persona, PersonaId, personaOf, SCENARIOS, ScenarioDef, ScenarioId } from './scenarios';

type Mode = 'keep' | 'reset';

export default function App() {
  const [data, setData] = useState<DemoData | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('reset');
  const [run, setRun] = useState<{ scenario: ScenarioId; persona: PersonaId } | null>(null);
  const [loadedFrom, setLoadedFrom] = useState('初期データ');

  const reload = () => {
    setError('');
    loadDemoData().then((d) => { setData(d); setLoadedFrom('初期データ'); }).catch((e) => setError(String(e.message ?? e)));
  };
  useEffect(reload, []);

  const openFile = async (file: File) => {
    try { setData(await readDemoFile(file)); setLoadedFrom(file.name); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const scenario = SCENARIOS.find((s) => s.id === run?.scenario);
  if (scenario && run && data) {
    return <Shell key={scenario.id} scenario={scenario} startPersona={run.persona} data={data} setData={setData} mode={mode} onExit={() => setRun(null)} onReset={reload} />;
  }
  return <Home data={data} error={error} mode={mode} setMode={setMode} loadedFrom={loadedFrom} onOpenFile={openFile} onStart={(scenario, persona) => setRun({ scenario, persona })} onReset={reload} />;
}

function Brand() {
  return <span className="brand">PLM<i>console</i></span>;
}

function Home(p: {
  data: DemoData | null; error: string; mode: Mode; setMode: (m: Mode) => void; loadedFrom: string;
  onOpenFile: (f: File) => void; onStart: (s: ScenarioId, p: PersonaId) => void; onReset: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [freeAs, setFreeAs] = useState<PersonaId>('designer');
  return (
    <div className="home">
      <header className="topbar">
        <Brand /><span className="chip">操作デモ</span>
        <span className="grow" />
        <span className="muted-on-dark">表示されるデータはすべて架空のサンプルです</span>
      </header>
      <main className="home-main">
        <section className="hero">
          <p className="eyebrow">CADデータ管理の操作デモ</p>
          <h1>プロジェクトの立ち上げから出図まで、ブラウザで操作して確かめる</h1>
          <p className="lead">題材はバイクのフロントサスペンション。「開発フロー」では設計責任者・設計担当者・購買・試験の担当を切り替えながら、新しい機種の開発を1サイクル通して操作します。次に押す場所が光るので、順に操作するだけで流れを体験できます。</p>
        </section>

        <section className="keep-panel" aria-label="操作内容の扱い">
          <div className="keep-row">
            <div className="keep-text">
              <b>操作した内容</b>
              <span>{p.mode === 'keep' ? '画面の右上から、操作後のデータをExcelでダウンロードできます。次回はそのExcelを読み込んで続きから操作できます。' : 'シナリオを選び直すか「リセット」を押すと、最初の状態に戻ります。'}</span>
            </div>
            <div className="toggle" role="radiogroup" aria-label="操作した内容">
              <button type="button" role="radio" aria-checked={p.mode === 'reset'} className={p.mode === 'reset' ? 'on' : ''} onClick={() => p.setMode('reset')}>初期状態に戻す</button>
              <button type="button" role="radio" aria-checked={p.mode === 'keep'} className={p.mode === 'keep' ? 'on' : ''} onClick={() => p.setMode('keep')}>Excelで残す</button>
            </div>
          </div>
          {p.mode === 'keep' && (
            <div className="keep-row sub">
              <span className="muted">いま使っているデータ：<b>{p.loadedFrom}</b></span>
              <span className="grow" />
              <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onOpenFile(f); e.target.value = ''; }} />
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>保存したExcelを読み込む</button>
              <button type="button" className="btn ghost" onClick={p.onReset}>初期データに戻す</button>
            </div>
          )}
          {p.error && <p className="error" role="alert">{p.error}</p>}
        </section>

        <section className="cards">
          {SCENARIOS.map((s) => (
            <article key={s.id} className={`card scen-${s.id}`}>
              <div className="card-head">
                <span className="role-icon"><Icon name={s.id === 'flow' ? 'route' : 'cube'} size={24} /></span>
                <div>
                  <h2>{s.title}</h2>
                  <span className="muted">{s.lead}</span>
                </div>
              </div>
              {s.steps.length > 0 ? (
                <ol className="steps flow-steps">{s.steps.map((t) => <li key={t.text}><span>{t.text}</span><span className={`who-tag who-${t.who}`}>{personaOf(t.who).title}</span></li>)}</ol>
              ) : (
                <div className="persona-pick" role="radiogroup" aria-label="操作するユーザー">
                  {s.personas.map((id) => { const pp = personaOf(id); return (
                    <label key={id} className={`persona-opt${freeAs === id ? ' on' : ''}`}>
                      <input type="radio" name="free-as" checked={freeAs === id} onChange={() => setFreeAs(id)} />
                      <b>{pp.title}</b><span className="muted small">{pp.person}（{pp.dept}）</span>
                    </label>
                  ); })}
                  <p className="muted small">始めたあとも、上のバーでユーザーを切り替えられます。</p>
                </div>
              )}
              <div className="card-foot">
                <span className="mono muted">{s.steps.length ? `${s.steps.length}ステップ・約${s.minutes}分` : '手順ガイドなし'}</span>
                <button type="button" className="btn primary" disabled={!p.data} onClick={() => p.onStart(s.id, s.steps.length ? s.start : freeAs)}>{s.title}を始める</button>
              </div>
            </article>
          ))}
        </section>

        <p className="muted small">2つのシナリオはデータを共有します。開発フローで作ったプロジェクトは、フリー操作でも続きを触れます。</p>
      </main>
    </div>
  );
}

function Shell(p: { scenario: ScenarioDef; startPersona: PersonaId; data: DemoData; setData: (d: DemoData) => void; mode: Mode; onExit: () => void; onReset: () => void }) {
  const sc = p.scenario;
  const [pid, setPid] = useState<PersonaId>(p.startPersona);
  const s: Persona = personaOf(pid);
  const [page, setPage] = useState('portal');
  const [collapsed, setCollapsed] = useState(false);
  const [msg, setMsg] = useState('');
  const [ui, setUi] = useState<Set<string>>(() => new Set());
  const mark = (e: string) => setUi((u) => (u.has(e) ? u : new Set(u).add(e)));
  const timer = useRef<number>();
  const current = s.menu.find((m) => m.id === page) ?? s.menu[0];
  const me = p.data['ユーザ']?.find((u) => u['ユーザID'] === s.userId);
  const guide = currentStep(sc.id, p.data, ui);
  const mine = !!guide.step && guide.step.who === pid;

  const toast = (m: string) => { setMsg(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 3500); };
  const hl = (t: string) => (mine && guide.page === current.id && guide.target === t ? 'guide-hl' : '');
  const props: PageProps = { data: p.data, setData: p.setData, me: s, hl, toast, go: setPage, mark };
  /** ユーザーを切り替える。いまの手順がそのユーザーのものなら、その画面を開く */
  const switchTo = (next: PersonaId) => {
    const np = personaOf(next);
    setPid(next);
    const want = guide.step && guide.step.who === next ? guide.page : page;
    setPage(np.menu.some((m) => m.id === want) ? want : 'portal');
    toast(`${np.person}（${np.title}）に切り替えました`);
  };

  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <span className={`chip scen-chip-${sc.id}`}>{sc.title}</span>
        <span className="crumb">{current.label}</span>
        <span className="grow" />
        <label className="who persona-switch">
          <span className="avatar">{s.person[0]}</span>
          <span className="sr-only">操作するユーザー</span>
          <select className="input sm dark" aria-label="操作するユーザー" value={pid} onChange={(e) => switchTo(e.target.value as PersonaId)}>
            {sc.personas.map((id) => { const pp = personaOf(id); return <option key={id} value={id}>{pp.person}（{pp.title}）</option>; })}
          </select>
          <span className="muted-on-dark">{me?.['部門'] ?? s.dept}</span>
        </label>
        {p.mode === 'keep' && (
          <button type="button" className="btn dark" onClick={() => downloadDemoData(p.data)}><Icon name="download" size={16} />Excelでダウンロード</button>
        )}
        <button type="button" className="btn dark" onClick={p.onExit}>シナリオを変える</button>
        <button type="button" className="btn dark" onClick={() => { p.onReset(); setPage('portal'); setUi(new Set()); setPid(p.startPersona); }}><Icon name="reset" size={16} />リセット</button>
      </header>
      <div className="body">
        <nav className={`side${collapsed ? ' collapsed' : ''}`} aria-label="メニュー">
          <button type="button" className="side-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'メニューを開く' : 'メニューをアイコンだけにする'} aria-expanded={!collapsed}>
            <Icon name={collapsed ? 'menu' : 'chevron'} />
            <span className="label">メニューをたたむ</span>
          </button>
          {s.menu.map((m) => (
            <button type="button" key={m.id} className={`side-item${m.id === current.id ? ' active' : ''}${mine && guide.page === m.id && m.id !== current.id ? ' guide-hl' : ''}`} onClick={() => setPage(m.id)} title={collapsed ? m.label : undefined} aria-current={m.id === current.id ? 'page' : undefined}>
              <Icon name={m.icon} />
              <span className="label">{m.label}</span>
            </button>
          ))}
        </nav>
        <main className="content" key={pid}>
          {current.id === 'portal' ? <Portal {...props} />
            : current.id === 'scrap' ? <Scrap {...props} />
            : current.id === 'work' ? <Work {...props} />
            : current.id === 'search' ? <Search {...props} />
            : current.id === 'request' ? <Request {...props} />
            : current.id === 'inbox' ? <Inbox {...props} />
            : current.id === 'users' ? <Users {...props} />
            : current.id === 'wf' ? <Wf {...props} />
            : current.id === 'retention' ? <Retention {...props} />
            : current.id === 'members' ? <ProjectMembers {...props} />
            : current.id === 'projects' ? <Projects {...props} />
            : current.id === 'common' ? <Common {...props} />
            : current.id === 'cadMaster' ? <CadMaster {...props} />
            : current.id === 'note' ? <Note {...props} />
            : current.id === 'project' ? <Project {...props} />
            : current.id === 'bom' ? <Bom {...props} />
            : <Placeholder title={current.label} stage={current.stage} />}
        </main>
        {guide.steps.length > 0 && <Guide guide={guide} page={current.id} persona={pid} go={setPage} switchTo={switchTo} />}
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}

function Placeholder({ title, stage }: { title: string; stage: number }) {
  return (
    <div className="page">
      <h1>{title}</h1>
      <div className="placeholder">この画面は段階{stage}で作ります。</div>
    </div>
  );
}

function Guide({ guide, page, persona, go, switchTo }: { guide: ReturnType<typeof currentStep>; page: string; persona: PersonaId; go: (p: string) => void; switchTo: (p: PersonaId) => void }) {
  const total = guide.steps.length;
  // 細くたたんで、作業する画面を広く使えるようにする
  const [folded, setFolded] = useState(false);
  const reached = guide.index >= guide.built;
  const fold = <button type="button" className="icon-btn guide-fold" aria-expanded={!folded} aria-label={folded ? '操作ガイドを開く' : '操作ガイドをたたむ'} title={folded ? '操作ガイドを開く' : '操作ガイドをたたむ'} onClick={() => setFolded(!folded)}>{folded ? '«' : '»'}</button>;
  if (folded) {
    return (
      <aside className="guide folded" aria-label="操作ガイド（たたんだ状態）">
        {fold}
        <button type="button" className="guide-vert" onClick={() => setFolded(false)}>操作ガイド</button>
        <span className={`num${reached ? ' ok' : ''}`} title={reached ? 'ここまで完了' : `手順 ${guide.index + 1} / ${total}`}>{reached ? '✓' : guide.index + 1}</span>
        <span className="mono muted small">/{total}</span>
      </aside>
    );
  }
  return (
    <aside className="guide" aria-label="操作ガイド">
      <div className="guide-head"><span className="eyebrow">操作ガイド</span><span className="grow" /><span className="mono muted">{reached ? `${guide.built}まで完了` : `${guide.index + 1} / ${total}`}</span>{fold}</div>
      <div className="bar"><div style={{ width: `${(guide.index / total) * 100}%` }} /></div>
      {reached && (
        <div className="guide-done">
          <b>手順{guide.built}まで完了しました</b>
          <span>手順{guide.built + 1}「{guide.steps[guide.built]?.title}」から先は、まだ作っている途中です（次のパートで追加します）。今は手順{guide.built + 1}へ進めないので、上のバーでユーザーを切り替えて、ここまでの画面を自由に触ってください。</span>
        </div>
      )}
      <ol className="guide-steps">
        {guide.steps.map((st, i) => {
          const who = personaOf(st.who);
          const tag = <span className={`who-tag who-${st.who}`}>{who.title}</span>;
          if (i < guide.index) return <li key={st.title} className="done"><span className="num">✓</span><span>{st.title}</span></li>;
          if (i === guide.index && !st.later) {
            return (
              <li key={st.title} className="now">
                <span className="num">{i + 1}</span>
                <span className="now-body">
                  <b>{st.title}</b>
                  <span>{tag} {who.person}が操作します</span>
                  {st.who !== persona ? (
                    <button type="button" className="btn sm primary guide-hl" onClick={() => switchTo(st.who)}>{who.person}（{who.title}）に切り替える</button>
                  ) : (
                    <>
                      <span>{st.hint}</span>
                      {page !== guide.page && <button type="button" className="btn sm primary" onClick={() => go(guide.page)}>この操作の画面へ</button>}
                    </>
                  )}
                </span>
              </li>
            );
          }
          if (st.later && i === guide.built) {
            // 作っていない手順の先頭：ここで止まることがわかるように区切る
            return <li key={st.title} className="later later-first"><span className="num">{i + 1}</span><span>{st.title} {tag}<span className="tag warn">準備中</span><span className="muted small">ここから先は次のパートで作ります</span></span></li>;
          }
          return <li key={st.title} className={st.later ? 'later' : ''}><span className="num">{i + 1}</span><span>{st.title} {tag}{st.later ? <span className="tag warn">準備中</span> : null}</span></li>;
        })}
      </ol>
    </aside>
  );
}
