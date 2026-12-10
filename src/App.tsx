import { useEffect, useRef, useState } from 'react';
import { currentStep, flowProjectId, GUIDES } from './guide';
import { openProjectLater } from './nav';
import { CadMaster, Retention, Users, Wf } from './pages/Admin';
import Common from './pages/Common';
import Portal from './pages/Portal';
import Scrap from './pages/Scrap';
import Projects, { ProjectMembers } from './pages/Projects';
import Bom from './pages/Bom';
import Inbox from './pages/Inbox';
import Note from './pages/Note';
import Project from './pages/Project';
import Search from './pages/Search';
import Work from './pages/Work';
import { Booking, ProtoList, TestList } from './pages/FlowLists';
import { PageProps } from './pages/types';
import { DemoData, loadDemoData } from './data';
import { Icon } from './Icon';
import { canOpen, pagesOf, Persona, PersonaId, personaOf, SCENARIOS, ScenarioDef, ScenarioId } from './scenarios';

export default function App() {
  const [data, setData] = useState<DemoData | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState<{ scenario: ScenarioId; persona: PersonaId } | null>(null);

  const reload = () => {
    setError('');
    loadDemoData().then((d) => setData(d)).catch((e) => setError(String(e.message ?? e)));
  };
  useEffect(reload, []);

  const scenario = SCENARIOS.find((s) => s.id === run?.scenario);
  if (scenario && run && data) {
    return <Shell key={scenario.id} scenario={scenario} startPersona={run.persona} data={data} setData={setData} onExit={() => setRun(null)} onReset={reload} />;
  }
  return <Home data={data} error={error} onStart={(scenario, persona) => setRun({ scenario, persona })} />;
}

function Brand() {
  return (
    <span className="brand-row">
      <span className="brand">PLM<i>console</i></span>
      <span className="brand-sep" aria-hidden="true" />
      <span className="brand-dp" aria-label="DesignPilot">
        <svg className="dp-mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6Z" fill="currentColor" /></svg>
        <span>Design<b>Pilot</b></span>
      </span>
    </span>
  );
}

function Home(p: {
  data: DemoData | null; error: string; onStart: (s: ScenarioId, p: PersonaId) => void;
}) {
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
          <p className="lead">題材はバイクのフロントサスペンション。「開発フロー」では設計責任者・設計担当者・試作管理係・試験部を切り替えながら、新しい機種の開発を1サイクル通して操作します。次に押す場所が光るので、順に操作するだけで流れを体験できます。</p>
        </section>

        {p.error && <p className="error" role="alert">{p.error}</p>}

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
                <span className="mono muted">{s.steps.length ? `${GUIDES[s.id].length}手順・約${s.minutes}分` : '手順ガイドなし'}</span>
                <button type="button" className="btn primary" disabled={!p.data} onClick={() => p.onStart(s.id, s.steps.length ? s.start : freeAs)}>{s.title}を始める</button>
              </div>
            </article>
          ))}
        </section>

        <p className="muted small">2つのシナリオはデータを共有します。開発フローで作ったプロジェクトは、フリー操作でも続きを触れます。操作した内容は残りません。ページを開き直すと最初の状態に戻ります。</p>
      </main>
    </div>
  );
}

function Shell(p: { scenario: ScenarioDef; startPersona: PersonaId; data: DemoData; setData: (d: DemoData) => void; onExit: () => void; onReset: () => void }) {
  const sc = p.scenario;
  const [pid, setPid] = useState<PersonaId>(p.startPersona);
  const s: Persona = personaOf(pid);
  const [page, setPage] = useState('portal');
  const [collapsed, setCollapsed] = useState(false);
  const [msg, setMsg] = useState('');
  const [ui, setUi] = useState<Set<string>>(() => new Set());
  const mark = (e: string) => setUi((u) => (u.has(e) ? u : new Set(u).add(e)));
  const timer = useRef<number>();
  const current = pagesOf(s).find((m) => m.id === page) ?? s.menu[0];
  const me = p.data['ユーザ']?.find((u) => u['ユーザID'] === s.userId);
  const guide = currentStep(sc.id, p.data, ui);
  const mine = !!guide.step && guide.step.who === pid;

  const toast = (m: string) => { setMsg(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 3500); };
  const hl = (t: string) => (mine && guide.page === current.id && guide.target === t ? 'guide-hl' : '');
  const props: PageProps = { data: p.data, setData: p.setData, me: s, hl, toast, go: setPage, mark };
  /** 手順ガイドの画面がプロジェクトなら、流れのプロジェクトを手順のタブで開く */
  const openGuideProject = (pg: string) => {
    const id = flowProjectId(p.data);
    if (id && (pg === 'projects' || pg === 'project')) openProjectLater(id, pg === 'projects' ? guide.tab : '');
  };
  /** ユーザーを切り替える。いまの手順がそのユーザーのものなら、その画面を開く */
  const switchTo = (next: PersonaId) => {
    const np = personaOf(next);
    setPid(next);
    const want = guide.step && guide.step.who === next ? guide.page : page;
    if (guide.step && guide.step.who === next) openGuideProject(want);
    setPage(canOpen(np, want) ? want : 'portal');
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
            : current.id === 'inbox' ? <Inbox {...props} />
            : current.id === 'users' ? <Users {...props} />
            : current.id === 'wf' ? <Wf {...props} />
            : current.id === 'retention' ? <Retention {...props} />
            : current.id === 'members' ? <ProjectMembers {...props} />
            : current.id === 'projects' ? <Projects {...props} />
            : current.id === 'common' ? <Common {...props} />
            : current.id === 'purchase' ? <Common key="buy" {...props} initialView="buy" />
            : current.id === 'cadMaster' ? <CadMaster {...props} />
            : current.id === 'note' ? <Note {...props} />
            : current.id === 'project' ? <Project {...props} />
            : current.id === 'bom' ? <Bom {...props} />
            : current.id === 'protoList' ? <ProtoList {...props} />
            : current.id === 'testList' ? <TestList {...props} />
            : current.id === 'booking' ? <Booking {...props} />
            : <Placeholder title={current.label} stage={current.stage} />}
        </main>
        {guide.steps.length > 0 && <Guide guide={guide} page={current.id} persona={pid} go={(pg) => { openGuideProject(pg); setPage(pg); }} switchTo={switchTo} />}
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}

function Placeholder({ title, stage }: { title: string; stage: number }) {
  return (
    <div className="page">
      <h1>{title}</h1>
      <div className="placeholder">{stage ? `この画面はパート${'①②③④⑤'[stage - 1]}で作ります。` : 'この画面は準備中です。'}</div>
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
        <span className={`num${reached ? ' ok' : ''}`} title={reached ? '完了' : `手順 ${guide.index + 1} / ${total}`}>{reached ? '✓' : guide.index + 1}</span>
        <span className="mono muted small">/{total}</span>
      </aside>
    );
  }
  return (
    <aside className="guide" aria-label="操作ガイド">
      <div className="guide-head"><span className="eyebrow">操作ガイド</span><span className="grow" /><span className="mono muted">{reached ? '完了' : `${guide.index + 1} / ${total}`}</span>{fold}</div>
      <div className="bar"><div style={{ width: `${(Math.min(guide.index, guide.built) / guide.built) * 100}%` }} /></div>
      {reached && (
        <div className="guide-done">
          <b>おつかれさまでした。出図まで1サイクル完了です</b>
          <span>ここからはフリー操作です。上のバーでユーザーを切り替えて、ポータル・スケジュール・BOMエディター・note・試験機の予約状況など、好きな画面を自由に触ってください。最初からやり直すときは右上の「リセット」を押します。</span>
        </div>
      )}
      <ol className="guide-steps">
        {guide.steps.map((st, i) => {
          const who = personaOf(st.who);
          const tag = <span className={`who-tag who-${st.who}`}>{who.title}</span>;
          if (i < guide.index) return <li key={st.title} className="done"><span className="num">✓</span><span>{st.title}</span></li>;
          if (i === guide.index && !st.end) {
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
          if (st.end) return <li key={st.title} className={reached ? 'done' : ''}><span className="num">{reached ? '✓' : i + 1}</span><span>{st.title}<span className="muted small">（だれでも）</span></span></li>;
          return <li key={st.title}><span className="num">{i + 1}</span><span>{st.title} {tag}</span></li>;
        })}
      </ol>
    </aside>
  );
}
