import Link from "next/link";
import { money } from "@/lib/format";
import type { AppConfig } from "@/lib/types";
import type { BracketPeriod } from "@/lib/league";

export default function BracketStandings({ period, config, currentGw, loading, error }: {
  period?: BracketPeriod;
  config: AppConfig;
  currentGw: number;
  loading: boolean;
  error: string | null;
}) {
  const teams = period?.teams ?? [];
  const leader = teams[0];
  const second = teams[1];
  const prizeEnd = teams.findIndex((team, index) => index > 0 && team.prize <= 0 && teams[index - 1].prize > 0);
  const cutoffPoints = prizeEnd > 0 ? teams[prizeEnd - 1].points : null;
  const subtitle = period?.status === "completed"
    ? `${period.label} · completed`
    : period?.status === "live"
      ? `${period.label} · through GW ${Math.min(currentGw, period.endGw)}`
      : period?.label;
  return <section id="league-table" className="panel section-block bracket-standings">
    <div className="section-heading bracket-standings-heading">
      <div><span className="eyebrow">{period?.status === "completed" ? "LATEST BRACKET" : "THE CURRENT BRACKET"}</span>
        <h2>{period ? `Bracket ${period.number} standings` : "Bracket standings"}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="bracket-heading-actions"><Link href="/competition/#brackets">All brackets ↗</Link>{period && <span className={`period-status ${period.status}`}>{period.status === "completed" ? "Complete" : period.status === "live" ? "In progress" : "Upcoming"}</span>}</div>
    </div>
    {loading ? <p className="empty-state" role="status">Loading bracket standings…</p> :
      error || !period || (period.status !== "upcoming" && !period.available) ?
        <div className="empty-state" role="alert"><strong>Bracket standings couldn’t load.</strong><p>Reload to retry the published results.</p><button className="text-mint mt-3" onClick={() => window.location.reload()}>Reload standings ↻</button></div> :
      period.status === "upcoming" ?
        <div className="empty-state"><strong>Starts in gameweek {period.startGw}</strong><p>The standings will appear when bracket scores are published.</p></div> :
      !teams.length ? <div className="empty-state"><strong>No bracket scores yet.</strong><p>Results will appear once scores are published.</p></div> : <>
      <div className="bracket-summary">
        <div><span>THE LEAD</span><strong>{leader.fullName || leader.name}</strong><small>{second ? leader.points === second.points ? "Level on points with second" : `${leader.points - second.points} points clear` : "Leading the bracket"}</small></div>
        <div><span>PRIZE PLACES</span><strong>{Object.entries(config.prizes).filter(([, value]) => value > 0).sort(([a],[b]) => Number(a)-Number(b)).map(([, value]) => money(value,config.currency)).join(" / ") || "—"}</strong><small>{period.status === "live" ? "Projected awards · provisional" : "Bracket awards · complete"}</small></div>
      </div>
      <table className="bracket-table">
        <caption className="sr-only">Bracket {period.number} standings, {subtitle}</caption>
        <thead><tr><th scope="col" colSpan={2}>Position / manager</th><th scope="col" className="bracket-award-header">{period.status === "live" ? "Projected" : "Award"}</th><th scope="col" className="numeric">Points</th></tr></thead>
        <tbody>{teams.map((team,index) => <tr key={team.name} className={team.prize > 0 ? `bracket-prize-row ${index === 0 ? "bracket-leader-row" : ""}` : index === prizeEnd && prizeEnd > 0 ? "bracket-cutoff-row" : ""}>
          <td className="bracket-rank">{team.rank}</td>
          <td className="bracket-identity">{team.fullName || team.name}<small>{team.name}</small>{index === prizeEnd && prizeEnd > 0 && <span className="bracket-line-label">Outside prize places</span>}</td>
          <td className="bracket-award">{team.prize > 0 ? <>{money(team.prize,config.currency)}{period.status === "live" && "*"}</> : index === prizeEnd && cutoffPoints !== null ? <span className="bracket-gap">{cutoffPoints === team.points ? "Level on points" : `${cutoffPoints - team.points} pts off prize`}</span> : "—"}</td>
          <td className="bracket-points numeric">{team.points.toLocaleString()}</td>
        </tr>)}</tbody>
      </table>
      <p className="table-note">{period.status === "live" ? "* Projected prizes; standings and awards can change. " : "Awards shown for completed bracket results. "}<Link href={`/competition/#bracket-${period.number}`}>Full bracket results →</Link></p>
    </>}
    <div className="bracket-secondary-links"><Link href="/competition/#winnings">Prize rules & winnings ↗</Link><Link href="/standings/">Overall season standings ↗</Link></div>
  </section>;
}
