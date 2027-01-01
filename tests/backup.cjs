const assert=require('node:assert/strict');
global.window={WF_DATA:{}};
global.localStorage={getItem(){return null},setItem(){}};
require('../assets/app/store.js');
const store=window.WF.createStore();
const original=JSON.stringify(store.save);
for(const bad of [{xp:Array(18).fill(99999999)},{caps:null},{rivens:[{stats:[{val:null}]}]},{equipment:{a:{parts:{a:-1}}}},{arcanes:{b:{q:'1'}}}]){
  assert.equal(store.importBackup({...store.save,...bad}),false);
  assert.equal(JSON.stringify(store.save),original);
}
const valid={...store.save,arcanes:{b:{q:1}}};
localStorage.setItem=()=>{throw new Error('quota')};
assert.equal(store.importBackup(valid),false);
assert.equal(JSON.stringify(store.save),original);
localStorage.setItem=()=>{};
assert.equal(store.importBackup(valid),true);
valid.arcanes.b.q=99;
assert.equal(store.getArcane('b').q,1);
for(const bad of [null, {}, {xp:Array(18).fill(0)}, {items:[],xp:Array(18).fill(0)}]) {
  assert.equal(store.importBackup(bad),false);
  assert.equal(store.getArcane('b').q,1);
}
