(function () {
  const WF = window.WF;

  const ARCANE_ICON = WF.categoryIcon('赋能');

  let activePackFilter = '';

  const NO_PACK = '-';
  const catalog = WF.createCatalog('arcanes', (item) => [item.type || '其他赋能'], isMaxed);
  const { allItems, itemById, filterBySub } = catalog;

  function getQty(item) {
    return WF.store.getArcane(item.id).q || 0;
  }

  function getGap(item) {
    return Math.max(0, item.t - getQty(item));
  }

  function isMaxed(item) {
    return getGap(item) === 0;
  }

  function filterBySubAndFacets(subId) {
    return filterBySub(subId).filter((x) => {
      if (activePackFilter && (x.pack || NO_PACK) !== activePackFilter) return false;
      return true;
    });
  }

  function matchesQuery(item, q) {
    if (!q) return true;
    const haystack = [item.n, item.en, item.type, item.pack, item.fx, item.s].join(' ').toLowerCase();
    return haystack.includes(q) || item.n.replace(/[·\s]/g, '').toLowerCase()
      .includes(q.replace(/[·\s]/g, '') || q);
  }

  function sortValue(item, col) {
    switch (col) {
      case 0: return item.n;
      case 1: return item.pack || NO_PACK;
      case 2: return getQty(item);
      case 3: return item.fx || '';
      case 4: return WF.store.getPrice(item.s || item.id)?.full ?? null;
      default: return 0;
    }
  }

  function renderStepper(item) {
    const qty = getQty(item);
    const filled = qty >= item.t ? ' filled' : '';
    return (
      `<div class="step${filled}" style="--progress:${Math.min(100,qty/item.t*100)}%" data-empty="${!qty}" data-arc-id="${WF.esc(item.id)}" data-target="${item.t}">` +
      `<button type="button" data-delta="-1" ${qty ? '' : 'disabled'} aria-label="减少 ${WF.esc(item.n)}">${WF.glyph('minus-bold')}</button>` +
      `<input title="点击输入持有数量，回车进入下一行" inputmode="numeric" role="spinbutton" aria-valuemin="0" aria-valuenow="${qty}" aria-label="${WF.esc(item.n)} 持有数量" value="${qty}" placeholder="0">` +
      `<button class="fillTarget" title="补至满级" aria-label="${WF.esc(item.n)} 补至满级">/ ${item.t}</button>` +
      `<button type="button" data-delta="1" aria-label="增加 ${WF.esc(item.n)}">${WF.glyph('plus-bold')}</button>` +
      `</div>`
    );
  }

  const renderPriceCell = (item, ctx) => WF.views.renderPriceCell(item, ctx, 'arcanes');

  function commitArcaneInput(inputEl) {
    const wrap = inputEl.closest('.step');
    const item = itemById(wrap.dataset.arcId);
    if (!item) return;

    const raw = inputEl.value.trim();
    if (!/^\d+$/.test(raw) || !WF.store.isNat(Number(raw))) {
      inputEl.value = String(getQty(item));
      return;
    }

    const val = Number(raw);
    inputEl.setAttribute('aria-valuenow', String(val));
    if (!WF.store.setArcaneQty(item.id, val)) {
      inputEl.value = String(getQty(item));
      inputEl.setAttribute('aria-valuenow', inputEl.value);
      return;
    }
    wrap.style.setProperty('--progress', Math.min(100, val / item.t * 100) + '%');
    wrap.dataset.empty = String(!val);
    wrap.querySelector('[data-delta="-1"]').disabled = !val;
    wrap.classList.toggle('filled', val >= item.t);

    WF.updateCountersOnly();
  }

  function releaseFilteredRow(row) {
    if (!row?.isConnected || !WF.state.tab) return;
    const item = itemById(row.dataset.id);
    if (!item) return;
    const shouldHide = (WF.state.tab === 1 && isMaxed(item)) || (WF.state.tab === 2 && !isMaxed(item));
    if (shouldHide) {
      WF.removeFilteredRow(row);
    }
  }

  function moveFocus(inputEl, event) {
    const inputs = Array.from(WF.$('list').querySelectorAll('.step[data-arc-id] input'));
    const next = inputs[inputs.indexOf(inputEl) + (event.shiftKey ? -1 : 1)];
    if (next) {
      event.preventDefault();
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      next.select();
    } else if (event.key === 'Enter') {
      inputEl.blur();
    }
  }

  function bindListEvents() {
    const list = WF.$('list');

    list.addEventListener('click', (event) => {
      if (WF.state.moduleId !== 'arcanes') return;

      const pack = event.target.closest('button.packBadge');
      if (pack) {
        activePackFilter = activePackFilter === pack.dataset.pack ? '' : pack.dataset.pack;
        WF.refresh();
        return;
      }
      const target = event.target.closest('.fillTarget');
      if (target) {
        const input = target.parentElement.querySelector('input');
        input.value = String(Math.max(Number(input.value), Number(target.parentElement.dataset.target)));
        commitArcaneInput(input);
        releaseFilteredRow(input.closest("tr"));
        return;
      }
      const deltaBtn = event.target.closest('.step[data-arc-id] button[data-delta]');
      if (deltaBtn) {
        const wrap = deltaBtn.closest('.step');
        const input = wrap.querySelector('input');
        const cur = Number(input.value) || 0;
        input.value = String(Math.max(0, cur + Number(deltaBtn.dataset.delta)));
        commitArcaneInput(input);
        releaseFilteredRow(input.closest("tr"));
      }
    });

    list.addEventListener('change', (event) => {
      if (WF.state.moduleId !== 'arcanes') return;
      if (event.target.matches('.step[data-arc-id] input')) {
        commitArcaneInput(event.target);
      }
    });

    list.addEventListener('focusin', (event) => {
      if (WF.state.moduleId === 'arcanes' && event.target.matches('.step[data-arc-id] input')) {
        event.target.dataset.before = event.target.value;
        event.target.select();
      }
    });

    list.addEventListener('focusout', (event) => {
      if (WF.state.moduleId !== 'arcanes') return;
      const row = event.target.closest('tr[data-id]');
      if (row && !row.contains(event.relatedTarget)) {
        requestAnimationFrame(() => {
          if (!row.contains(document.activeElement)) releaseFilteredRow(row);
        });
      }
    });

    list.addEventListener('keydown', (event) => {
      if (WF.state.moduleId !== 'arcanes') return;
      if (!event.target.matches('.step[data-arc-id] input')) return;
      if (event.key === 'Escape') {
        event.target.value = event.target.dataset.before;
        commitArcaneInput(event.target);
        event.target.blur();
      } else if (event.key === 'Enter') {
        moveFocus(event.target, event);
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const cur = Number(event.target.value) || 0;
        event.target.value = String(Math.max(0, cur + (event.key === 'ArrowUp' ? 1 : -1)));
        commitArcaneInput(event.target);
      }
    });

  }

  WF.registerModule({
    id: 'arcanes',
    clearFilters() { activePackFilter = ''; },
    label: '赋能',
    iconHtml: ARCANE_ICON,
    tableClass: 'arc',
    supportsGrid: false,
    searchPlaceholder: '搜索赋能、赋能包、类型、效果',
    columns: ['赋能名称', '赋能包', '持有 / 满级', '满级效果', '满级价', '查询'],
    unsortableCols: [5],

    init: bindListEvents,

    defaultSortDir(col) {
      return [1, 1, -1, 1, -1][col] ?? 1;
    },

    renderFilters(container) {
      const present = new Set(filterBySub(WF.state.subId).map((x) => x.pack || NO_PACK));
      const packs = [...present].sort((a,b)=>(a===NO_PACK)-(b===NO_PACK)||a.localeCompare(b,'zh-CN'));
      const opts = [['', '全部赋能包'], ...packs.map((p) => [p, p])]
        .map(([val, label]) => `<option value="${WF.esc(val)}"${val === activePackFilter ? ' selected' : ''}>${WF.esc(label)}</option>`)
        .join('');
      container.innerHTML = `<select id="arcanePackFilter" aria-label="按赋能包筛选">${opts}</select>`;
      WF.$('arcanePackFilter').onchange = (event) => {
        activePackFilter = event.target.value;
        WF.refresh();
      };
    },

    getNavSummary() {
      return { countText: catalog.countText() };
    },

    getSubnav() {
      return catalog.groupIds().map((type) => {
        return {
          id: type,
          label: type.replace(/\s*赋能$/, '') || type,
          iconHtml: WF.categoryIcon(type),
          countText: catalog.countText(type),
        };
      });
    },

    getBanner(subId) {
      return { title: subId || '赋能' };
    },

    candidates({ subId, query, sortCol }) {
      return filterBySubAndFacets(subId).filter(item => matchesQuery(item, query));
    },

    getTabs(base) {
      return WF.completionTabs(base, isMaxed, '未满级', '已满级');
    },

    getRows(base, { tab, sortCol, sortDir }) {
      const list = tab ? base.filter(item => isMaxed(item) === (tab === 2)) : base;
      if (sortCol < 0) return list.sort((a,b) => Number(isMaxed(a)) - Number(isMaxed(b)));
      return list.sort((a, b) => {
        return WF.compareValues(sortValue(a, sortCol), sortValue(b, sortCol), sortDir);
      });
    },

    getSyncTargets(rows) {
      return rows;
    },

    renderRow(item, ctx) {
      const name = item.pack || NO_PACK;
      const pack = WF.esc(name);
      const selected = name === activePackFilter;
      const badge = !item.pack ? `<span class="emptyValue">${NO_PACK}</span>` : `<button type="button" class="packBadge" data-pack="${pack}" aria-pressed="${selected}" title="${selected ? '取消筛选' : '筛选赋能包'} · ${pack}">${pack}</button>`;
      const subtitle = !ctx.subId ? `<small class="type">${WF.esc(item.type || '其他赋能')}</small>` : '';

      return (
        `<tr data-id="${WF.esc(item.id)}">` +
        `<td><span class="aname"><span class="titleText"><span class="mod-name-row">${WF.esc(item.n)}</span>${subtitle}<span class="mobilePack">${badge}</span></span></span></td>` +
        `<td class="arcPack">${badge}</td>` +
        `<td>${renderStepper(item)}</td>` +
        `<td class="arcEffect">${WF.esc(item.fx || '—').replace(/(\d) +(秒|米|次)/g,'$1\u00a0$2')}</td>` +
        renderPriceCell(item, ctx) +
        WF.views.renderLinksCell(item) +
        `</tr>`
      );
    },
  });
})();
