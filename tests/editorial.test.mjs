import test from "node:test";
import assert from "node:assert/strict";
import { editorialBenchEvidence, editorialSourceKey, selectEditorial } from "../src/lib/editorial.ts";

const rows = [
  {name:"Ali",position:1,movement:1,total:99,points:55,performance:null},
  {name:"Danial",position:2,movement:-1,total:98,points:41,performance:null},
];
const article = {headline:"The headline",description:"The story"};
const edition = {
  season:"2026/2027", leagueCode:25129, gw:2,
  sourceKey:editorialSourceKey(rows,[]), lead:article, verdict:"The verdict",
  reports:{Ali:article,Danial:article},
};
test("a complete editorial matches the published gameweek and league",()=>{
  const archive={version:1,editions:[edition]};
  const args=["2026/2027",25129,2,edition.sourceKey,["Ali","Danial"]];
  assert.equal(selectEditorial(archive,...args),edition);
  assert.equal(selectEditorial(archive,"2027/2028",25129,2,edition.sourceKey,args[4]),null);
  assert.equal(selectEditorial(archive,"2026/2027",1,2,edition.sourceKey,args[4]),null);
  assert.equal(selectEditorial(archive,"2026/2027",25129,3,edition.sourceKey,args[4]),null);
  assert.equal(selectEditorial({version:1,editions:[{...edition,reports:{Ali:article}}]},...args),null);
});
test("corrected scores invalidate old copy while row order does not",()=>{
  assert.equal(editorialSourceKey([...rows].reverse(),[]),edition.sourceKey);
  const corrected=[{...rows[0],points:56,total:100},rows[1]];
  assert.notEqual(editorialSourceKey(corrected,[]),edition.sourceKey);
  assert.equal(selectEditorial({version:1,editions:[edition]},"2026/2027",25129,2,editorialSourceKey(corrected,[]),["Ali","Danial"]),null);
});

test("bracket-dependent editorials are invalidated when bracket evidence changes",()=>{
  const table={number:1,label:"GW 1–10",startGw:1,endGw:10,gw:2,rows:[{name:"Ali",rank:1,movement:1,weeklyPoints:55,total:99}]};
  const tagged={...edition,bracketEvidence:table};
  const archive={version:1,editions:[tagged]};
  assert.equal(selectEditorial(archive,"2026/2027",25129,2,edition.sourceKey,["Ali","Danial"],table),tagged);
  const corrected={...table,rows:[{...table.rows[0],total:100}]};
  assert.equal(selectEditorial(archive,"2026/2027",25129,2,edition.sourceKey,["Ali","Danial"],corrected),null);
});
test("reviewed bench evidence detects corrected player scores and preserves legacy editions",()=>{
  const evidenceRows=[{...rows[0],performance:{bench:[{id:7,name:"Fernandes",points:15}]}},rows[1]];
  const evidence=editorialBenchEvidence(evidenceRows);
  const tagged={...edition,benchEvidence:evidence};
  const args=["2026/2027",25129,2,edition.sourceKey,["Ali","Danial"],undefined];
  assert.equal(selectEditorial({version:1,editions:[tagged]},...args,evidence),tagged);
  const corrected=[{...evidenceRows[0],performance:{bench:[{id:7,name:"Fernandes",points:16}]}},rows[1]];
  assert.equal(selectEditorial({version:1,editions:[tagged]},...args,editorialBenchEvidence(corrected)),null);
  assert.equal(selectEditorial({version:1,editions:[edition]},...args,editorialBenchEvidence(corrected)),edition);
});
