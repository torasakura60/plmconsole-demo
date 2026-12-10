// プロジェクト画面の「Teams」タブ（設計書 v0.9.5）。紐づけたチャネルの投稿を読み、気になる投稿はスクラップに貼る。
// デモはTeamsにつながず、Excelの見本（Teams_チャネル・Teams_投稿）を出す
import { Fragment } from 'react';
import { DemoData, Row } from '../data';
import { Icon } from '../Icon';
import { openScrapLater, setReturnProject } from '../nav';
import { setProjectTeams, sheet, teamsChannelOf, teamsChannels, teamsPostToScrap, teamsTeams, userName } from '../store';

type Props = { data: DemoData; setData: (d: DemoData) => void; pj: Row; me: string; edit: boolean; toast: (m: string) => void; go: (p: string) => void };

/** チーム → チャネルの順に選ぶ。チームを変えたら、そのチームの最初のチャネルを仮に選ぶ */
export function TeamsPicker({ data, team, channel, onChange, idPrefix }: { data: DemoData; team: string; channel: string; onChange: (team: string, channel: string) => void; idPrefix: string }) {
  return (
    <div className="row teams-pick">
      <label className="small muted" htmlFor={`${idPrefix}-team`}>チーム</label>
      <select id={`${idPrefix}-team`} className="input sm" value={team} onChange={(e) => onChange(e.target.value, String(teamsChannels(data, e.target.value)[0]?.['チャネルID'] ?? ''))}>
        <option value="">（紐づけない）</option>
        {teamsTeams(data).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <span className="muted">→</span>
      <label className="small muted" htmlFor={`${idPrefix}-channel`}>チャネル</label>
      <select id={`${idPrefix}-channel`} className="input sm" value={channel} disabled={!team} onChange={(e) => onChange(team, e.target.value)}>
        {!team && <option value="">—</option>}
        {teamsChannels(data, team).map((c) => <option key={String(c['チャネルID'])} value={String(c['チャネルID'])}>{c['チャネル名']}</option>)}
      </select>
    </div>
  );
}

export function ProjectTeams({ data, setData, pj, me, edit, toast, go }: Props) {
  const pid = String(pj['プロジェクトID']);
  const team = String(pj['TeamsチームID'] ?? '');
  const channel = String(pj['TeamsチャネルID'] ?? '');
  const ch = teamsChannelOf(data, channel);
  const posts = sheet(data, 'Teams_投稿').filter((p) => p['チャネルID'] === channel);
  const roots = posts.filter((p) => !p['親投稿ID']).sort((a, b) => String(b['日時']).localeCompare(String(a['日時'])));
  const replies = (id: unknown) => posts.filter((p) => p['親投稿ID'] === id).sort((a, b) => String(a['日時']).localeCompare(String(b['日時'])));
  const mine = (postId: unknown) => sheet(data, 'スクラップ').find((s) => s['元投稿ID'] === postId && s['作成者'] === me);

  const one = (p: Row, reply: boolean) => {
    const id = String(p['投稿ID']);
    const bot = p['種類'] === '自動通知';
    const name = bot ? 'PLMconsole' : userName(data, String(p['投稿者']));
    const done = mine(id);
    return (
      <div key={id} className={`teams-post${reply ? ' reply' : ''}${bot ? ' bot' : ''}`}>
        <span className="avatar" aria-hidden="true">{bot ? 'P' : name.slice(0, 1)}</span>
        <div className="teams-body">
          <div className="row"><b className="small">{name}</b>{bot && <span className="tag small-tag">自動通知</span>}<span className="muted small mono">{p['日時']}</span><span className="grow" />
            {done
              ? <button type="button" className="btn sm ghost" onClick={() => { openScrapLater(String(done['スクラップID'])); setReturnProject(pid, 'teams'); go('scrap'); }}><Icon name="clip" size={14} />スクラップ済み</button>
              : <button type="button" className="btn sm" onClick={() => {
                  const r = teamsPostToScrap(data, id, pid, me);
                  setData(r.data); toast('投稿をスクラップに貼りました（このプロジェクトに紐づけました）');
                }}><Icon name="clip" size={14} />スクラップ</button>}
          </div>
          <p className="teams-text">{String(p['本文'])}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="detail-body">
      <div className="row">
        <span className="small"><b>Teams</b>{ch ? <> ・{ch['チーム名']} ＞ <b>{ch['チャネル名']}</b><span className="muted">（{ch['説明']}）</span></> : <span className="muted"> ・チャネルを紐づけていません</span>}</span>
        <span className="grow" />
        {ch && <a className="btn sm ghost" href={String(ch['URL'])} target="_blank" rel="noreferrer noopener">Teamsで開く</a>}
      </div>
      {edit && <TeamsPicker data={data} team={team} channel={channel} idPrefix="pj-teams" onChange={(t, c) => { setData(setProjectTeams(data, pid, t, c)); toast(t ? `Teamsのチャネルを「${teamsChannelOf(data, c)?.['チャネル名'] ?? ''}」にしました` : 'Teamsのチャネルとの紐づけを外しました'); }} />}
      <p className="muted small">チャネルの投稿を読むだけの画面です。書き込みはTeamsで行います。気になる投稿は「スクラップ」でスクラップに貼れます。このデモはTeamsにつながず、見本の投稿を出しています。</p>
      {!ch ? <p className="muted small">プロジェクトの管理者・編集メンバーが、上でチーム → チャネルを選ぶと、ここに投稿が出ます。</p>
        : roots.length === 0 ? <p className="muted small">このチャネルにはまだ投稿がありません。</p>
        : roots.map((p) => <Fragment key={String(p['投稿ID'])}><div className="teams-thread">{one(p, false)}{replies(p['投稿ID']).map((r) => one(r, true))}</div></Fragment>)}
    </div>
  );
}
