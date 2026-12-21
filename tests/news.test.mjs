import test from "node:test";
import assert from "node:assert/strict";
import { completedEditions, editionManagers, weeklyNews } from "../src/lib/news.ts";

const standings = [
  {name:"Ali",gw:1,position:1}, {name:"Danial",gw:1,position:2},
  {name:"Ali",gw:2,position:2}, {name:"Danial",gw:2,position:1},
  {name:"Ali",gw:3,position:1},
];
test("only completed, published weeks receive editions", () => {
  assert.deepEqual(completedEditions(standings, 2), [2, 1]);
  assert.deepEqual(completedEditions(standings, 0), []);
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
test("transfer awards include only scored moves from the previous gameweek and preserve ties", () => {
  const move = {team:"A",waiverGw:1,nextGw:2,playerInPts:10,playerOutPts:0,netPts:10};
  const news = weeklyNews([], [
    move, {...move,team:"B"}, {...move,nextGw:3,netPts:50},
    {...move,playerInPts:0,playerOutPts:8,netPts:-8},
    {...move,playerInPts:NaN,netPts:-20}, {...move,netPts:0}
  ], 2);
  assert.deepEqual(news.best.map(row=>row.team), ["A","B"]);
  assert.equal(news.worst[0].netPts, -8);
  assert.equal(weeklyNews([], [move], 3).best.length, 0);
});
