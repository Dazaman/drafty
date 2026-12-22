import { editorialBenchEvidence, editorialSourceKey, selectEditorial, type Editorial } from "./editorial.ts";
import { buildBrackets, type PointsEntry } from "./league.ts";
import { editionBracketStandings, editionManagers } from "./news.ts";
import { journeyFocus, performanceStory, type JourneyFacts } from "./journey.ts";
import { splitJourneyHeadline } from "./identity.ts";
import type { AppConfig, StandingsEntry, Transfer } from "./types";

export type JourneyLead = { manager: string; headline: string };

/** Generate the featured journey headline from the same evidence as the fallback story. */
export function prepareJourneyLead(data: StandingsEntry[], facts: JourneyFacts | null, gw: number, supplied?: JourneyLead): JourneyLead {
  const first = Math.min(...data.map(row => row.gw));
  const manager = journeyFocus(data, gw, first);
  if (!manager) throw new Error(`No manager found for GW ${gw}.`);
  if (supplied !== undefined) {
    if (!supplied || supplied.manager !== manager || typeof supplied.headline !== "string" || !supplied.headline.trim() || supplied.headline.length > 160 || !supplied.headline.includes(manager)) {
      throw new Error(`Journey headline must name the featured manager (${manager}) and be at most 160 characters.`);
    }
    return supplied;
  }
  const { title } = splitJourneyHeadline(performanceStory(data, gw, first, facts, manager).headline);
  return {manager, headline: title.includes(manager) ? title : `${manager} — ${title}`};
}

/** Fingerprint only the positions and scoring lineups behind a journey headline. */
export function journeyLeadEvidence(data: StandingsEntry[], facts: JourneyFacts, gw: number): string {
  const positions = data.filter(row => row.gw === gw || row.gw === gw - 1)
    .map(row => [row.gw, row.name, row.position]).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const performances = facts.performances.filter(row => row.gw === gw)
    .map(row => ({name:row.name, teamName:row.teamName, points:row.points, players:[...row.players].sort((a,b)=>a.id-b.id)}))
    .sort((a,b)=>a.name.localeCompare(b.name));
  let hash = 2166136261;
  for (const char of JSON.stringify({positions,performances})) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(16).padStart(8,"0");
}

/** Use an archived article only while its original source fingerprint remains valid. */
export function journeyEditorialStory({data, points, facts, config, brackets, archive, transfers, gw, first, selected}: {
  data: StandingsEntry[]; points: PointsEntry[]; facts?: JourneyFacts | null; config?: AppConfig | null;
  brackets: Record<string, Record<string, string>[]> | null; archive: unknown; transfers: Transfer[] | null;
  gw: number; first: number; selected?: string | null;
}) {
  const fallback = performanceStory(data, gw, first, facts, selected);
  const manager = journeyFocus(data, gw, first, selected);
  if (manager && config && facts && points.length && brackets && transfers !== null && gw <= (config.datasetSeason?.lastFinishedGw ?? 0)) {
    const managers = editionManagers(data, points, facts, gw);
    const periods = buildBrackets(config, brackets, Math.max(...data.map(row => row.gw)));
    const period = periods.find(item => item.endGw === gw && item.status === "completed" && item.available);
    const podium = period?.teams.slice(0, 2) ?? [];
    const bracket = podium.length === 2 ? {
      label: `BRACKET ${period!.number} FINAL`,
      headline: `${podium[0].fullName || podium[0].name} takes the honours`,
      detail: `${podium[0].points} pts · Runner-up ${podium[1].fullName || podium[1].name}, ${podium[1].points} pts.`,
    } : undefined;
    const scored = (transfers ?? []).filter(row => row.scoredGw === gw);
    const editorial = selectEditorial(archive, config.datasetSeason?.label ?? config.season.label, config.leagueCode, gw,
      editorialSourceKey(managers, scored, bracket), managers.map(row => row.name), editionBracketStandings(data, points, config.brackets, gw), editorialBenchEvidence(managers)) as (Editorial & {journeyLead?: JourneyLead}) | null;
    const report = editorial?.provisional ? undefined : editorial?.reports[manager];
    if (report) {
      const lead = editorial?.journeyLead;
      const authored = lead?.manager === manager && typeof lead.headline === "string" && lead.headline.length <= 160 && lead.headline.includes(manager) ? lead.headline : report.headline;
      const title = authored.includes(manager) ? authored : `${manager} — ${authored}`;
      return {...fallback, title, deck: "", description: report.description, editorial: true};
    }
  }
  // Hand-reviewed journey headlines can survive a transfer-only correction, but
  // their old article copy cannot. Require an independent lineup/rank fingerprint.
  if (manager && config && facts && archive && typeof archive === "object") {
    const collection = archive as {version?: number; editions?: Array<{season?: string; leagueCode?: number; gw?: number; journeyLead?: JourneyLead; journeyLeadEvidence?: string}>};
    const entry = collection.version === 1 && Array.isArray(collection.editions) ? collection.editions.find(item =>
      item.season === (config.datasetSeason?.label ?? config.season.label) && item.leagueCode === config.leagueCode && item.gw === gw) : undefined;
    const lead = entry?.journeyLead;
    if (lead?.manager === manager && typeof lead.headline === "string" && lead.headline.includes(manager) && lead.headline.length <= 160 && entry?.journeyLeadEvidence === journeyLeadEvidence(data,facts,gw)) {
      return {...fallback,title:lead.headline,deck:"",editorial:false};
    }
  }
  const split = splitJourneyHeadline(fallback.headline);
  const title = manager && !split.title.includes(manager) ? `${manager} — ${split.title}` : split.title;
  return {...fallback, title, deck: split.deck, editorial: false};
}
