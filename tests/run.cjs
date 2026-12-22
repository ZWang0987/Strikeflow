// Run with "node tests/run.cjs" from a clean checkout. No npm install needed.
// Use a separate JS context per suite, loading the same classic scripts as index.html.
require('./cpu-lineup.cjs');
require('./multiplayer.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
for (const suite of [
  'tactics',
  'aiShooting',
  'rules',
  'aerial',
  'takers',
  'keepers',
  'keeperBalance',
  'keeperMovement',
  'training',
  'precision',
  'directory',
  'scouting',
  'smallGames',
  'aiTackles',
  'finaltouch',
  'traits',
  'passing',
  'network',
  'models',
  'views',
  'roster',
  'profiles',
  'aimtest',
  'toggle',
  'regress',
]) {
  const files = [
    '../dist/tuning.js',
    '../dist/stats.js',
    '../dist/scouting.js',
    '../dist/squad.js',
    '../dist/match.js',
    '../dist/rig.js',
    '../dist/models.js',
    '../dist/gpu.js',
    '../dist/render.js',
    '../dist/duel.js',
    '../dist/lobby.js',
    'flight.js',
    suite + '.js',
  ];
  const context = vm.createContext({ console, require, atob, btoa });
  for (const file of files) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    vm.runInContext(source, context, { filename: file });
  }
}
console.log('All game checks passed.');
