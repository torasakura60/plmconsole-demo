import { useEffect, useRef, useState } from 'react';
import { currentStep } from './guide';
import { CadMaster, Retention, Users, Wf } from './pages/Admin';
import Common from './pages/Common';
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
import { RoleId, SCENARIOS, Scenario } from './scenarios';

type Mode = 'keep' | 'reset';

export default function App() {
  const [data, setData] = useState<DemoData | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('reset');
  const [role, setRole] = useState<RoleId | null>(null);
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

  const scenario = SCENARIOS.find((s) => s.id === role);
  if (scenario && data) {
    return <Shell scenario={scenario} data={data} setData={setData} mode={mode} onExit={() => setRole(null)} onReset={reload} />;
  }
  return <Home data={data} error={error} mode={mode} setMode={setMode} loadedFrom={loadedFrom} onOpenFile={openFile} onStart={setRole} onReset={reload} />;
}

function Brand() {
  return <span className="brand">PLM<i>console</i></span>;
}

function Home(p: {
  data: DemoData | null; error: string; mode: Mode; setMode: (m: Mode) => void; loadedFrom: string;
  onOpenFile: (f: File) => void; onStart: (r: RoleId) => void; onReset: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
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
          <h1>CADデータの登録から承認まで、ブラウザで操作して確かめる</h1>
          <p className="lead">立場を選ぶと、その役割の画面と手順ガイドが開きます。題材はバイクのフロントサスペンション（198ファイル）。次に押す場所が光るので、順に操作するだけで一連の流れを体験できます。</p>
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
            <article key={s.id} className={`card role-${s.id}`}>
              <div className="card-head">
                <span className="role-icon"><Icon name={s.id === 'designer' ? 'cube' : s.id === 'user' ? 'pen' : s.id === 'approver' ? 'check' : 'gear'} size={24} /></span>
                <div>
                  <h2>{s.title}</h2>
                  <span className="muted">{s.person}（{s.dept}）として操作</span>
                </div>
              </div>
              <ol className="steps">{s.steps.map((t) => <li key={t}>{t}</li>)}</ol>
              <div className="card-foot">
                <span className="mono muted">{s.steps.length}ステップ・約{s.minutes}分</span>
                <button type="button" className="btn primary" disabled={!p.data} onClick={() => p.onStart(s.id)}>このシナリオで始める</button>
              </div>
            </article>
          ))}
        </section>

        <p className="muted small">4つのシナリオはデータを共有します。一般ユーザーで出した承認依頼や共通部品の依頼は、承認者のシナリオに届きます。</p>
      </main>
    </div>
  );
}

function Shell(p: { scenario: Scenario; data: DemoData; setData: (d: DemoData) => void; mode: Mode; onExit: () => void; onReset: () => void }) {
  const s = p.scenario;
  const [page, setPage] = useState('portal');
  const [collapsed, setCollapsed] = useState(false);
  const [msg, setMsg] = useState('');
  const [ui, setUi] = useState<Set<string>>(() => new Set());
  const mark = (e: string) => setUi((u) => (u.has(e) ? u : new Set(u).add(e)));
  const timer = useRef<number>();
  const current = s.menu.find((m) => m.id === page) ?? s.menu[0];
  const me = p.data['ユーザ']?.find((u) => u['ユーザID'] === s.userId);
  const guide = currentStep(s.id, p.data, ui);

  const toast = (m: string) => { setMsg(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 3500); };
  const hl = (t: string) => (guide.step && guide.step.page === current.id && guide.target === t ? 'guide-hl' : '');
  const props: PageProps = { data: p.data, setData: p.setData, me: s, hl, toast, go: setPage, mark };

  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <span className={`chip role-chip-${s.id}`}>{s.title}のシナリオ</span>
        <span className="crumb">{current.label}</span>
        <span className="grow" />
        <span className="who"><span className="avatar">{s.person[0]}</span>{s.person}<span className="muted-on-dark">・{me?.['部門'] ?? s.dept}</span></span>
        {p.mode === 'keep' && (
          <button type="button" className="btn dark" onClick={() => downloadDemoData(p.data)}><Icon name="download" size={16} />Excelでダウンロード</button>
        )}
        <button type="button" className="btn dark" onClick={p.onExit}>シナリオを変える</button>
        <button type="button" className="btn dark" onClick={() => { p.onReset(); setPage('portal'); setUi(new Set()); }}><Icon name="reset" size={16} />リセット</button>
      </header>
      <div className="body">
        <nav className={`side${collapsed ? ' collapsed' : ''}`} aria-label="メニュー">
          <button type="button" className="side-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'メニューを開く' : 'メニューをアイコンだけにする'} aria-expanded={!collapsed}>
            <Icon name={collapsed ? 'menu' : 'chevron'} />
            <span className="label">メニューをたたむ</span>
          </button>
          {s.menu.map((m) => (
            <button type="button" key={m.id} className={`side-item${m.id === current.id ? ' active' : ''}${guide.step?.page === m.id && m.id !== current.id ? ' guide-hl' : ''}`} onClick={() => setPage(m.id)} title={collapsed ? m.label : undefined} aria-current={m.id === current.id ? 'page' : undefined}>
              <Icon name={m.icon} />
              <span className="label">{m.label}</span>
            </button>
          ))}
        </nav>
        <main className="content">
          {current.id === 'portal' ? <Portal scenario={s} data={p.data} />
            : current.id === 'work' ? <Work {...props} />
            : current.id === 'search' ? <Search {...props} />
            : current.id === 'request' ? <Request {...props} />
            : current.id === 'inbox' ? <Inbox {...props} />
            : current.id === 'users' ? <Users {...props} />
            : current.id === 'wf' ? <Wf {...props} />
            : current.id === 'retention' ? <Retention {...props} />
            : current.id === 'members' ? <ProjectMembers {...props} />
            : current.id === 'projects' ? <Projects key={`${s.id}`} {...props} />
            : current.id === 'common' ? <Common {...props} />
            : current.id === 'cadMaster' ? <CadMaster {...props} />
            : current.id === 'note' ? <Note {...props} />
            : current.id === 'project' ? <Project {...props} />
            : current.id === 'bom' ? <Bom {...props} />
            : <Placeholder title={current.label} stage={current.stage} />}
        </main>
        <Guide scenario={s} guide={guide} page={current.id} go={setPage} />
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}

function Portal({ scenario, data }: { scenario: Scenario; data: DemoData }) {
  const cad = data['CADデータ'] ?? [];
  const reqs = (data['承認依頼'] ?? []).filter((r) => r['状態'] === '承認待ち');
  const mine = scenario.id === 'user' ? cad.filter((c) => c['登録者'] === scenario.userId) : cad;
  const tiles = [
    { label: 'ローカルPCのファイル', value: (data['ローカルPC'] ?? []).length, unit: '件' },
    { label: '登録済みのCADデータ', value: cad.length, unit: '件' },
    { label: '承認待ちの依頼', value: reqs.length, unit: '件' },
    { label: 'ユーザ', value: (data['ユーザ'] ?? []).length, unit: '人' },
  ];
  return (
    <div className="page">
      <h1>ポータル</h1>
      <div className="tiles">
        {tiles.map((t) => <div key={t.label} className="tile"><span className="muted small">{t.label}</span><b className="mono">{t.value}<small>{t.unit}</small></b></div>)}
      </div>
      <section className="panel">
        <div className="panel-head"><b>{scenario.id === 'user' ? '自分が登録したデータ' : '最近更新されたデータ'}</b><span className="muted small">PLM_Demo.xlsx の「CADデータ」シートから表示</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ファイル名</th><th>品名</th><th>CAD</th><th>版</th><th>状態</th></tr></thead>
            <tbody>
              {mine.map((c) => (
                <tr key={String(c['ファイル名'])}>
                  <td>{c['ファイル名']}</td><td>{c['品名']}</td><td>{c['CAD']}</td><td className="mono">{c['版']}</td>
                  <td><span className={`status st-${c['状態']}`}>{c['状態']}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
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

const DONE_NOTE: Record<RoleId, string> = {
  designer: 'EBOMの品目や属性はBOMエディターで直せます。「スケジュール」ではこのプロジェクトの日程を組めます。共通部品の画面から、新しい共通部品の登録を依頼することもできます。',
  user: '「シナリオを変える」から承認者を選ぶと、いま出した承認依頼が届いています。',
  approver: '一般ユーザーのシナリオで出した依頼も、承認待ちに届きます。管理者のシナリオでは、承認者やルートの設定を変えられます。',
  admin: '承認者のシナリオで依頼を開くと、CADマスタで決めた表示形式でビューワが開きます。一般ユーザーが量産移行ルートを選ぶと、追加した第3段まで自動で入ります。製造 四郎はフロントサスペンション開発のデータを参照できるようになりました。',
};

function Guide({ scenario, guide, page, go }: { scenario: Scenario; guide: ReturnType<typeof currentStep>; page: string; go: (p: string) => void }) {
  const total = guide.steps.length;
  if (total === 0) {
    return (
      <aside className="guide" aria-label="操作ガイド">
        <div className="guide-head"><span className="eyebrow">操作ガイド</span></div>
        <ol className="guide-steps">{scenario.steps.map((t, i) => <li key={t}><span className="num">{i + 1}</span><span>{t}</span></li>)}</ol>
        <p className="muted small">このシナリオの画面は、次の段階で作ります。</p>
      </aside>
    );
  }
  const finished = guide.index >= total;
  return (
    <aside className="guide" aria-label="操作ガイド">
      <div className="guide-head"><span className="eyebrow">操作ガイド</span><span className="mono muted">{Math.min(guide.index + (finished ? 0 : 1), total)} / {total}</span></div>
      <div className="bar"><div style={{ width: `${(guide.index / total) * 100}%` }} /></div>
      <ol className="guide-steps">
        {guide.steps.map((st, i) => (
          i < guide.index ? <li key={st.title} className="done"><span className="num">✓</span><span>{st.title}</span></li>
          : i === guide.index ? (
            <li key={st.title} className="now">
              <span className="num">{i + 1}</span>
              <span className="now-body">
                <b>{st.title}</b>
                <span>{st.hint}</span>
                {page !== st.page && <button type="button" className="btn sm primary" onClick={() => go(st.page)}>この操作の画面へ</button>}
              </span>
            </li>
          ) : <li key={st.title}><span className="num">{i + 1}</span><span>{st.title}</span></li>
        ))}
      </ol>
      {finished && <div className="guide-done"><b>このシナリオは完了です</b><span>{DONE_NOTE[scenario.id]}</span></div>}
    </aside>
  );
}
