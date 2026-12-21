"use client";

import Link from "next/link";
import { useState } from "react";
import PageFrame, { DataState } from "@/components/PageFrame";
import BrandMark from "@/components/BrandMark";
import { useCsvData, useJsonData } from "@/hooks/useData";
import { useLeagueData } from "@/hooks/useLeagueData";
import { useLocationHash } from "@/hooks/useLocationHash";
import { performanceStory, type JourneyFacts } from "@/lib/journey";
import { completedEditions, editionManagers, weeklyNews } from "@/lib/news";
import { editorialSourceKey, selectEditorial } from "@/lib/editorial";
import { identifyTeams, teamLabel } from "@/lib/identity";
import { mapTransfer } from "@/lib/transfers";
import type { ManagerIdentity, Transfer } from "@/lib/types";
import type { GazetteAward, GazetteExport } from "@/lib/gazetteExport";

const names = (rows: { name: string }[]) => rows.map(row => row.name).join(" & ");
const signed = (value: number) => value > 0 ? `+${value}` : String(value);

function TransferReport({ title, rows, empty, loading, managers }: { title: string; rows: Transfer[]; empty: string; loading: boolean; managers?: ManagerIdentity[] }) {
  return <div className="gazette-transfer">
    <h3>{title}</h3>
    {loading ? <p>Checking the waiver wire…</p> : rows.length ? rows.map((row, index) =>
      <div className="gazette-deal" key={index}>
        <strong>{row.playerIn} for {row.playerOut}</strong>
        <span className={row.netPts > 0 ? "gazette-positive" : "gazette-negative"}>{signed(row.netPts)} pts</span>
        <p>{teamLabel(row.team, managers)} · {row.playerInPts} in / {row.playerOutPts} out</p>
      </div>
    ) : <p>{empty}</p>}
  </div>;
}

export default function NewsPage() {
  const league = useLeagueData();
  const facts = useJsonData<JourneyFacts>("/data/journey.json");
  const editorials = useJsonData<unknown>("/editorials.json");
  const hash = useLocationHash();
  const editions = completedEditions(league.standings, league.config?.datasetSeason?.lastFinishedGw ?? 0);
  const requested = Number(hash.match(/^#gw-(\d+)$/)?.[1]);
  const gw = editions.includes(requested) ? requested : editions[0] ?? 0;
  const transfers = useCsvData(`/data/blunders_${Math.max(1, gw - 1)}.csv`, mapTransfer);
  const [exporting, setExporting] = useState<"image" | "pdf" | null>(null);
  const [copyState, setCopyState] = useState<{ gw: number; message: string } | null>(null);
  const ready = !league.loading && !league.error && gw > 0;
  const managers = editionManagers(league.standings, league.points, facts.data, gw);
  const news = weeklyNews(managers, gw > 1 ? transfers.data ?? [] : [], gw);
  const first = Math.min(...league.standings.map(row => row.gw));
  const defaultStory = performanceStory(league.standings, gw, first, facts.data);
  const leader = managers.filter(row => row.position === 1);
  const gap = leader.length === 1 && leader[0].total !== null && managers[1]?.total != null
    ? leader[0].total - managers[1].total : null;
  const period = league.periods.find(period => period.endGw === gw && period.status === "completed");
  const podium = period?.available ? period.teams.slice(0, 2) : [];
  const season = league.config?.datasetSeason?.label ?? league.config?.season.label;
  const transferLoading = gw > 1 && transfers.loading;
  const bothExtremes = [...new Set(news.best.map(row => row.team))].filter(team => news.worst.some(row => row.team === team));
  const weeklySpread = news.high.length && news.low.length ? news.high[0].points! - news.low[0].points! : 0;
  const defaultVerdict = bothExtremes.length
    ? `${bothExtremes.map(team => teamLabel(team, league.config?.managers)).join(" & ")} ${bothExtremes.length === 1 ? "gets" : "get"} both ends of the waiver wire this week. Both a transfer masterstroke and a transfer regret. Plenty for the group chat to discuss.`
    : weeklySpread > 0
      ? `${names(news.high)} ${news.high.length === 1 ? "has" : "have"} bragging rights for the week, with ${weeklySpread} points between the highest and lowest scores. ${names(news.low)} ${news.low.length === 1 ? "gets" : "get"} another chance next time.`
      : "The next gameweek offers another chance to claim the bragging rights.";

  const race = [
    leader.length ? `${names(leader)} ${leader.length > 1 ? "share the lead" : "leads the season"}${gap !== null ? ` by ${gap} points` : ""} after GW ${gw}.` : "Standings are unavailable.",
    news.high.length ? `${names(news.high)} ${news.high.length > 1 ? "share" : "takes"} the weekly scoring honours with ${news.high[0].points} points.` : "",
  ].filter(Boolean).join(" ");
  const awards: GazetteAward[] = [];
  if (news.high.length) awards.push({label: "MANAGER OF THE WEEK", name: names(news.high), value: `${news.high[0].points} pts`, detail: `Highest ${managers.every(row => row.points !== null) ? "weekly team score" : "available weekly team score"}.`});
  if (news.stars.length) {
    const star = news.stars[0];
    const stats = news.stars.length === 1 && (star.goals || star.assists) ? ` ${star.goals} ${star.goals === 1 ? "goal" : "goals"} · ${star.assists} ${star.assists === 1 ? "assist" : "assists"}.` : "";
    awards.push({label: "PLAYER OF THE WEEK", name: news.stars.map(row => row.name).join(" & "), value: `${star.points} pts`, detail: `For ${news.stars.map(row => row.manager).join(" & ")} in the scoring XI.${stats}`});
  }
  if (news.risers.length) awards.push({label: "ON THE RISE", name: names(news.risers), value: `↑${news.risers[0].movement} ${news.risers[0].movement === 1 ? "place" : "places"}`, detail: "Biggest climb in the season table."});
  if (news.low.length && news.low[0].points !== news.high[0]?.points) awards.push({label: "A WEEK TO FORGET", name: names(news.low), value: `${news.low[0].points} pts`, detail: "The lowest weekly total. There’s always next week."});
  if (news.fallers.length) awards.push({label: "UNDER PRESSURE", name: names(news.fallers), value: `↓${Math.abs(news.fallers[0].movement!)} ${news.fallers[0].movement === -1 ? "place" : "places"}`, detail: "Biggest drop in the season table."});
  const bracket = podium.length === 2 ? {
    label: `BRACKET ${period!.number} FINAL`,
    headline: `${podium[0].fullName || podium[0].name} takes the honours`,
    detail: `${podium[0].points} pts · Runner-up ${podium[1].fullName || podium[1].name}, ${podium[1].points} pts.`,
  } : undefined;
  const scoredTransfers = gw > 1 ? (transfers.data ?? []).filter(row => row.nextGw === gw) : [];
  const editorial = selectEditorial(editorials.data, season ?? "", league.config?.leagueCode ?? 0, gw,
    editorialSourceKey(managers, scoredTransfers, bracket), managers.map(manager => manager.name));
  const rawStory = editorial?.lead ?? defaultStory;
  const story = { ...rawStory, headline: identifyTeams(rawStory.headline, league.config?.managers), description: identifyTeams(rawStory.description, league.config?.managers) };
  const chatVerdict = identifyTeams(editorial?.verdict ?? defaultVerdict, league.config?.managers);
  const recaps = managers.map(manager => {
    const report = editorial?.reports[manager.name] ?? performanceStory(league.standings, gw, first, facts.data, manager.name);
    return { manager, headline: identifyTeams(report.headline, league.config?.managers), description: identifyTeams(report.description, league.config?.managers) };
  });

  const transferEmpty = gw <= 1 ? "The waiver wire had yet to be scored." : transfers.error ? "Transfer results are unavailable for this edition." : null;
  const moveLine = (rows: Transfer[]) => rows.map(row => `${teamLabel(row.team, league.config?.managers)}: ${row.playerIn} for ${row.playerOut} (${signed(row.netPts)})`).join("; ");
  const transferReports = [
    {title: "Transfer genius", rows: news.best, empty: transferEmpty ?? "No positive next-week transfer swings."},
    {title: "One that got away", rows: news.worst, empty: transferEmpty ?? "No negative next-week transfer swings."},
  ];
  const exportUnavailable = facts.loading || transferLoading || league.bracketsLoading || league.pointsLoading || editorials.loading;
  async function exportEdition(format: "image" | "pdf") {
    setExporting(format);
    setCopyState(null);
    try {
      const url = new URL("/news/", window.location.origin);
      url.hash = `gw-${gw}`;
      const edition: GazetteExport = {
        gw, season: season ?? "", headline: story.headline, description: story.description,
        race, managers, awards, bracket, transfers: transferReports.map(report => ({...report, rows: report.rows.map(row => ({...row, team: teamLabel(row.team, league.config?.managers)}))})), verdict: chatVerdict, recaps,
        aiEditorial: Boolean(editorial),
        url: url.href,
      };
      const { downloadGazette } = await import("@/lib/gazetteExport");
      await downloadGazette(edition, format);
      setCopyState({gw, message: `${format === "image" ? "Front page image" : "Full edition PDF"} downloaded.`});
    } catch (error) {
      setCopyState({gw, message: error instanceof Error ? error.message : "Couldn’t download the edition. Please try again."});
    } finally {
      setExporting(null);
    }
  }
  async function copyEdition() {
    const url = new URL("/news/", window.location.origin);
    url.hash = `gw-${gw}`;
    const copy = [
      `📰 THE FUNDING SCHEME GAZETTE | GW ${gw} · ${season}`,
      story.headline, story.description,
      leader.length ? `Title race: ${names(leader)} ${leader.length > 1 ? "share the lead" : "leads"}${gap !== null ? ` by ${gap} points` : ""}.` : "",
      news.high.length ? `Manager of the week: ${names(news.high)} (${news.high[0].points} pts).` : "",
      news.stars.length ? `Player of the week: ${news.stars.map(row => `${row.name} (${row.manager})`).join(", ")} · ${news.stars[0].points} pts.` : "",
      news.best.length ? `Transfer genius: ${moveLine(news.best)}.` : "",
      news.worst.length ? `Transfer regret: ${moveLine(news.worst)}.` : "",
      chatVerdict,
      podium.length === 2 ? `Bracket ${period!.number}: ${podium[0].fullName || podium[0].name} wins; ${podium[1].fullName || podium[1].name} is runner-up.` : "",
      `Full edition: ${url.href}`,
    ].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(copy);
      setCopyState({gw, message: "Edition copied. Ready for the group chat."});
    } catch {
      setCopyState({gw, message: "Couldn’t copy automatically. You can share the edition using the address bar."});
    }
  }
  return <PageFrame className="gazette-page" eyebrow="THE FUNDING SCHEME" title="The Gazette" description="Your weekly league newspaper. The scores, the stories and the receipts.">
    <DataState loading={league.loading} error={league.error}/>
    {!league.loading && !league.error && !gw && <div className="panel empty-state"><strong>Waiting for the first edition.</strong><p>The Gazette opens after the first completed gameweek is published.</p></div>}
    {ready && <>
      <div className="gazette-toolbar">
        <label>Edition <select aria-label="Select Gazette edition" value={gw} disabled={exporting !== null} onChange={event => { window.location.hash = `gw-${event.target.value}`; setCopyState(null); }}>
          {editions.map(week => <option key={week} value={week}>GW {week}{week === editions[0] ? " · Latest" : ""}</option>)}
        </select></label>
        <div className="gazette-actions">
          <button className="gazette-export-button" onClick={() => exportEdition("image")} disabled={exportUnavailable || exporting !== null}>{exporting === "image" ? "Creating image…" : "↓ Front page image"}</button>
          <button className="gazette-export-button" onClick={() => exportEdition("pdf")} disabled={exportUnavailable || exporting !== null}>{exporting === "pdf" ? "Creating PDF…" : "↓ Full edition PDF"}</button>
          <button className="action-button" onClick={copyEdition} disabled={exportUnavailable || exporting !== null}>Copy group chat recap ↗</button>
        </div>
        {copyState?.gw === gw && <p className="gazette-copy-status" role="status">{copyState.message}</p>}
      </div>
      <div className="gazette-paper">
        <header className="gazette-masthead">
          <BrandMark size={42}/><div><span>THE FUNDING SCHEME</span><strong>THE GAZETTE</strong></div>
          <div className="gazette-issue"><b>GW {gw}</b><span>{season} season</span></div>
        </header>
        <div className="gazette-dateline"><span>Football. Friendship. Questionable decisions.</span><span>EDITION {String(gw).padStart(2, "0")}{editorial && " · AI-WRITTEN EDITORIAL"}</span></div>
        <div className="gazette-front">
          <article className="gazette-lead">
            <span className="gazette-kicker">THE TITLE RACE</span>
            <h2>{story.headline}</h2>
            <p className="gazette-lead-copy">{facts.loading ? "Checking the scoring lineups…" : story.description}</p>
            <p>{race}</p>
            {bracket && <aside className="gazette-bracket"><span className="gazette-kicker">{bracket.label}</span><h3>{bracket.headline}</h3><p>{bracket.detail}</p><Link href={`/competition/#bracket-${period!.number}`}>Full bracket results →</Link></aside>}
          </article>
          <aside className="gazette-scoreboard">
            <h3>The week in numbers</h3><p>Gameweek points · season position</p>
            <ol>{[...managers].sort((a, b) => (b.points ?? -Infinity) - (a.points ?? -Infinity)).map(row => <li key={row.name}>
              <span>{row.name}<small>#{row.position}{row.movement ? ` · ${row.movement > 0 ? "↑" : "↓"}${Math.abs(row.movement)}` : ""}</small></span><b>{row.points ?? "—"}</b>
            </li>)}</ol>
          </aside>
        </div>
        <section className="gazette-section">
          <div className="gazette-section-title"><h2>The weekly honours</h2><span>All the glory. All the grief.</span></div>
          <div className="gazette-awards">
            {awards.map(award => <article key={award.label}><span className="gazette-kicker">{award.label}</span><strong>{award.name}</strong><b>{award.value.split(" ")[0]} <small>{award.value.split(" ").slice(1).join(" ")}</small></b><p>{award.detail}</p></article>)}
            {!news.high.length && <p>Weekly scoring data is unavailable.</p>}
          </div>
        </section>
        <section className="gazette-section">
          <div className="gazette-section-title"><h2>The waiver wire</h2><Link href="/transfers/">All transfers ↗</Link></div>
          <div className="gazette-transfers">
            {transferReports.map(report => <TransferReport key={report.title} {...report} loading={transferLoading} managers={league.config?.managers}/>)}
          </div>
          <aside className="gazette-verdict"><span className="gazette-kicker">THE GROUP CHAT VERDICT</span><p>{transferLoading ? "The waiver wire is still loading…" : chatVerdict}</p></aside>
          <p className="gazette-footnote">GW {gw} player scores compared with players released the previous week. These are transfer comparisons, irrespective of starting XI selection.</p>
        </section>
        <section className="gazette-section">
          <div className="gazette-section-title"><h2>From every dressing room</h2><span>{managers.length} managers, one table</span></div>
          <div className="gazette-recaps">{recaps.map(report => {
            const row = report.manager;
            return <article key={row.name}>
              <div className="gazette-recap-label"><span>{row.name}</span><span>{row.points === null ? "—" : `${row.points} pts`} · #{row.position}</span></div>
              <h3>{report.headline}</h3><p>{facts.loading ? "Checking the lineup…" : report.description}</p>
              {row.performance && <details><summary>Scoring XI</summary><div>{row.performance.players.map(player => <span key={player.id}>{player.name} <b>{player.points}</b></span>)}</div></details>}
            </article>;
          })}</div>
        </section>
        <footer className="gazette-end"><span>Compiled from published league points and reconciled scoring XIs. Tied awards are shared.{managers.some(row => !row.performance) && " Some scoring lineups are unavailable."}</span><Link href="/journey/">Replay the season ↗</Link></footer>
      </div>
      <nav className="gazette-archive" aria-label="Edition archive"><h2>Previous editions</h2><div>{editions.map(week => <a key={week} href={`#gw-${week}`} onClick={() => window.scrollTo({top:0, behavior:"instant"})} aria-current={week === gw ? "page" : undefined}>GW {week}</a>)}</div></nav>
    </>}
  </PageFrame>;
}
