(function () {
  const SAVE_KEY = 'tenno_save';
  const PRICE_KEY = 'tenno_price_cache';
  const PREFS_KEY = 'tenno_prefs';

  const DEFAULT_CAPS = [
    720000, 618000, 455000, 726000, 18000, 29569, 29569, 75000, 60000,
    102000, 72000, 150000, 30000, 62000, 24000, 27000, 30000, 16000,
  ];

  const DEFAULT_XP = DEFAULT_CAPS.map(() => 0);

  function isNat(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function createEmptySave() {
    return {
      xp: DEFAULT_XP.slice(),
      caps: DEFAULT_CAPS.slice(),
      equipment: {},
      arcanes: {},
      mods: {},
      rivens: [],
    };
  }

  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function validCard(c) {
    if (!isPlainObject(c) || !['id','familyId','variantId','name','weaponName'].every(k =>
        typeof c[k] === 'string' && c[k].trim())) return false;
    if (!isNat(c.rank) || c.rank > 8 || !Array.isArray(c.stats) ||
        typeof c.combo !== 'string' || !/^[23]\+[01]-$/.test(c.combo)) return false;
    if (c.pol !== undefined && !['','madurai','vazarin','naramon'].includes(c.pol)) return false;
    if (c.mr !== undefined && (!isNat(c.mr) || c.mr < 8 || c.mr > 16)) return false;
    if (c.rolls !== undefined && !isNat(c.rolls)) return false;
    if (c.pinned !== undefined && typeof c.pinned !== 'boolean') return false;
    if (['tag','note'].some(k => c[k] !== undefined && typeof c[k] !== 'string')) return false;
    if (!c.stats.every(st => isPlainObject(st) && typeof st.key==='string' && st.key &&
        Number.isFinite(st.val) && typeof st.neg==='boolean')) return false;
    return c.stats.filter(st=>!st.neg).length===Number(c.combo[0]) &&
      c.stats.filter(st=>st.neg).length===Number(c.combo[2]) &&
      new Set(c.stats.map(st=>st.key)).size===c.stats.length &&
      c.stats.filter(st=>st.key.startsWith('sp_')).length<=1;
  }

  function validateSave(data) {
    if (!isPlainObject(data)) return false;
    if (!Array.isArray(data.xp) || data.xp.length !== 18 || !data.xp.every(isNat)) return false;
    if (data.caps !== undefined && (!Array.isArray(data.caps) || data.caps.length !== 18 || !data.caps.every((n) => isNat(n) && n > 0))) {
      return false;
    }
    if (!isPlainObject(data.equipment) || !isPlainObject(data.arcanes)) return false;
    if (data.mods !== undefined && !isPlainObject(data.mods)) return false;
    if (data.xp.some((value,i)=>value>(data.caps || DEFAULT_CAPS)[i])) return false;
    if (!isNat(data.xp.reduce((a,b)=>a+b,0))) return false;
    for (const group of [data.equipment,data.arcanes,data.mods || {}]) {
      if (!Object.values(group).every(item=>isPlainObject(item) &&
        (item.m===undefined || [0,1,true,false].includes(item.m)) &&
        (item.o===undefined || [0,1,true,false].includes(item.o)) &&
        (item.q===undefined || isNat(item.q)) &&
        (item.choices === undefined || (isPlainObject(item.choices) && Object.values(item.choices).every(v => typeof v === 'string'))) &&
        (item.parts===undefined || (isPlainObject(item.parts) && Object.values(item.parts).every(isNat))))) return false;
    }
    if (data.rivens !== undefined) {
      if (!Array.isArray(data.rivens) || !data.rivens.every(validCard)) return false;
      if (new Set(data.rivens.map(c=>c.id)).size !== data.rivens.length) return false;
    }
    return true;
  }

  function createStore() {
    let save = readJson(SAVE_KEY);
    const snapshotKey = SAVE_KEY + '_previous';
    let recovery = '';
    let locked = false;
    let raw;
    try { raw = localStorage.getItem(SAVE_KEY); } catch { locked = true; }
    if (raw != null && !validateSave(save)) {
      const backup = readJson(snapshotKey);
      if (validateSave(backup) && writeJson(SAVE_KEY + '_damaged', raw) && writeJson(SAVE_KEY, backup)) {
        recovery = '当前存档异常，已载入上一次有效快照。请核对进度并导出备份。';
        save = backup;
      } else {
        locked = true;
        save = createEmptySave();
      }
    }
    if (locked) recovery = '浏览器存档不可用，已暂停写入。请导入有效备份恢复。';
    if (save) save = Object.assign(createEmptySave(), save);
    let prices = readJson(PRICE_KEY) || {};
    const prefs = Object.assign(
      { layout: 'rows', marketMode: '', marketMetric: 'median', proxyPrefix: 'https://' },
      readJson(PREFS_KEY) || {}
    );

    if (!['', 'cdn', 'git', 'live', 'proxy'].includes(prefs.marketMode)) prefs.marketMode = '';
    if (!save) save = createEmptySave();

    let committed = JSON.stringify(save);
    function commit(candidate) {
      if (!validateSave(candidate)) return false;
      const previous = readJson(SAVE_KEY);
      if (validateSave(previous) && !writeJson(snapshotKey, previous)) return false;
      if (!writeJson(SAVE_KEY, candidate)) return false;
      committed = JSON.stringify(candidate);
      locked = false;
      return true;
    }

    function persistSave() {
      const ok = !locked && commit(save);
      if (!ok) {
        save = JSON.parse(committed);
        window.dispatchEvent(new Event('wf-save-failed'));
      }
      return ok;
    }

    function persistPrices() {
      return writeJson(PRICE_KEY, prices);
    }

    function persistPrefs() {
      return writeJson(PREFS_KEY, prefs);
    }


    function getEquipment(id) {
      return save.equipment[id] || {};
    }

    function setEquipmentMastery(id, mastered) {
      const rec = save.equipment[id] || {};
      if (mastered) rec.m = 1;
      else delete rec.m;
      if (Object.keys(rec).length) save.equipment[id] = rec;
      else delete save.equipment[id];
      return persistSave();
    }

    function getEquipmentSlot(id, field, name) {
      const slots = getEquipment(id)[field];
      return slots && Object.hasOwn(slots, name) ? slots[name] : null;
    }

    function setEquipmentSlot(id, field, key, value, commit = true) {
      const rec = save.equipment[id] || {};
      const parts = rec[field] || {};
      if (value) parts[key] = value;
      else delete parts[key];
      if (Object.keys(parts).length) rec[field] = parts;
      else delete rec[field];
      if (Object.keys(rec).length) save.equipment[id] = rec;
      else delete save.equipment[id];
      return !commit || persistSave();
    }

    function getArcane(id) {
      return save.arcanes[id] || {};
    }

    function setArcaneQty(id, qty) {
      const rec = save.arcanes[id] || {};
      if (qty > 0) rec.q = qty;
      else delete rec.q;
      if (Object.keys(rec).length) save.arcanes[id] = rec;
      else delete save.arcanes[id];
      return persistSave();
    }

    function getMod(id) {
      return (save.mods && save.mods[id]) || {};
    }

    function setModOwned(id, owned) {
      save.mods = save.mods || {};
      const rec = save.mods[id] || {};
      if (owned) rec.o = 1;
      else delete rec.o;
      if (Object.keys(rec).length) save.mods[id] = rec;
      else delete save.mods[id];
      return persistSave();
    }

    function getRivens() {
      return Array.isArray(save.rivens) ? save.rivens : [];
    }

    function updateRivens(next) {
      save.rivens = next;
      return persistSave();
    }

    function saveRiven(riven) {
      const cards = [...getRivens()];
      const idx = cards.findIndex(x => x.id === riven.id);
      if (idx >= 0) cards[idx] = riven;
      else cards.unshift(riven);
      return updateRivens(cards);
    }

    function deleteRiven(id) {
      return updateRivens(getRivens().filter(x => x.id !== id));
    }

    function priceKey(slug) {
      const mode = prefs.marketMode;
      const metric = ['proxy','live'].includes(mode) ? 'live' : prefs.marketMetric;
      return JSON.stringify([mode, metric, mode === 'proxy' ? prefs.proxyPrefix : '', slug]);
    }

    function getPrice(slug) {
      return prefs.marketMode && slug ? prices[priceKey(slug)] || null : null;
    }

    function setPrice(slug, value) {
      if (!prefs.marketMode || !slug) return;
      prices[priceKey(slug)] = value;
    }

    function exportBackup() {
      const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `warframe-backup-${Date.now()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    }

    function importBackup(data) {
      if (!validateSave(data)) return false;
      if (data.rivens?.length && !data.rivens.every(card => window.WF.canEditRiven?.(card))) return false;
      const candidate = Object.assign(createEmptySave(), JSON.parse(JSON.stringify(data)));
      if (!commit(candidate)) return false;
      save = candidate;
      return true;
    }

    return {
      recovery,
      DEFAULT_CAPS,
      isNat,
      get save() { return save; },
      get prefs() { return prefs; },
      persistSave,
      persistPrices,
      persistPrefs,
      getEquipment,
      getEquipmentSlot,
      setEquipmentMastery,
      setEquipmentPart: (id, name, qty) => setEquipmentSlot(id, 'parts', name, qty),
      setEquipmentChoice(id, name, value, held = true) {
        setEquipmentSlot(id, 'choices', name, value, false);
        return setEquipmentSlot(id, 'parts', name, held ? 1 : 0);
      },
      getArcane,
      setArcaneQty,
      getMod,
      setModOwned,
      getRivens,
      saveRiven,
      deleteRiven,
      getPrice,
      setPrice,
      exportBackup,
      importBackup,
    };
  }

  window.WF = window.WF || {};
  window.WF.createStore = createStore;
})();
