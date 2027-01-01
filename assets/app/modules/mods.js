(function () {
  const WF = window.WF;

  const MOD_ICON = WF.categoryIcon('MOD');
  const RARITY_LABEL = {
    common: '常见',
    uncommon: '罕见',
    rare: '稀有',
    legendary: '传说',
  };

  const RARITY_ORDER = { legendary: 4, rare: 3, uncommon: 2, common: 1 };

  let sortedRows;
  let sortedSource;
  let activeRarityFilter = '';

  const catalog = WF.createCatalog('mods', (item) => [item.cat], isOwned);
  const { allItems, itemById, filterBySub } = catalog;

  function isOwned(item) {
    return Boolean(WF.store.getMod(item.id).o);
  }

  function filterBySubAndFacets(subId, rows = filterBySub(subId)) {
    return rows.filter((x) => {
      if (subId && x.cat !== subId) return false;
      if (activeRarityFilter && x.rar !== activeRarityFilter) return false;
      return true;
    });
  }

  function matchesQuery(item, q) {
    if (!q) return true;
    const polText = WF.views.polarityName(item.pol);
    const rarText = RARITY_LABEL[item.rar] || '';
    const text = [item.n, item.en, item.cat, item.fx, rarText, polText, item.pol, item.s]
      .join(' ')
      .toLowerCase();
    return text.includes(q);
  }

  function sortValue(item, col) {
    switch (col) {
      case 0: return item.n;
      case 1: return RARITY_ORDER[item.rar] || 0;
      case 2: return WF.views.polarityName(item.pol);
      case 3: return isOwned(item) ? 1 : 0;
      case 4: return item.rank;
      case 5: {
        const quote = WF.store.getPrice(item.s || item.id);
        return quote?.p ?? quote?.full ?? null;
      }
      default: return 0;
    }
  }

  const renderPriceCell = (item, ctx) => WF.views.renderPriceCell(item, ctx, 'mods');

  function releaseFilteredRow(row) {
    if (!row?.isConnected || !WF.state.tab) return;
    const item = itemById(row.dataset.id);
    if (!item) return;
    const shouldHide = (WF.state.tab === 1 && isOwned(item)) || (WF.state.tab === 2 && !isOwned(item));
    if (shouldHide) {
      WF.removeFilteredRow(row);
    }
  }

  function bindListEvents() {
    const list = WF.$('list');

    list.addEventListener('click', (event) => {
      if (WF.state.moduleId !== 'mods') return;

      const ownBtn = event.target.closest('button.state');
      if (ownBtn) {
        const row = ownBtn.closest('tr[data-id]');
        const item = itemById(row?.dataset.id);
        if (!item) return;
        const next = !isOwned(item);
        if (!WF.store.setModOwned(item.id, next)) return;
        ownBtn.setAttribute('aria-checked', String(next));
        WF.updateCountersOnly();
        releaseFilteredRow(row);
        return;
      }


    });

  }

  WF.registerModule({
    id: 'mods',
    batchSize: 32,
    clearFilters() { activeRarityFilter = ''; },
    label: 'MOD',
    iconHtml: MOD_ICON,
    preload: true,
    dataScript: 'assets/data/mods.js',
    tableClass: 'modtable',
    supportsGrid: false,
    searchPlaceholder: '搜索 MOD、效果、极性',
    columns: ['MOD 名称', '稀有度', '极性', '已拥有', '满级 / 满级效果', '市场价', '查询'],
    unsortableCols: [6],

    init: bindListEvents,

    defaultSortDir(col) {
      return col === 1 || col === 4 || col === 5 ? -1 : 1;
    },

    renderFilters(container) {
      const rarOpts = [
        ['', '全部稀有度'],
        ['legendary', '传说'],
        ['rare', '稀有'],
        ['uncommon', '罕见'],
        ['common', '常见'],
      ]
        .map(([val, label]) => `<option value="${val}"${val === activeRarityFilter ? ' selected' : ''}>${label}</option>`)
        .join('');

      container.innerHTML =
        `<select id="modRarFilter" aria-label="按稀有度筛选">${rarOpts}</select>`;

      WF.$('modRarFilter').onchange = (event) => {
        activeRarityFilter = event.target.value;
        WF.refresh();
      };
    },

    getNavSummary() {
      const items = allItems();
      if (!items.length) {
        const ownedCount = Object.values(WF.store.save.mods || {}).filter((x) => x && x.o).length;
        return { countText: ownedCount ? `${ownedCount}` : '' };
      }
      return { countText: catalog.countText() };
    },

    getSubnav() {
      const cats = window.WF_DATA.modCategories;
      const loaded = allItems().length > 0;
      return cats.map((cat) => {
        if (!loaded) {
          return { id: cat, label: cat, iconHtml: WF.categoryIcon(cat), countText: '' };
        }
        return {
          id: cat,
          label: cat,
          iconHtml: WF.categoryIcon(cat),
          countText: catalog.countText(cat),
        };
      });
    },

    getBanner(subId) {
      return { title: subId || 'MOD' };
    },

    candidates({ subId, query, sortCol }) {
      if (sortCol < 0 && sortedSource !== allItems()) {
        sortedSource = allItems();
        sortedRows = sortedSource.slice().sort((a, b) =>
          (RARITY_ORDER[b.rar] || 0) - (RARITY_ORDER[a.rar] || 0) || WF.compareValues(a.n, b.n));
      }
      return filterBySubAndFacets(subId, sortCol < 0 ? sortedRows : undefined).filter(item => matchesQuery(item, query));
    },

    getTabs(base) {
      return WF.completionTabs(base, isOwned, '未拥有', '已拥有');
    },

    getRows(base, { tab, sortCol, sortDir }) {
      const list = tab ? base.filter(item => isOwned(item) === (tab === 2)) : base;
      if (sortCol < 0) return list;
      return list.sort((a, b) => {
        return WF.compareValues(sortValue(a, sortCol), sortValue(b, sortCol), sortDir);
      });
    },

    getSyncTargets(rows) {
      return rows;
    },

    renderRow(item, ctx) {
      const owned = isOwned(item);
      const rar = RARITY_LABEL[item.rar] || item.rar;
      const subtitle = !ctx.subId ? `<small class="type">${WF.esc(item.cat)}</small>` : '';

      return (
        `<tr data-id="${WF.esc(item.id)}">` +
        `<td><span class="aname"><span class="titleText"><span class="mod-name-row">${WF.esc(item.n)}</span>` +
        `${subtitle}</span></span></td>` +
        `<td class="mod-spec"><span class="mod-rar mod-rar-${WF.esc(item.rar)}">${WF.esc(rar)}</span></td>` +
        `<td class="mod-spec"><span class="mod-pol">${WF.views.polarityIcon(item.pol)}</span></td>` +
        `<td><button type="button" class="state" role="switch" aria-label="${WF.esc(item.n)} 已拥有" aria-checked="${owned}"></button></td>` +
        `<td class="mod-fx" title="${WF.esc(item.fx)}"><span class="mod-rank" title="满级">${item.rank}</span>${WF.esc(item.fx || '—')}</td>` +
        renderPriceCell(item, ctx) +
        WF.views.renderLinksCell(item) +
        `</tr>`
      );
    },
  });
})();
