const assert = require('node:assert/strict');
global.window = {WF_DATA:{},dispatchEvent(){}};
const memory = new Map();
global.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
require('../assets/app/store.js');
let s=window.WF.createStore();
assert.equal(s.prefs.marketMode,'');
assert.equal(s.getPrice('ash_prime_set'),null);
s.setEquipmentMastery('orphan',true);
s.setArcaneQty('other',2);
memory.set('tenno_save','{');
s=window.WF.createStore();
assert.ok(s.recovery);
assert.equal(s.getEquipment('orphan').m,1);
s=window.WF.createStore();
assert.equal(s.recovery,'');
assert.equal(s.getEquipment('orphan').m,1);
s.prefs.marketMode='cdn';
s.setPrice('test',{p:31});
s.prefs.marketMode='git';
assert.equal(s.getPrice('test'),null);
s.prefs.marketMode='cdn';
assert.equal(s.getPrice('test').p,31);
s.prefs.marketMetric='min_price';
assert.equal(s.getPrice('test'),null);
s.setEquipmentPart('orphan','chassis',2);
assert.deepEqual(s.getEquipment('orphan').parts,{chassis:2});
s.setEquipmentPart('orphan','chassis',0);
assert.equal(s.getEquipmentSlot('orphan','parts','chassis'),null);
require(require('node:path').resolve(process.env.WF_STAGE || 'assets/data','core-data.js'));
const db=window.WF_DATA;
const moteId='/Lotus/Weapons/Sentients/OperatorAmplifiers/SentTrainingAmplifier/SentAmpTrainingBarrel';
const siroccoId='/Lotus/Weapons/Operator/Pistols/DrifterPistol/DrifterPistolPlayerWeapon';
const catchmoonId='/Lotus/Weapons/SolarisUnited/Secondary/SUModularSecondarySet1/Barrel/SUModularSecondaryBarrelAPart';
assert.deepEqual(db.equipment.filter(x=>x.n.startsWith('微尘')).map(x=>[x.id,x.n]),[[moteId,'微尘增幅器']]);
assert.ok(db.arcanes.some(x=>x.n==='赋能·冰暴'));
assert.ok(db.equipment.some(x=>x.id===siroccoId && x.c===9));
assert.ok(db.equipment.some(x=>x.id===catchmoonId && x.c===2));
assert.ok(db.equipment.every(x=>!x.id.endsWith(':secondary')));
assert.equal(db.aliases,undefined);
assert.equal(db.legacyMap,undefined);
assert.ok(db.equipment.every(x=>x.legacy===undefined));
assert.ok(db.arcanes.every(x=>x.legacy===undefined));

const chroma = db.equipment.find(item => item.en === 'Chroma');
const [own, volt] = chroma.parts.filter(part => part[2] === '头部神经光元');
s.setEquipmentPart(chroma.id, own[0], 1);
assert.equal(s.getEquipmentSlot(chroma.id, 'parts', volt[0]), null);
assert.equal(s.getEquipmentSlot(chroma.id, 'parts', own[0]), 1);
const before = JSON.stringify(s.save);
localStorage.setItem=()=>{throw Error('quota')};
for(const change of [
  ()=>s.setModOwned('new',true),()=>s.setEquipmentMastery('new',true),
  ()=>s.setEquipmentPart('new','test',1),()=>s.setEquipmentChoice('new','test','id'),
  ()=>s.setArcaneQty('new',21),()=>{s.save.xp[1]=1;return s.persistSave()}
]){
  assert.equal(change(),false);
  assert.equal(JSON.stringify(s.save),before);
}
