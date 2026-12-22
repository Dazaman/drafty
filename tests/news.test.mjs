import test from "node:test";
import assert from "node:assert/strict";
import { completedEditions, editionBracketStandings, editionManagers, weeklyNews } from "../src/lib/news.ts";

const standings = [
  {name:"Ali",gw:1,position:1}, {name:"Danial",gw:1,position:2},
  {name:"Ali",gw:2,position:2}, {name:"Danial",gw:2,position:1},
  {name:"Ali",gw:3,position:1},
];
test("only completed, published weeks receive editions", () => {
  assert.deepEqual(completedEditions(standings, 2), [2, 1]);
  assert.deepEqual(completedEditions(standings, 0), []);
});
test("missed opportunity honours the highest benched player and preserves ties", () => {
  const managers = [
    {name:"A", performance:{players:[], bench:[{name:"First",points:15}]}},
    {name:"B", performance:{players:[], bench:[{name:"Second",points:15},{name:"Third",points:9}]}},
    {name:"C", performance:null},
  ];
  assert.deepEqual(weeklyNews(managers,[],16).missed.map(p=>[p.name,p.manager,p.points]), [["First","A",15],["Second","B",15]]);
});
test("GW16 identifies Feroze's benched Fernandes", async () => {
  const fs = await import('node:fs');
  const facts = JSON.parse(fs.readFileSync('public/data/journey.json','utf8'));
  const managers = facts.performances.filter(p=>p.gw===16).map(performance=>({name:performance.name,performance}));
  assert.deepEqual(weeklyNews(managers,[],16).missed.map(({name,manager,points})=>({name,manager,points})), [{name:'B.Fernandes',manager:'Feroze',points:15}]);
});
test("weekly scoring uses the difference in cumulative points, with ties preserved", () => {
  const points = [
    {name:"Ali",gw:1,points:40}, {name:"Danial",gw:1,points:30},
    {name:"Ali",gw:2,points:90}, {name:"Danial",gw:2,points:80},
  ];
  const managers = editionManagers(standings, points, null, 2);
  const news = weeklyNews(managers, [], 2);
  assert.equal(news.high.length, 2);
  assert.equal(news.high[0].points, 50);
  assert.equal(news.risers[0].name, "Danial");
  assert.equal(news.fallers[0].name, "Ali");
  assert.equal(editionManagers(standings, points.filter(row => row.gw === 2), null, 2)[0].points, null);
});
test("transfer awards include only moves effective in the scoring gameweek and preserve ties", () => {
  const move = {team:"A",waiverGw:2,scoredGw:2,playerInPts:10,playerOutPts:0,netPts:10};
  const news = weeklyNews([], [
    move, {...move,team:"B"}, {...move,scoredGw:3,netPts:50},
    {...move,team:"C",playerInPts:0,playerOutPts:8,netPts:-8},
    {...move,team:"D",waiverOrFree:"f",playerInPts:1,playerOutPts:9,netPts:-8},
    {...move,playerInPts:NaN,netPts:-20}, {...move,netPts:0}
  ], 2);
  assert.deepEqual(news.best.map(row=>row.team), ["A","B"]);
  assert.deepEqual(news.worst.map(row=>row.team), ["C","D"]);
  assert.ok(news.worst.every(row=>row.netPts === -8));
  assert.equal(weeklyNews([], [move], 3).best.length, 0);
});


test("bracket table uses edition-week totals, weekly contributions and bracket movement", () => {
  const rows = [
    {name:"Ali",gw:2,points:100}, {name:"Danial",gw:2,points:90}, {name:"Bea",gw:2,points:90},
    {name:"Ali",gw:3,points:130}, {name:"Danial",gw:3,points:140}, {name:"Bea",gw:3,points:130},
    {name:"Ali",gw:4,points:180}, {name:"Danial",gw:4,points:170}, {name:"Bea",gw:4,points:180},
    {name:"Ali",gw:5,points:999}, {name:"Danial",gw:5,points:999}, {name:"Bea",gw:5,points:999},
  ];
  const week = ["Ali", "Danial", "Bea"].flatMap(name=>[{name,gw:3,position:1},{name,gw:4,position:1}]);
  const bracket = [{startGw:3,endGw:5,label:"GW 3–5"}];
  const opening = editionBracketStandings(week,rows,bracket,3);
  assert.deepEqual(opening.rows.map(({name,rank,total,weeklyPoints,movement})=>({name,rank,total,weeklyPoints,movement})), [
    {name:"Danial",rank:1,total:50,weeklyPoints:50,movement:null},
    {name:"Bea",rank:2,total:40,weeklyPoints:40,movement:null},
    {name:"Ali",rank:3,total:30,weeklyPoints:30,movement:null},
  ]);
  const next = editionBracketStandings(week,rows,bracket,4);
  assert.deepEqual(next.rows.map(({name,rank,total,weeklyPoints,movement})=>({name,rank,total,weeklyPoints,movement})), [
    {name:"Bea",rank:1,total:90,weeklyPoints:50,movement:1},
    {name:"Ali",rank:2,total:80,weeklyPoints:50,movement:1},
    {name:"Danial",rank:2,total:80,weeklyPoints:30,movement:-1},
  ]);
  assert.equal(editionBracketStandings(week,rows.filter(row=>!(row.name==="Bea" && row.gw===2)),bracket,4),null);
});

test("GW16 snapshot awards Alysson for Enciso and Elvedi for White", async () => {
  const fs = await import('node:fs');
  const {csvParse} = await import('d3');
  const {mapTransfer} = await import('../src/lib/transfers.ts');
  const moves = csvParse(fs.readFileSync('tests/fixtures/gw16-transfers.csv','utf8'),mapTransfer);
  const news = weeklyNews([],moves,16);
  assert.equal(news.best.length,1);
  assert.deepEqual([news.best[0].team,news.best[0].playerIn,news.best[0].playerOut,news.best[0].playerInPts,news.best[0].playerOutPts,news.best[0].netPts],['dazzoomzzoom','Alysson','Enciso',15,2,13]);
  assert.equal(news.worst.length,1);
  assert.deepEqual([news.worst[0].team,news.worst[0].playerIn,news.worst[0].playerOut,news.worst[0].playerInPts,news.worst[0].playerOutPts,news.worst[0].netPts],['Burp Cloth United','Elvedi','White',5,8,-3]);
  assert.equal(moves.length,17);
});
