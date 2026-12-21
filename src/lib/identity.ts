import type { ManagerIdentity } from "./types";

/** Only attach a manager when the current configuration identifies the team unambiguously. */
export function teamLabel(team: string, managers: ManagerIdentity[] = []): string {
  const matches = managers.filter(manager => manager.teamName === team);
  return matches.length === 1 ? `${team} (${matches[0].name})` : team;
}

export function identifyTeams(text: string, managers: ManagerIdentity[] = []): string {
  const names = [...new Set(managers.map(manager => manager.teamName).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!names.length) return text;
  const pattern = names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "gu"), (match, offset: number) => {
    const label = teamLabel(match, managers);
    const suffix = label.slice(match.length);
    return suffix && !text.slice(offset + match.length).startsWith(suffix) ? label : match;
  });
}

export function splitJourneyHeadline(headline: string): { title: string; deck: string } {
  const match = headline.match(/^(.+?)(?:: | — |\. )(.+)$/);
  if (match) return { title: match[1], deck: match[2] };
  const clause = headline.match(/^(.{15,}?)(,? (?:but|as|after|despite) .+)$/i);
  return clause ? { title: clause[1], deck: clause[2].replace(/^,? /, "") } : { title: headline, deck: "" };
}
