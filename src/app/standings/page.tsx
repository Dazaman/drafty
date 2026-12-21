"use client";
import PageFrame, { DataState } from "@/components/PageFrame";
import LeagueTable from "@/components/LeagueTable";
import { useLeagueData } from "@/hooks/useLeagueData";

export default function StandingsPage() {
  const league = useLeagueData();
  return <PageFrame eyebrow="THE SEASON SO FAR" title="Overall standings" description="The season-long table and movement since the previous gameweek.">
    <DataState loading={league.loading} error={league.error} empty={!league.standings.length}/>
    {!league.loading && !league.error && league.standings.length > 0 && <>
      {league.pointsLoading ? <div className="panel section-block" role="status">Loading points…</div> : <>
        {league.pointsError && <p role="status" className="mb-4 text-sm">Points totals couldn’t load. Positions are still available.</p>}
        <LeagueTable standings={league.standings} currentGw={league.currentGw} points={league.points}/>
      </>}
    </>}
  </PageFrame>;
}
