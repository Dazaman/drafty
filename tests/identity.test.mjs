import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyTeams, splitJourneyHeadline, teamLabel } from '../src/lib/identity.ts';

const managers = [
  { id: 1, name: 'Danial', fullName: 'Danial Azam', teamName: 'United (A)' },
  { id: 2, name: 'Babar', fullName: 'Babar Memon', teamName: 'United' },
];

test('team names are associated with their manager without duplicating existing labels', () => {
  assert.equal(teamLabel('United (A)', managers), 'United (A) (Danial)');
  assert.equal(identifyTeams('United (A) won; United (Babar) followed.', managers), 'United (A) (Danial) won; United (Babar) followed.');
  assert.equal(identifyTeams('Unitedness is not a team.', managers), 'Unitedness is not a team.');
  assert.equal(teamLabel('United', [...managers, {...managers[1], id: 3}]), 'United');
});

test('headline and deck split without dropping either part', () => {
  assert.deepEqual(splitJourneyHeadline('Strength in numbers: seven players chip in'), {title:'Strength in numbers', deck:'seven players chip in'});
  assert.deepEqual(splitJourneyHeadline('A short headline'), {title:'A short headline', deck:''});
});
