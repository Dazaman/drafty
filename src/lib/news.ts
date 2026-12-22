import type { JourneyFacts, JourneyPerformance } from "./journey";
import type { PointsEntry } from "./league";
import type { StandingsEntry, Transfer } from "./types";

export type WeeklyManager = {
  name: string;
  position: number;
  movement: number | null;
  total: number | null;
  points: number | null;
  performance: JourneyPerformance | null;
};

export function completedEditions(standings: StandingsEntry[], lastFinishedGw: number) {
  return [...new Set(standings.map(row => row.gw))]
    .filter(gw => gw > 0 && gw <= lastFinishedGw)
    .sort((a, b) => b - a);
}

export function editionManagers(
  standings: StandingsEntry[], points: PointsEntry[], facts: JourneyFacts | null, gw: number,
): WeeklyManager[] {
  const previous = standings.filter(row => row.gw === gw - 1);
  return standings.filter(row => row.gw === gw).sort((a, b) => a.position - b.position).map(row => {
    const total = points.find(p => p.gw === gw && p.name === row.name)?.points;
    const before = points.find(p => p.gw === gw - 1 && p.name === row.name)?.points;
    const lastPosition = previous.find(p => p.name === row.name)?.position;
    const performance = facts?.performances.find(p => p.gw === gw && p.name === row.name) ?? null;
    const weekly = total !== undefined && (gw === 1 || before !== undefined)
      ? total - (before ?? 0)
      : performance?.points;
    return {
      name: row.name,
      position: row.position,
      movement: lastPosition === undefined ? null : lastPosition - row.position,
      total: Number.isFinite(total) ? total! : null,
      points: Number.isFinite(weekly) ? weekly! : null,
      performance,
    };
  });
}

function extreme<T>(rows: T[], value: (row: T) => number, direction: 1 | -1) {
  if (!rows.length) return [];
  const target = direction === 1 ? Math.max(...rows.map(value)) : Math.min(...rows.map(value));
  return rows.filter(row => value(row) === target);
}

export function weeklyNews(managers: WeeklyManager[], transfers: Transfer[], gw: number) {
  const scored = managers.filter(row => row.points !== null);
  const high = extreme(scored, row => row.points!, 1);
  const low = extreme(scored, row => row.points!, -1);
  const risers = extreme(managers.filter(row => (row.movement ?? 0) > 0), row => row.movement!, 1);
  const fallers = extreme(managers.filter(row => (row.movement ?? 0) < 0), row => row.movement!, -1);
  const players = managers.flatMap(row => (row.performance?.players ?? []).map(player => ({
    ...player, manager: row.name,
  })));
  const stars = extreme(players, row => row.points, 1);
  const benched = managers.flatMap(row => (row.performance?.bench ?? []).map(player => ({...player, manager: row.name})));
  const missed = extreme(benched.filter(player => player.points > 0), player => player.points, 1);
  const scoredTransfers = transfers.filter(row =>
    row.waiverGw === gw && row.scoredGw === gw && Number.isFinite(row.netPts) &&
    Number.isFinite(row.playerInPts) && Number.isFinite(row.playerOutPts),
  );
  return {
    high, low, risers, fallers, stars, missed,
    best: extreme(scoredTransfers.filter(row => row.netPts > 0), row => row.netPts, 1),
    worst: extreme(scoredTransfers.filter(row => row.netPts < 0), row => row.netPts, -1),
  };
}

export type GazetteBracketRow = {
  name: string;
  rank: number;
  movement: number | null;
  weeklyPoints: number;
  total: number;
};
export type GazetteBracketTable = {
  number: number;
  label: string;
  startGw: number;
  endGw: number;
  gw: number;
  rows: GazetteBracketRow[];
};

/** Reconstruct the bracket as it stood in the edition week, not today's bracket export. */
export function editionBracketStandings(
  standings: StandingsEntry[], points: PointsEntry[], brackets: {startGw: number; endGw: number; label: string}[], gw: number,
): GazetteBracketTable | null {
  const index = brackets.findIndex(bracket => gw >= bracket.startGw && gw <= bracket.endGw);
  if (index < 0) return null;
  const bracket = brackets[index];
  const names = [...new Set(standings.filter(row => row.gw === gw).map(row => row.name))];
  if (!names.length) return null;
  const score = (name: string, week: number) => week === 0 ? 0 : points.find(row => row.name === name && row.gw === week)?.points;
  const entries = names.map(name => {
    const total = score(name, gw), base = score(name, bracket.startGw - 1), before = score(name, gw - 1);
    return {name, total, base, before};
  });
  if (entries.some(row => !Number.isFinite(row.total) || !Number.isFinite(row.base) || !Number.isFinite(row.before))) return null;
  const all = entries.map(row => ({name: row.name, total: row.total! - row.base!, previous: row.before! - row.base!, weeklyPoints: row.total! - row.before!}));
  const rank = (value: number, field: 'total' | 'previous') => 1 + all.filter(row => row[field] > value).length;
  const rows = all.map(row => {
    const currentRank = rank(row.total, 'total');
    return {name: row.name, total: row.total, weeklyPoints: row.weeklyPoints, rank: currentRank,
      movement: gw === bracket.startGw ? null : rank(row.previous, 'previous') - currentRank};
  }).sort((a,b) => a.rank - b.rank || a.name.localeCompare(b.name));
  return {number: index + 1, label: bracket.label, startGw: bracket.startGw, endGw: bracket.endGw, gw, rows};
}
