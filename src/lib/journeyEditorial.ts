import { editorialSourceKey, selectEditorial, type Editorial } from "./editorial.ts";
import { buildBrackets, type PointsEntry } from "./league.ts";
import { editionManagers } from "./news.ts";
import { performanceStory, type JourneyFacts } from "./journey.ts";
import { splitJourneyHeadline } from "./identity.ts";
import type { AppConfig, StandingsEntry, Transfer } from "./types";

type JourneyLead = { manager: string; headline: string };

/** Use an archived article only while its original source fingerprint remains valid. */
export function journeyEditorialStory({data, points, facts, config, brackets, archive, transfers, gw, first, selected}: {
  data: StandingsEntry[]; points: PointsEntry[]; facts?: JourneyFacts | null; config?: AppConfig | null;
  brackets: Record<string, Record<string, string>[]> | null; archive: unknown; transfers: Transfer[] | null;
  gw: number; first: number; selected?: string | null;
}) {
  const fallback = performanceStory(data, gw, first, facts, selected);
  const manager = selected ?? fallback.performance?.name;
  if (manager && config && facts && points.length && brackets && (gw === 1 || transfers) && gw <= (config.datasetSeason?.lastFinishedGw ?? 0)) {
    const managers = editionManagers(data, points, facts, gw);
    const periods = buildBrackets(config, brackets, Math.max(...data.map(row => row.gw)));
    const period = periods.find(item => item.endGw === gw && item.status === "completed" && item.available);
    const podium = period?.teams.slice(0, 2) ?? [];
    const bracket = podium.length === 2 ? {
      label: `BRACKET ${period!.number} FINAL`,
      headline: `${podium[0].fullName || podium[0].name} takes the honours`,
      detail: `${podium[0].points} pts · Runner-up ${podium[1].fullName || podium[1].name}, ${podium[1].points} pts.`,
    } : undefined;
    const scored = gw === 1 ? [] : (transfers ?? []).filter(row => row.nextGw === gw);
    const editorial = selectEditorial(archive, config.datasetSeason?.label ?? config.season.label, config.leagueCode, gw,
      editorialSourceKey(managers, scored, bracket), managers.map(row => row.name)) as (Editorial & {journeyLead?: JourneyLead}) | null;
    const report = editorial?.reports[manager];
    if (report) {
      const lead = editorial?.journeyLead;
      const authored = lead?.manager === manager && typeof lead.headline === "string" && lead.headline.length <= 160 && lead.headline.includes(manager) ? lead.headline : report.headline;
      const title = authored.includes(manager) ? authored : `${manager} — ${authored}`;
      return {...fallback, title, deck: "", description: report.description, editorial: true};
    }
  }
  const split = splitJourneyHeadline(fallback.headline);
  const title = manager && !split.title.includes(manager) ? `${manager} — ${split.title}` : split.title;
  return {...fallback, title, deck: split.deck, editorial: false};
}
