import { useState } from 'react';
import { EDIT_FILE } from '../guide';
import { requestApproval, routeNames, routeSteps, sheet, userName } from '../store';
import { PageProps } from './types';
import { CadBadge, StatusPill } from './Work';

export default function Request({ data, setData, me, hl, toast }: PageProps) {
  const candidates = sheet(data, 'CADデータ').filter((r) => r['状態'] === '登録済' && r['登録者'] === me.userId);
  const preferred = candidates.find((r) => r['ファイル名'] === EDIT_FILE) ?? candidates[0];
  const [file, setFile] = useState(String(preferred?.['ファイル名'] ?? ''));
  const routes = routeNames(data);
  const [route, setRoute] = useState(routes[0] ?? '');
  const [extra, setExtra] = useState<string[]>([]);
  const [comment, setComment] = useState('アウターチューブの肉抜き形状を見直しました。');
  const steps = routeSteps(data, route);
  const inRoute = new Set(steps.flatMap((s) => s.approvers));
  const flagged = sheet(data, 'ユーザ').filter((u) => Number(u['承認者フラグ']) === 1 && Number(u['有効']) !== 0 && !inRoute.has(String(u['ユーザID'])) && !extra.includes(String(u['ユーザID'])) && u['ユーザID'] !== me.userId);
  const others = sheet(data, 'ユーザ').filter((u) => Number(u['承認者フラグ']) !== 1 && u['ユーザID'] !== me.userId);
  const mine = sheet(data, '承認依頼').filter((r) => r['依頼者'] === me.userId);
  const effective = candidates.some((r) => r['ファイル名'] === file) ? file : String(candidates[0]?.['ファイル名'] ?? '');
  const valid = !!effective;

  const submit = () => {
    setData(requestApproval(data, effective, route, extra, comment, me.userId));
    toast(`${effective} の承認を依頼しました（ルート：${route}）`);
    setExtra([]);
  };

  return (
    <div className="page">
      <div className="page-title"><h1>承認依頼</h1><span className="muted">ルートを選ぶと、WFマネージャーで設定された承認者が自動で入ります</span></div>
      <section className="panel form-panel">
        <div className="field">
          <label htmlFor="rq-file">依頼するデータ（自分が登録した「登録済」のデータ）</label>
          <select id="rq-file" className="input" value={effective} onChange={(e) => setFile(e.target.value)}>
            {!valid && <option value="">選べるデータがありません</option>}
            {candidates.map((r) => <option key={String(r['ファイル名'])} value={String(r['ファイル名'])}>{r['ファイル名']}（版{r['版']}・{r['品名']}）</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rq-route">承認ルート</label>
          <select id="rq-route" className="input" value={route} onChange={(e) => { setRoute(e.target.value); setExtra([]); }}>
            {routes.map((r) => <option key={r} value={r}>{r}（{routeSteps(data, r).length}段）</option>)}
          </select>
        </div>
        <div className="route-flow" aria-label="承認の流れ">
          <span className="route-node"><small>依頼</small><b>{me.person}</b></span>
          {steps.map((s) => (
            <span key={s.step} className="route-wrap"><span className="arrow">→</span>
              <span className="route-node auto"><small>第{s.step}段・自動</small><b>{s.approvers.map((a) => userName(data, a)).join('・')}</b></span>
            </span>
          ))}
          {extra.map((u) => (
            <span key={u} className="route-wrap"><span className="arrow">＋</span>
              <span className="route-node added"><small>追加承認者</small><b>{userName(data, u)}</b>
                <button type="button" className="x" aria-label={`${userName(data, u)}を外す`} onClick={() => setExtra(extra.filter((x) => x !== u))}>×</button></span>
            </span>
          ))}
        </div>
        <div className="field">
          <label htmlFor="rq-add">承認者を追加（承認者フラグのある人だけ選べます）</label>
          <div className="row">
            <select id="rq-add" className="input" value="" onChange={(e) => e.target.value && setExtra([...extra, e.target.value])}>
              <option value="">{flagged.length ? '追加する人を選ぶ' : '追加できる人はいません'}</option>
              {flagged.map((u) => <option key={String(u['ユーザID'])} value={String(u['ユーザID'])}>{u['氏名']}・{u['部門']}</option>)}
              {others.map((u) => <option key={String(u['ユーザID'])} disabled>{u['氏名']}・{u['部門']}（フラグなし）</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="rq-cm">コメント</label>
          <textarea id="rq-cm" className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        <div className="row end">
          <button type="button" className={`btn primary ${valid ? hl('request') : ''}`} disabled={!valid || !route} onClick={submit}>承認を依頼</button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><b>自分の依頼</b><span className="muted small">承認者のシナリオに切り替えると、この依頼が承認待ちに届いています</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>依頼ID</th><th>ファイル名</th><th>版</th><th>ルート</th><th>状態</th><th>依頼日時</th></tr></thead>
            <tbody>
              {mine.length === 0 && <tr><td colSpan={6} className="muted empty">まだ依頼はありません。</td></tr>}
              {mine.map((r) => {
                const c = sheet(data, 'CADデータ').find((x) => x['ファイル名'] === r['ファイル名']);
                return (
                  <tr key={String(r['依頼ID'])}>
                    <td className="mono">{r['依頼ID']}</td>
                    <td><span className="name"><CadBadge cad={c?.['CAD']} /><span className="ellipsis">{r['ファイル名']}</span></span></td>
                    <td className="mono">{r['版']}</td><td>{r['ルート']}</td><td><StatusPill s={r['状態']} /></td><td className="mono">{r['依頼日時']}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
