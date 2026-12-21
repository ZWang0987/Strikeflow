// Model the browser's file handle with a temporary real JSON file.
// A failed write or a concurrent edit must leave the last good bytes intact.
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const env = vm.createContext({});
for (const file of ['tuning','stats', 'master'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', file + '.js'), 'utf8'), env);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'strikeflow-'));
const target = path.join(tmp, 'roster.json');
// Validate the real master, then isolate the empty-file test from its players.
const shipped=env.masterData(fs.readFileSync(path.join(__dirname,'../Master-Roster.json'),'utf8'));
fs.writeFileSync(target, JSON.stringify({...shipped,active:0,players:[]}));
const read = () => fs.readFileSync(target, 'utf8');
let fail = false;
const handle = {
  async getFile() {
    return { size: fs.statSync(target).size, text: read };
  },
  async createWritable() {
    let raw;
    return {
      async write(text) {
        raw = text;
        if (fail) throw Error('full');
      },
      async close() {
        fs.writeFileSync(target, raw);
      },
      async abort() {
        raw = null;
      },
    };
  },
};
async function test() {
  const initial = read(),
    data = env.masterData(initial);
  assert.equal(data.players.length, 0);
  const make = (name, num) =>
    env.upgradeProfile({
      name,
      num,
      hair: 1,
      boots: 1,
      skin: 1,
      traits: ['outside'],
      ratings: env.buildRatings(),
    });
  const player = make('Star', 7);
  player.traits.push('adaptability');
  const legacy = make('Classic', 18);
  delete legacy.ratings.carry;
  delete legacy.ratings.passAccuracy;
  legacy.ratings.passing = 128;
  assert.equal(env.masterData(JSON.stringify({...data,players:[legacy]})).players[0].ratings.passAccuracy,128);
  legacy.ratings.speed=122;
  assert.equal(env.masterData(JSON.stringify({...data,players:[legacy]})).players[0].ratings.carry,122);
  player.ratings.carry = 163;
  const r = env.mergeMaster(data, [player], true);
  assert.equal(r.added, 1);
  await env.writeMaster(handle, initial, JSON.stringify(r.data));
  const saved = read(),
    loaded = env.masterData(saved);
  assert.ok(loaded.players[0].traits.includes('adaptability'));
  assert.equal(env.adjusted(loaded.players[0], 'GK').carry, 163);
  player.ratings.tec = 200;
  const result = env.mergeMaster(loaded, [player, make('Sky', 12)], true);
  assert.equal(result.updated, 1);
  assert.equal(result.added, 1);
  await env.writeMaster(handle, saved, JSON.stringify(result.data));
  const synced = read(),
    list = env.masterData(synced);
  assert.equal(list.players[0].ratings.tec, 200);
  assert.equal(list.players[0].ratings.carry,163);
  assert.equal(list.players[1].name, 'Sky');
  const duplicate = env.mergeMaster(list, [make('Niko', 12)], true);
  assert.equal(duplicate.conflicts[0], 12);
  assert.equal(duplicate.data.players[1].name, 'Sky');
  assert.equal(env.mergeMaster(list, [make('Star', 7)]).updated, 0);
  await assert.rejects(env.writeMaster(handle, initial, saved), /changed/);
  fail = true;
  await assert.rejects(env.writeMaster(handle, synced, 'broken'), /full/);
  assert.equal(read(), synced);
  assert.throws(() => env.masterData('{"players":[]}'));
  assert.throws(() => env.masterData(JSON.stringify({ ...data, players: [player, player] })));
  console.log(
    'Master JSON passed: file round trip, single add, merge, edit, duplicate number, malformed file, concurrent change and failed write.'
  );
}
test().finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
