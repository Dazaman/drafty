// Read the published edition data and validate AI-written articles without an API key.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { csvParse } from "d3";
import { editionManagers, editionBracketStandings, completedEditions, weeklyNews } from "../src/lib/news.ts";
import { mapTransfer } from "../src/lib/transfers.ts";
import { mapPoints, mapStandings, buildBrackets } from "../src/lib/league.ts";
import { prepareJourneyLead } from "../src/lib/journeyEditorial.ts";
import { editorialBenchEvidence, editorialSourceKey, validEditorial } from "../src/lib/editorial.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root,"public/data");
const archivePath = path.join(root,"public/editorials.json");
const readJson = name => JSON.parse(fs.readFileSync(path.join(dataDir,name),"utf8"));
const readCsv = (name, mapper) => csvParse(fs.readFileSync(path.join(dataDir,name),"utf8"),mapper);
const config = readJson("config.json");
const standings = readCsv("standings_ts.csv",mapStandings);
const points = readCsv("cumm_points.csv",mapPoints);
const facts = readJson("journey.json");
const completed = completedEditions(standings,config.datasetSeason?.lastFinishedGw ?? 0);
const liveGw = config.datasetSeason?.currentGameweek;
const provisionalGw = liveGw > (config.datasetSeason?.lastFinishedGw ?? 0) && standings.some(row => row.gw === liveGw) ? liveGw : null;
const editions = provisionalGw ? [provisionalGw, ...completed] : completed;
const periods = buildBrackets(config,readJson("brackets.json"),Math.max(...standings.map(row=>row.gw)));
const archive = fs.existsSync(archivePath) ? JSON.parse(fs.readFileSync(archivePath,"utf8")) : {version:1,editions:[]};
function context(gw) {
  if (!editions.includes(gw)) throw new Error(`GW ${gw} has no published gameweek scores.`);
  const managers = editionManagers(standings,points,facts,gw);
  let transfers = [];
  {
    const name = `blunders_${gw}.csv`;
    if (fs.existsSync(path.join(dataDir,name))) transfers = readCsv(name,mapTransfer).filter(row=>row.scoredGw===gw);
  }
  const podium = periods.find(period=>period.endGw===gw && period.status==="completed" && period.available);
  const teams = podium?.teams.slice(0,2) ?? [];
  const bracket = teams.length===2 ? {
    label:`BRACKET ${podium.number} FINAL`,
    headline:`${teams[0].fullName || teams[0].name} takes the honours`,
    detail:`${teams[0].points} pts · Runner-up ${teams[1].fullName || teams[1].name}, ${teams[1].points} pts.`,
  } : undefined;
  return {season:config.datasetSeason.label, leagueCode:config.leagueCode, gw, provisional:gw === provisionalGw, sourceKey:editorialSourceKey(managers,transfers,bracket), managers, transfers, bracket, bracketTable:editionBracketStandings(standings,points,config.brackets,gw), awards:weeklyNews(managers,transfers,gw)};
}
const [command="context", week, input] = process.argv.slice(2);
if (command==="list") {
  console.log(JSON.stringify(editions.map(gw=>{
    const c=context(gw);
    return {gw,season:c.season,status:archive.editions.some(e=>Boolean(e.provisional)===c.provisional && validEditorial(e,c.season,c.leagueCode,gw,c.sourceKey,c.managers.map(m=>m.name)) && (e.bracketEvidence === undefined || JSON.stringify(e.bracketEvidence) === JSON.stringify(c.bracketTable)) && (e.benchEvidence === undefined || e.benchEvidence === editorialBenchEvidence(c.managers)))?"published":"missing-or-stale"};
  }),null,2));
} else if (command==="context") {
  console.log(JSON.stringify(context(Number(week ?? editions[0])),null,2));
} else if (command==="publish") {
  const c=context(Number(week));
  const editorial=JSON.parse(fs.readFileSync(input,"utf8"));
  if (Boolean(editorial.provisional)!==c.provisional) throw new Error(c.provisional ? "This gameweek is unfinished: editorial must include provisional: true." : "Gameweek is complete: remove provisional flag and review the final scores.");
  if (!validEditorial(editorial,c.season,c.leagueCode,c.gw,c.sourceKey,c.managers.map(m=>m.name))) throw new Error("Editorial metadata, evidence fingerprint, article lengths or manager coverage do not match the published edition.");
  if (editorial.bracketEvidence !== undefined && JSON.stringify(editorial.bracketEvidence)!==JSON.stringify(c.bracketTable)) throw new Error("Bracket standings have changed; refresh the context and review the article.");
  if (editorial.benchEvidence !== undefined && editorial.benchEvidence !== editorialBenchEvidence(c.managers)) throw new Error("Bench scores have changed; refresh the context and review the article.");
  editorial.bracketEvidence=c.bracketTable;
  editorial.benchEvidence=editorialBenchEvidence(c.managers);
  editorial.journeyLead=prepareJourneyLead(standings,facts,c.gw,editorial.journeyLead);
  archive.editions=archive.editions.filter(e=>!(e.season===c.season&&e.leagueCode===c.leagueCode&&e.gw===c.gw));
  archive.editions.push(editorial);
  archive.editions.sort((a,b)=>a.season.localeCompare(b.season)||a.leagueCode-b.leagueCode||a.gw-b.gw);
  const temp=archivePath+".tmp";
  fs.writeFileSync(temp,JSON.stringify(archive,null,2)+"\n");
  fs.renameSync(temp,archivePath);
  console.log(`Validated and saved GW ${c.gw} editorial and journey headline to public/editorials.json.`);
} else throw new Error("Usage: node scripts/gazette-editorial.mjs list | context [GW] | publish GW JSON_FILE");
