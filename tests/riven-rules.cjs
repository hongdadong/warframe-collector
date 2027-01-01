const assert = require('node:assert/strict');
global.window = {};
require((process.env.WF_STAGE || '../assets/data')+'/rivens.js');
const {rules, families} = window.WF_DATA.rivens;
assert.deepEqual(rules.combos, require('../data/rules/riven.json').combos);
assert.equal(rules.disposition, 1.2);
assert(families.length > 0);
for (const {type, variants} of families) {
  assert(rules.stats[type]?.length);
  for (const v of variants) {
    assert.equal(v.disp, undefined, v.id);
  }
}
const byId = new Map(families.map((f) => [f.id, f]));
assert.deepEqual(
  byId.get('shotgun:bubonico')?.variants.map((v) => v.en).sort(),
  ['Bubonico', 'Coda Bubonico']
);
assert.equal(byId.get('rifle:bubonico'), undefined);
assert.ok(byId.has('melee:dex_dakra'));
assert.ok(byId.has('rifle:mutalist_cernos'));
assert.ok(byId.has('rifle:proboscis_cernos'));
assert.ok(byId.has('rifle:mutalist_quanta'));
assert.ok(byId.get('pistol:afuris')?.variants.some((v) => v.en === 'Dex Furis'));
for (const kit of ['catchmoon', 'gaze', 'rattleguts', 'tombfinger', 'sporelacer', 'vermisplicer']) {
  assert.ok(byId.has(`pistol:${kit}`), `Missing kitgun riven family: ${kit}`);
}
const allMeleeNames = new Set(
  families.filter((f) => f.type === 'melee').flatMap((f) => f.variants.map((v) => v.en))
);
for (const part of ['Jayap', 'Korb', 'Ekwana Jai', 'Vargeet Jai']) {
  assert.ok(!allMeleeNames.has(part), `Non-weapon Zaw part leaked into rivens: ${part}`);
}
for (const pool of Object.values(rules.stats)) {
  const keys=new Set(pool.map(s=>s.key));
  for(const s of pool){
    assert(Number.isFinite(s.b) && s.name);
    for(const [a,b] of s.pairs||[]) assert(keys.has(a)&&keys.has(b));
  }
}
console.log(families.length,'families');

// Exercise the actual browser functions for every legal weapon, rank, layout and sign.
window.WF = {};
require('../assets/app/rivenMath.js');
const {statPool, calcStatRange} = window.WF.rivenMath;
const layouts = {'2+0-':[.99,0], '2+1-':[1.2375,-.495], '3+0-':[.75,0], '3+1-':[.9375,-.75]};
const keysFor = id => {
  const fam=byId.get(id);
  return statPool(rules,fam,fam.variants[0]).map(x=>x.key);
};
for (const [id, unavailable] of Object.entries({
  'rifle:ignis':['imp','punc','slash'],
  'shotgun:sweeper':['rec','zoom','ammo','sp_holster'],
  'pistol:burst_laser':['zoom','ammo','rec'],
  'pistol:grimoire':['mag','rld','ammo','zoom','sp_ammoeff','sp_holster'],
  'melee:deconstructor':['cgain','ic','heff','fin','slide','cdur','sp_heavydmg','sp_windup'],
  'melee:akaten':['heff','slide'],
})) {
  const pool=keysFor(id);
  for(const k of unavailable) assert(!pool.includes(k), id+' '+k);
}
for (const [family, names] of [
  ['rifle:laser_rifle', ['LaserRifle', 'PrimeLaserRifle']],
  ['pistol:grimoire', ['TnGrimoire']],
]) {
  const ids = byId.get(family).variants.map(v => v.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const name of names) assert(ids.some(id => id.endsWith('/' + name)), name);
}
assert(byId.has('melee:vinquibus') && byId.has('rifle:vinquibus'));
let ranges=0,variants=0;
for (const fam of families) for (const variant of fam.variants) {
  variants++;
  const pool=statPool(rules,fam,variant);
  assert.equal(new Set(pool.map(x=>x.key)).size,pool.length);
  assert(pool.some(x=>x.canNeg));
  for (const st of pool) {
    if (st.recipe) assert(!st.canNeg);
    for (const [layout,multipliers] of Object.entries(layouts)) {
      for (const neg of [false,true]) {
        const m=multipliers[Number(neg)];
        if (!m || (neg ? !st.canNeg : st.curseOnly)) continue;
        for(let rank=0;rank<=8;rank++) {
          const got=calcStatRange(st,rules.disposition,neg,rules.combos[layout],rank,variant.bow);
          const base=st.b * (rank+1) * (st.unit==='%' ? 1000 : 10) * (st.key==='fr' && variant.bow ? 2 : 1);
          const center=base * 1.2 * m;
          const offset=st.unit==='x'?1:0;
          assert(Math.abs(got.min-(offset+center-Math.abs(center)/10))<1e-9);
          assert(Math.abs(got.max-(offset+center+Math.abs(center)/10))<1e-9);
          assert(got.min<got.max);
          ranges++;
        }
      }
    }
  }
}
console.log(variants, 'variants,', ranges, 'ranges');
