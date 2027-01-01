const assert = require('node:assert/strict');
global.window = {};
require((process.env.WF_STAGE || '../assets/data')+'/core-data.js');
const items = window.WF_DATA.equipment;
const complete = items.filter(x => /^(赤毒|信条|终幕)·/.test(x.n));
assert.ok(complete.length >= 51);
for (const x of complete) assert.deepEqual(x.parts, [], x.n);
for (const [name, category, slots] of [
  ['克拉莫阿棱镜', 9, ['prism', 'scaffold', 'brace']],
  ['帕拉恐鸟', 4, ['model', 'core', 'gyro', 'bracket']],
  ['捕月', 2, ['chamber', 'grip', 'loader']],
  ['多克拉姆', 3, ['strike', 'grip', 'link']],
]) {
  const item = items.find(x => x.n === name && x.c === category);
  assert.deepEqual(item.parts.map(p => p[0]), slots);
  for (const p of item.parts.slice(1)) assert.ok(p[3].length > 1);
}
assert.equal(items.filter(x => x.n === '捕月').length, 1);
assert.deepEqual(items.find(x => x.n === '捕月').cats, [1, 2]);
assert.ok(items.find(x => x.n === '捕月').parts[1][3].length >= 10);
const inCat = c => items.filter(x => (x.cats ? x.cats.includes(c) : x.c === c));
assert.ok(inCat(1).some(x => x.n === '捕月'));
assert.ok(inCat(2).some(x => x.n === '捕月'));
assert.ok(inCat(1).filter(x => x.cats).length >= 6);
assert.ok(inCat(2).filter(x => x.cats).length >= 6);
assert.doesNotMatch(JSON.stringify(items), /索拉里斯之声 · 工具|夜羽 \/ 索拉里斯之声 · 组装/);
assert.equal(items.filter(x=>x.n==='针尖鼻').length,1);
for (const x of items.filter(x=>x.id.includes('/HoverboardParts/'))) {
  assert.deepEqual(x.parts.map(p=>p[0]),['board','reactor','nose','jet']);
  for (const part of x.parts.slice(1)) assert.ok(part[3].length>=5);
}
for (const en of ['Voidrig','Bonewidow']) {
  assert.deepEqual(items.find(x=>x.en===en).parts.map(p=>p[2].split(' ').pop()),['蓝图','机舱','外壳','引擎','武器舱']);
}
for (const en of ['Zenistar','Azima','Braton','Lato','Skiajati','Grimoire','Veritux','Imperator']) {
  assert.deepEqual(items.find(x=>x.en===en).parts,[]);
}
const partsOf = name => items.find(x=>x.en===name).parts;
for (const x of items) {
  assert.equal(new Set(x.parts.map(p=>p[0])).size,x.parts.length, '重复部件计数 '+x.en);
  for (const p of x.parts) {
    if (p[3]) {
      assert.equal(new Set(p[3].map(o=>o[0])).size,p[3].length,x.en);
      assert.ok(p[3].every(([id,name])=>id.startsWith('/Lotus/') && name && name!=='蓝图'));
    }
    if (p[4]) assert.equal(typeof p[4],'string',x.en);
  }
}
assert.equal(partsOf('Ash')[2][2],'头部神经光元');
assert.equal(partsOf('Ash')[2][4],'GenericWarframeHelmet.webp');
assert.equal(partsOf('Ash')[0][2],'蓝图');
assert.equal(partsOf('Ash')[1][2],'机体');
for (const name of ['Pride','Wrath']) assert.equal(partsOf(name).filter(p=>p[2]==='刀刃').length,2);
assert.equal(partsOf('Chroma').filter(p=>p[2]==='头部神经光元').length,2);
const indexed=new Map(items.map(x=>[x.id,x]));
const expected=require('./weapon-dependencies.json');
for(const [id, inputs] of Object.entries(expected)) {
  const item=indexed.get(id);
  assert.ok(item, id);
  for(const [key,count] of Object.entries(inputs)){
    assert.equal(item.parts.find(p=>p[0]===key)?.[1],count,item.en);
    assert.equal(item.parts.find(p=>p[0]===key)[2],indexed.get(key).n,item.en);
  }
}
assert.equal(Object.keys(expected).length,46);
assert.equal(items.find(x=>x.en==='Sevagoth').s,'');
const arcanes=window.WF_DATA.arcanes;
assert.ok(arcanes.every(a=>(a.fx.match(/赋能复活次数 \+1/g)||[]).length<=1));
assert.ok(arcanes.every(a=>a.type && typeof a.pack==='string'));
const energize=arcanes.find(a=>a.en==='Arcane Energize');
assert.equal(energize.type,'战甲赋能');
assert.equal(energize.pack,'夜灵');
