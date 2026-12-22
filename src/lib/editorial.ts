import type { GazetteBracketTable, WeeklyManager } from "./news";
import type { Transfer } from "./types";

type Article = { headline: string; description: string };
export type Editorial = {
  season: string;
  leagueCode: number;
  gw: number;
  sourceKey: string;
  provisional?: boolean;
  bracketEvidence?: GazetteBracketTable | null;
  benchEvidence?: string;
  lead: Article;
  verdict: string;
  reports: Record<string, Article>;
};
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
type BracketSummary = {label: string; headline: string; detail: string};

export function editorialBenchEvidence(managers: WeeklyManager[]) {
  return JSON.stringify([...managers].sort((a,b)=>compare(a.name,b.name)).map(row => [
    row.name, row.performance?.bench == null ? null : [...row.performance.bench].sort((a,b)=>a.id-b.id).map(p=>[p.id,p.name,p.points]),
  ]));
}

export function editorialSourceKey(
  managers: WeeklyManager[], transfers: Transfer[], bracket?: BracketSummary,
) {
  // Fingerprint only the data this edition uses, so unrelated weekly refreshes
  // do not invalidate a historical article. A corrected score does.
  const snapshot = {
    managers: [...managers].sort((a,b) => compare(a.name,b.name)).map(row => ({
      name: row.name, position: row.position, movement: row.movement,
      total: row.total, points: row.points,
      performance: row.performance ? {
        teamName: row.performance.teamName, points: row.performance.points,
        players: [...row.performance.players].sort((a,b)=>a.id-b.id),
        transfers: [...row.performance.transfers].sort((a,b)=>compare(a.playerIn,b.playerIn)),
      } : null,
    })),
    transfers: transfers.filter(row => Number.isFinite(row.netPts) && Number.isFinite(row.scoredGw))
      .map(row => [row.team,row.waiverGw,row.scoredGw,row.playerIn,row.playerOut,row.playerInPts,row.playerOutPts,row.netPts])
      .sort((a,b)=>compare(JSON.stringify(a),JSON.stringify(b))),
    bracket: bracket ?? null,
  };
  let hash = 2166136261;
  for (const char of JSON.stringify(snapshot)) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8,"0");
}

function isArticle(value: unknown): value is Article {
  if (!value || typeof value !== "object") return false;
  const article = value as Article;
  return typeof article.headline === "string" && article.headline.trim().length > 0 && article.headline.length <= 160 &&
    typeof article.description === "string" && article.description.trim().length > 0 && article.description.length <= 700;
}

export function validEditorial(value: unknown, season: string, leagueCode: number, gw: number, sourceKey: string, managers: string[]): value is Editorial {
  if (!value || typeof value !== "object") return false;
  const editorial = value as Editorial;
  return editorial.season === season && editorial.leagueCode === leagueCode && editorial.gw === gw && editorial.sourceKey === sourceKey &&
    isArticle(editorial.lead) && typeof editorial.verdict === "string" && editorial.verdict.trim().length > 0 && editorial.verdict.length <= 440 &&
    editorial.reports !== null && typeof editorial.reports === "object" &&
    Object.keys(editorial.reports).length === managers.length && managers.every(name => Object.hasOwn(editorial.reports,name) && isArticle(editorial.reports[name]));
}

export function selectEditorial(file: unknown, season: string, leagueCode: number, gw: number, sourceKey: string, managers: string[], bracketEvidence?: GazetteBracketTable | null, benchEvidence?: string) {
  if (!file || typeof file !== "object") return null;
  const archive = file as {version?: number; editions?: unknown[]};
  if (archive.version !== 1 || !Array.isArray(archive.editions)) return null;
  return archive.editions.find((entry): entry is Editorial => validEditorial(entry,season,leagueCode,gw,sourceKey,managers) && (entry.bracketEvidence === undefined || JSON.stringify(entry.bracketEvidence) === JSON.stringify(bracketEvidence)) && (entry.benchEvidence === undefined || entry.benchEvidence === benchEvidence)) ?? null;
}
