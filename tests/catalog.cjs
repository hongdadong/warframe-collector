const assert = require('node:assert/strict');
global.window = { WF_DATA: {} };
require('../assets/app/catalog.js');

const owned = new Set();
const catalog = window.WF.createCatalog('items', x => x.cats || [x.c], x => owned.has(x.id));
assert.equal(catalog.countText(), '0/0');

const shared = { id: 'shared', cats: [0, 2] };
window.WF_DATA.items = [shared, { id: 'single', c: 0 }];
assert.equal(catalog.itemById('shared'), shared);
assert.deepEqual(catalog.groupIds(), ['0', '2']);
assert.equal(catalog.countText(0), '0/2');
owned.add('shared');
assert.equal(catalog.countText('0'), '1/2');
assert.equal(catalog.countText('2'), '1/1');
assert.equal(catalog.countText(), '1/2');

window.WF_DATA.items = [{ id: 'new', c: 3 }];
assert.equal(catalog.itemById('shared'), undefined);
assert.deepEqual(catalog.groupIds(), ['3']);
assert.deepEqual(catalog.filterBySub('0'), []);
assert.equal(catalog.countText(), '0/1');
