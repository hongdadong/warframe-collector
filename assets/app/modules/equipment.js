(function () {
  const WF = window.WF;

  const CATEGORIES = window.WF_DATA.equipmentCategories;

  const IMAGE_DIR = 'assets/data/equipment/';

  const catalog = WF.createCatalog('equipment', (item) => item.cats || [item.c], isMastered);
  const { allItems, itemById, filterBySub } = catalog;

  function isMastered(item) {
    return Boolean(WF.store.getEquipment(item.id).m);
  }

  const stages = ['全部', '待收集', '已拥有', '已精通'];

  function stageOf(item) {
    if (isMastered(item)) return 3;
    return item.parts.length && item.parts.every(([slot,need]) => getPartQty(item,slot)>=need) ? 2 : 1;
  }

  function stateControl(item, stage) {
    const action = stage === 3 ? '取消精通' : '标记为已精通';
    return `<button type="button" class="state" title="${action}" aria-pressed="${stage===3}" aria-label="${WF.esc(item.n)} · ${stages[stage]}，${action}">${stages[stage]}</button>`;
  }

  function getPartQty(item, partName) {
    return WF.store.getEquipmentSlot(item.id, 'parts', partName);
  }

  function renderArt(item) {
    const fallback = WF.categoryIcon(CATEGORIES[item.c]);
    const primeClass = item.n.endsWith(' Prime') ? ' prime' : '';
    if (!item.img) {
      return `<span class="art${primeClass}">${fallback}</span>`;
    }
    const url = IMAGE_DIR + encodeURIComponent(item.img);
    return (
      `<span class="art${primeClass}" data-fallback="${WF.esc(CATEGORIES[item.c])}">` +
      `<img alt="" loading="lazy" decoding="async" src="${url}" onerror="window.WF_eqImgFallback(this)"></span>`
    );
  }

  window.WF_eqImgFallback = function (imgEl) {
    const host = imgEl.parentElement;
    if (!host) return;
    host.innerHTML = WF.categoryIcon(host.dataset.fallback);
  };

  function matchesQuery(item, q) {
    if (!q) return true;
    const haystack = [
      item.n,
      item.en,
      item.s,
      ...(item.parts || []).flatMap(([slot, , note, options]) => [note || slot, ...(options || []).map(o=>o[1])]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  }

  function sortValue(item, col) {
    switch (col) {
      case 0: return item.n;
      case 1: return stageOf(item);
      case 2: return (item.parts || []).length;
      case 3: return WF.store.getPrice(item.s || item.id)?.p ?? null;
      default: return 0;
    }
  }

  const renderPriceCell = (item, ctx) => WF.views.renderPriceCell(item, ctx, 'equipment');

  function releaseFilteredRow(row) {
    if (!row?.isConnected || !WF.state.tab) return;
    const item = itemById(row.dataset.id);
    if (!item) return;
    if (stageOf(item) !== WF.state.tab) {
      WF.removeFilteredRow(row);
    }
  }

  function syncRowStatus(row, item) {
    const stage = stageOf(item);
    row.classList.toggle('masteredRow', stage === 3);
    row.classList.toggle('ready', stage === 2);
    const button = row.querySelector('.state');
    if (button.textContent !== stages[stage]) {
      const focused = button === document.activeElement;
      button.outerHTML = stateControl(item,stage);
      if (focused) row.querySelector('.state').focus({preventScroll:true});
    }
    WF.updateCountersOnly();
    releaseFilteredRow(row);
  }

  const bindListEvents = WF.equipmentParts({ itemById, syncRowStatus, renderParts, isMastered });

  // Distinguish otherwise identical labels only in the tooltip.
  const componentOwners = {
    '/Lotus/Types/Recipes/WarframeRecipes/VOLTHelmetComponent': 'Volt',
    '/Lotus/Types/Recipes/Weapons/WeaponParts/OrionScytheBlade': '愤怒',
    '/Lotus/Types/Recipes/Weapons/WeaponParts/SiriusScytheBlade': '骄傲',
  };

  function renderParts(item) {
    if (!item.parts?.length) return WF.views.empty;
    const mastered = isMastered(item);
    const chips = item.parts.map(([slot, need, title, options, image]) => {
      const held = mastered ? need : getPartQty(item, slot) || 0;
      const choice = options && WF.store.getEquipmentSlot(item.id,'choices',slot);
      const selected = options?.find(([id]) => id === choice);
      const rawLabel = selected ? title+' · '+selected[1] : title || slot;
      const duplicate = item.parts.some(p=>p[0]!==slot && p[2]===title);
      const origin = duplicate && (componentOwners[slot] || item.n);
      const label = WF.esc(duplicate ? rawLabel+' · '+origin : rawLabel);
      const full = held >= need;
      const blueprint = image === 'blueprint.webp';
      const img = blueprint && item.img
        ? item.img
        : itemById(slot)?.img || image || (title === item.n ? item.img : null);
      let icon = title;
      if (slot === 'grip' && item.c === 2) icon='组合枪握柄';
      if (item.id.includes('/ZanukaPetParts/') && ['core','bracket'].includes(slot)) icon='猎犬'+title;
      const picture = img
        ? `<img${blueprint ? ' class="blueprint"' : ''} alt="" loading="lazy" decoding="async" src="${IMAGE_DIR + encodeURIComponent(img)}">`
        : WF.categoryIcon(options ? icon : '部件');
      const inner = `<span class="partIcon">${picture}</span><span class="srOnly">${label}</span>`;
      const quantity = need > 1 && !mastered ? '<span class="partQty">'+held+'/'+need+'</span>' : '';
      const control = mastered
        ? `<span class="partLabel" tabindex="0">${inner}</span>`
        : `<button type="button" class="partToggle" aria-pressed="${full}"${options?' aria-expanded="false" aria-controls="partTip"':''}>${inner}</button>`;
      return `<span class="partChip${need > 1 ? ' multi' : ''}${options ? ' hasChoice' : ''}${mastered ? ' mastered' : ''}${full ? ' complete' : held ? ' partial' : ''}" data-slot="${WF.esc(slot)}" data-label="${label}" data-held="${held}" data-target="${need}">` +
        control + quantity + '</span>';
    });
    return `<div class="chipRow">${chips.join('')}</div>`;
  }

  WF.registerModule({
    id: 'equipment',
    batchSize: 32,
    label: '装备',
    iconHtml: WF.categoryIcon('装备'),
    supportsGrid: true,
    searchPlaceholder: '搜索装备、部件',
    tableClass: 'equipmentTable',
    columns: ['装备名称', '状态', '部件', '市场价', '查询'],
    unsortableCols: [4],

    init: bindListEvents,
    defaultSortDir(col) {
      return col === 3 ? -1 : 1;
    },

    getNavSummary() {
      return { countText: catalog.countText() };
    },

    getSubnav() {
      return Object.entries(CATEGORIES).map(([c, label]) => {
        return {
          id: String(c),
          label,
          iconHtml: WF.categoryIcon(label),
          countText: catalog.countText(c),
        };
      });
    },

    getBanner(subId) {
      return { title: subId === '' ? '装备' : CATEGORIES[Number(subId)] };
    },

    candidates({ subId, query, sortCol }) {
      return filterBySub(subId).filter(item => matchesQuery(item, query));
    },

    getTabs(base) {
      const counts = [base.length, 0, 0, 0];
      for (const item of base) counts[stageOf(item)]++;
      return stages.map((label, i) => ({ label, count: counts[i] }));
    },

    getRows(base, { tab, sortCol, sortDir }) {
      const list = tab ? base.filter(item => stageOf(item) === tab) : base;
      return list.sort((a, b) => {
        if (sortCol < 0) {
          return (isMastered(a) ? 1 : 0) - (isMastered(b) ? 1 : 0);
        }
        return WF.compareValues(sortValue(a, sortCol), sortValue(b, sortCol), sortDir);
      });
    },

    getSyncTargets(rows) {
      return rows;
    },

    renderRow(item, ctx) {
      const mastered = isMastered(item);
      const stage = stageOf(item);
      const typeLabel = item.cats ? item.cats.map((c) => CATEGORIES[c]).join(' / ') : CATEGORIES[item.c];
      const subtitle = ctx.subId === '' ? `<small class="type">${typeLabel}</small>` : '';
      return (
        `<tr data-id="${WF.esc(item.id)}" class="${mastered ? 'masteredRow' : stage === 2 ? 'ready' : ''}">` +
        `<td><div class="eqName"><span class="staticName">` +
        `${renderArt(item)}<span class="titleText">${WF.esc(item.n)}</span></span>${subtitle}</div></td>` +
        `<td>${stateControl(item,stage)}</td>` +
        `<td class="partList">${renderParts(item)}</td>` +
        renderPriceCell(item, ctx) +
        WF.views.renderLinksCell(item) +
        `</tr>`
      );
    },


  });
})();
