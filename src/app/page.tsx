"use client";
import Link from "next/link";
import PageFrame, { DataState } from "@/components/PageFrame";
import BracketStandings from "@/components/BracketStandings";
import { featuredBracket } from "@/lib/league";
import StandingsTimeline from "@/components/StandingsTimeline";
import TransferSpotlight from "@/components/TransferSpotlight";
import { useLeagueData } from "@/hooks/useLeagueData";
import { useJsonData } from "@/hooks/useData";
import type { JourneyFacts } from "@/lib/journey";

export default function Dashboard() {
  const league=useLeagueData();
  const facts=useJsonData<JourneyFacts>("/data/journey.json");
  const { config,standings,points,periods,currentGw }=league;
  const unavailable=league.loading || Boolean(league.error) || !standings.length || !config;
  return <PageFrame className="overview-page" hideIntro eyebrow="The Funding Scheme" title="League overview" description="">
    <DataState loading={league.loading} error={league.error} empty={!standings.length}/>
    {!unavailable && config && <>
      <StandingsTimeline compact autoPlay facts={facts.data} factsLoading={facts.loading} data={standings} points={points} brackets={config.brackets} season={config.datasetSeason?.label ?? config.season.label}/>
      {league.pointsError && <p role="status" className="text-sm mb-4">Points totals couldn’t load. League positions are still available.</p>}
      <BracketStandings period={featuredBracket(periods)} config={config} currentGw={currentGw} loading={league.bracketsLoading} error={league.bracketsError}/>
      <TransferSpotlight/>
      <Link href="/bench/" className="bench-prompt"><span aria-hidden="true">▥</span><div><strong>The points you’ll hear about on Monday</strong><p>See which lineup decisions left points behind.</p></div><span aria-hidden="true">↗</span></Link>
    </>}
  </PageFrame>;
}
