import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { csvParse } from 'd3';
import { mapPoints, mapStandings } from '../src/lib/league.ts';
import { mapTransfer } from '../src/lib/transfers.ts';
import { journeyEditorialStory, prepareJourneyLead } from '../src/lib/journeyEditorial.ts';

const json = name => JSON.parse(fs.readFileSync(`public/${name}`, 'utf8'));
const csv = (name, map) => csvParse(fs.readFileSync(`public/data/${name}`, 'utf8'), map);
const config = json('data/config.json'), facts = json('data/journey.json');
const archive = json('editorials.json'), brackets = json('data/brackets.json');
const data = csv('standings_ts.csv', mapStandings), points = csv('cumm_points.csv', mapPoints);
const options = gw => ({data, points, facts, config, brackets, archive, transfers: gw === 1 ? [] : csv(`blunders_${gw-1}.csv`, mapTransfer), gw, first: 1});

test('every archived gameweek displays its authored manager-led journey headline', () => {
  for (let gw = 1; gw <= 15; gw++) {
    const story = journeyEditorialStory(options(gw));
    assert.equal(story.editorial, true, `GW ${gw}`);
    assert.ok(story.performance && story.title.includes(story.performance.name), `GW ${gw}: ${story.title}`);
    assert.equal(story.title, archive.editions.find(item => item.gw === gw).journeyLead.headline);
  }
});

test('a selected manager gets their report and corrected data invalidates the article', () => {
  const input = options(4);
  const selected = journeyEditorialStory({...input, selected:'Babar'});
  assert.equal(selected.editorial, true);
  assert.ok(selected.title.includes('Babar'));
  const corrected = input.points.map(row => row.gw === 4 && row.name === 'Babar' ? {...row, points:row.points+1} : row);
  const stale = journeyEditorialStory({...input, points:corrected, selected:'Babar'});
  assert.equal(stale.editorial, false);
  assert.ok(stale.title.includes('Babar'));
});


test('publishing generates a featured headline, preserves a valid custom lead, and rejects invalid leads', () => {
  for (let gw = 1; gw <= 15; gw++) {
    const generated = prepareJourneyLead(data, facts, gw);
    assert.ok(generated.headline.includes(generated.manager), `GW ${gw}`);
    assert.ok(generated.headline.length <= 160, `GW ${gw}`);
    const custom = archive.editions.find(item => item.gw === gw).journeyLead;
    assert.deepEqual(prepareJourneyLead(data, facts, gw, custom), custom);
  }
  assert.throws(() => prepareJourneyLead(data, facts, 1, {manager:'Kumail', headline:'A headline without the manager'}));
  assert.throws(() => prepareJourneyLead(data, facts, 1, {manager:'Babar', headline:'Babar in the headlines'}));
  const withoutLineup = prepareJourneyLead(data, null, 1);
  assert.equal(withoutLineup.manager, 'Kumail');
  assert.ok(withoutLineup.headline.includes('Kumail'));
});

test('an unfinished editorial is not reused as a finished journey story', () => {
  const input = options(16);
  const finishedConfig = {...input.config, datasetSeason:{...input.config.datasetSeason, lastFinishedGw:16}};
  const result = journeyEditorialStory({...input, config:finishedConfig});
  assert.equal(result.editorial, false);
});
