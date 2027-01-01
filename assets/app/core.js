(function () {

  const { MARKET_MODES } = window.WF.market;

  document.getElementById('gameVersion').textContent = '国际服 ' + window.WF_DATA.meta.gameVersion;

  const $ = (id) => document.getElementById(id);

  const compareText = new Intl.Collator('zh-CN', { numeric: true }).compare;

  function compareValues(a, b, direction = 1) {
    // Missing prices stay last in both directions.
    if (a == null || b == null) return Number(a == null) - Number(b == null);
    return direction * (typeof a === 'string' ? compareText(a, b) : a - b);
  }

  function esc(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function fmt(num) {
    return num.toLocaleString('en-US');
  }

  function glyph(name) {
    return `<svg aria-hidden="true" class="glyph ${name}"><use href="#sym-${name}"/></svg>`;
  }

  function wikiLink(item) {
    const url = item.wiki || 'https://wiki.warframe.com/w/' + encodeURIComponent(item.en || item.n);
    return `<a class="iconLink enWikiLink" target="_blank" rel="noopener noreferrer" href="${esc(url)}" title="官网维基 · ${esc(item.en || item.n)}" aria-label="${esc(item.n)} 官网维基">${lineIcon('M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM2.5 12h19M12 2.5c5.5 4 5.5 15 0 19-5.5-4-5.5-15 0-19Z')}</a>`;
  }

  const gameIcons = {
    装备: 'IconEquip_256',
    战甲: 'IconWarframe_256',
    主要武器: 'IconPrimaryWeaponRifle',
    次要武器: 'IconPistol_256',
    近战: 'IconMelee_256',
    机器: 'IconSentinel_256',
    同伴: 'IconKubrow256',
    载具: 'IconArchwing_256',
    曲翼枪械: 'IconArchwingPrimary_256',
    曲翼近战武器: 'IconArchwingSecondary_256',
    增幅器: 'IconAmp_256',
    曲翼近战: 'IconArchwingSecondary_256',
    曲翼: 'IconArchwing_256',
    霰弹枪: 'IconPrimaryWeaponShotgun',
    架势: 'IconStance_256',
    殁世机甲: 'IconMech256',
    航道星舰: 'IconRailjack',
    古董: 'IconAntiques',
    灭骸之刃: 'ParazonIcon',
    指挥官: 'IconOperator256',
    Zaw: 'IconStrike256',
    组合枪: 'IconCraftingKitgunChamber',
    悬浮板: 'IconCraftingKDriveBoard',
    光环: 'IconAura_256',
    MOD: 'IconMods_256',
    紫卡: 'IconOmegaMod256',
    赋能: 'GenericCosmeticEnhancerIcon',
    握柄: 'IconGrip256',
    连接器: 'IconLink256',
    反应堆: 'IconCraftingKDriveReactor',
    机鼻: 'IconCraftingKDriveNose',
    喷射器: 'IconCraftingKDriveJet',
    曲柄: 'IconCraftingAmpBrace',
    支架: 'IconCraftingAmpScaffold',
    装填器: 'IconCraftingKitgunLoader',
    核心: 'IconCraftingMoaCore',
    脚架: 'IconCraftingMoaBrackets',
    陀螺仪: 'IconCraftingMoaGyro',
    猎犬核心: 'IconCraftingZanukaBody',
    猎犬脚架: 'IconCraftingZanukaLegs',
    稳定器: 'IconCraftingZanukaTail',
    组合枪握柄: 'IconCraftingKitgunGrip',
    蓝图: 'IconBlueprint256',
    部件: 'IconMaterials_256',
  };
  function categoryIcon(label) {
    const name = label === '赋能' ? label : label.replace(/\s*赋能$/, '');
    if (!Object.hasOwn(gameIcons,name)) return glyph('squares-four-duotone');
    return `<img class="glyph gameIcon" alt="" src="assets/icons/categories/${gameIcons[name]}.png">`;
  }

  function lineIcon(path) {
    return `<svg class="glyph lineIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  }

  const modules = [];
  const moduleById = new Map();
  const scriptCache = new Map();

  const state = {
    moduleId: '',
    subId: '',
    expandedModule: '',
    tab: 0,
    query: '',
    sortCol: -1,
    sortDir: 1,
    navToken: 0,
    renderedRows: [],
    renderedCount: 0,
    syncBusy: false,
    syncStop: false,
    syncController: null,
  };

  let store = null;

  function loadScript(src) {
    if (scriptCache.has(src)) return scriptCache.get(src);
    const promise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = () => resolve();
      el.onerror = () => {
        scriptCache.delete(src);
        el.remove();
        reject(new Error(`加载脚本失败: ${src}`));
      };
      document.body.appendChild(el);
    });
    scriptCache.set(src, promise);
    return promise;
  }

  function activeModule() {
    return moduleById.get(state.moduleId) || modules[0];
  }

  function openDialog(title, bodyHtml, onSubmit) {
    const form = $('form');
    form.className = '';
    form.innerHTML =
      `<strong>${title}</strong>${bodyHtml}` +
      '<div class="bar"><button type="button" id="dlgCancel">取消</button><button class="main push">保存</button></div>';
    $('dlgCancel').onclick = () => $('modal').close();
    form.onsubmit = (event) => {
      event.preventDefault();
      if (onSubmit() === false) return;
      render();
      $('modal').close();
    };
    $('modal').showModal();
  }

  function openCreditsDialog() {
    const form = $('form');
    const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
    form.className = 'aboutPanel';
    form.innerHTML = `
      <div class="aboutTitle"><strong>Warframe Collector</strong><button type="button" id="closeCredits" aria-label="关闭">×</button></div>
      <h3>数据与价格</h3>
      <dl>
        <dt>物品图鉴</dt><dd>${link('https://github.com/WFCD/warframe-items','WFCD · warframe-items')}</dd>
        <dt>紫卡与赋能包</dt><dd>${link('https://github.com/calamity-inc/warframe-public-export-plus','Public Export Plus')}</dd>
        <dt>紫卡计算</dt><dd>${link('https://warframe.hardn.net/learn.html','Hardn')} · ${link('https://forums.warframe.com/topic/1534598-update-45-tau/','Update 45')}</dd>
        <dt>掉落查询</dt><dd>${link('https://drop.wf.wiki/','drop.wf.wiki')}</dd>
        <dt>市场价格</dt><dd>${link('https://github.com/WyrmStudios/FrameForgePricing','FrameForgePricing')} · ${link('https://warframe.market','warframe.market')}</dd>
      </dl>
      <h3>图像与许可</h3>
      <dl>
        <dt>游戏图像</dt><dd>© Digital Extremes</dd>
        <dt>游戏图标</dt><dd>${link('https://browse.wf/Lotus/Interface/Icons/Categories/','browse.wf · 分类')} · ${link('https://browse.wf/Lotus/Interface/','极性')}</dd>
        <dt>界面图标</dt><dd>${link('https://phosphoricons.com/','Phosphor Icons')} · MIT License</dd>
      </dl>`;
    $('closeCredits').onclick = () => $('modal').close();
    $('modal').showModal();
  }

  function renderNav() {
    const parts = [];
    for (const mod of modules) {
      const summary = mod.getNavSummary();
      const subs = mod.getSubnav();
      const isExpanded = state.expandedModule === mod.id;
      const isActive = state.moduleId === mod.id && !state.subId;
      const countHtml = summary.countText ? `<span>${esc(summary.countText)}</span>` : '';
      const ariaCtrl = subs.length ? ` aria-controls="sub-${mod.id}" aria-expanded="${isExpanded}"` : '';

      parts.push(
        `<button type="button" data-mod="${mod.id}" class="${isActive ? 'active' : ''}" aria-current="${isActive ? 'page' : 'false'}"${ariaCtrl}>` +
          `${mod.iconHtml}${esc(mod.label)}${countHtml}</button>`
      );

      if (subs.length) {
        const subButtons = subs
          .map((sub) => {
            const subActive = state.moduleId === mod.id && state.subId === sub.id;
            const subCount = sub.countText ? `<span>${esc(sub.countText)}</span>` : '';
            return (
              `<button type="button" data-mod="${mod.id}" data-sub="${esc(sub.id)}" class="${subActive ? 'active' : ''}" aria-current="${subActive ? 'page' : 'false'}">` +
              `${sub.iconHtml}${esc(sub.label)}${subCount}</button>`
            );
          })
          .join('');
        parts.push(`<div id="sub-${mod.id}" class="subnav"${isExpanded ? '' : ' hidden'}>${subButtons}</div>`);
      }
    }
    $('nav').innerHTML = parts.join('');
  }

  function renderBannerHtml(banner) {
    const sub = banner.subtitle ? `<div class="completion">${esc(banner.subtitle)}</div>` : '';
    return `<h1>${esc(banner.title)}</h1>${sub}`;
  }

  function updateCountersOnly() {
    const mod = activeModule();
    const topBtn = $('nav').querySelector(`button[data-mod="${mod.id}"]:not([data-sub])`);
    const topSpan = topBtn?.querySelector('span');
    if (topSpan) topSpan.textContent = mod.getNavSummary().countText;
    const subMap = new Map(mod.getSubnav().map((s) => [s.id, s.countText]));
    for (const el of $('nav').querySelectorAll(`button[data-mod="${mod.id}"][data-sub]`)) {
      const span = el.querySelector('span');
      if (span) span.textContent = subMap.get(el.dataset.sub) || '';
    }
    // Refresh tab counts
    const tabs = mod.getTabs(mod.candidates(state));
    $('tabs').querySelectorAll('span').forEach((el, i) => {
      if (tabs[i]) el.textContent = tabs[i].count;
    });
  }


  const listView = window.WF.listView({ $, state, activeModule, render, get store() { return store; } });
  const { removeFilteredRow, appendNextBatch } = listView;

  function render() {
    const mod = activeModule();
    if (!mod) return;

    renderNav();
    updateRankBadge();

    // Market controls
    const hideMarket = Boolean(mod.hideMarketControls);
    $('market').hidden = hideMarket || !store.prefs.marketMode;
    $('sync').hidden = hideMarket;
    $('priceInfo').hidden = hideMarket;
    $('priceStatus').hidden = hideMarket;
    if (!hideMarket) {
      const prefs = store.prefs;
      if (!prefs.marketMode) {
        if (!state.syncBusy) $('sync').innerHTML = `${glyph('arrows-clockwise')}选择价格源`;

      } else {
        const metricLabel = ['live', 'proxy'].includes(prefs.marketMode)
          ? '最低卖价'
          : prefs.marketMetric === 'median'
            ? '成交中位'
            : '最低卖价';
        if (!state.syncBusy) $('sync').innerHTML = `${glyph('arrows-clockwise')}同步价格`;
        $('market').innerHTML = `${glyph('sliders-horizontal')}${MARKET_MODES[prefs.marketMode]} · ${metricLabel}`;
      }
    }

    // Banner
    const banner = mod.getBanner(state.subId);
    $('mobileSort').hidden = !mod.columns;
    if (mod.columns) {
      const unsortable = new Set(mod.unsortableCols || []);
      $('mobileSort').innerHTML = '<option value="-1">排序</option>' + mod.columns.map((label, col) =>
        unsortable.has(col) ? '' :
        [1,-1].map(dir => `<option value="${col},${dir}">${esc(label)} ${dir === 1 ? '↑' : '↓'}</option>`).join('')
      ).join('');
      $('mobileSort').value = state.sortCol < 0 ? '-1' : [state.sortCol,state.sortDir].join(',');
    }
    $('summary').innerHTML = renderBannerHtml(banner);

    // Optional module filter controls
    const filterHost = $('extraFilters');
    const hasFilters = Boolean(mod.renderFilters) && !mod.hideFilters?.(state);
    if (filterHost) {
      if (hasFilters) {
        filterHost.hidden = false;
        mod.renderFilters(filterHost);
      } else {
        filterHost.hidden = true;
        filterHost.innerHTML = '';
      }
    }

    // Tabs & view switcher
    const candidates = mod.candidates?.(state);
    const tabs = mod.getTabs(candidates);
    const toolsBar = document.querySelector('.tools');
    if (toolsBar) toolsBar.hidden = !tabs.length && !mod.supportsGrid;
    $('tabs').innerHTML = tabs
      .map(
        (t, i) =>
          `<button type="button" data-tab="${i}" class="${i === state.tab ? 'active' : ''}">${esc(t.label)}<span>${t.count}</span></button>`
      )
      .join('');

    const supportsGrid = Boolean(mod.supportsGrid);
    const isGrid = supportsGrid && store.prefs.layout === 'grid';
    $('viewpair').hidden = !supportsGrid;
    $('tilesBtn').setAttribute('aria-pressed', String(isGrid));
    $('rowsBtn').setAttribute('aria-pressed', String(!isGrid));
    $('scroll').classList.toggle('gridMode', isGrid);

    const hideSearch = Boolean(mod.hideSearch?.(state));
    $('search').parentElement.hidden = hideSearch;
    $('search').placeholder = mod.searchPlaceholder || '搜索…';

    const controlsBar = document.querySelector('.controls');
    if (controlsBar) controlsBar.hidden = hideMarket && hideSearch && !hasFilters;

    // Table vs custom view
    if (mod.renderCustom) {
      listView.reset();
      state.renderedRows = [];
      state.renderedCount = 0;
      $('table').hidden = true;
      $('customView').hidden = false;
      $('priceInfo').textContent = '';
      mod.renderCustom($('customView'), state);
      return;
    }

    $('table').hidden = false;
    $('customView').hidden = true;
    $('table').className = mod.tableClass || '';

    // Table header
    const unsortable = new Set(mod.unsortableCols || []);
    $('head').innerHTML =
      '<tr>' +
      mod.columns
        .map((label, j) => {
          if (unsortable.has(j)) return `<th>${esc(label)}</th>`;
          const sortAttr = state.sortCol === j ? (state.sortDir === 1 ? 'ascending' : 'descending') : 'none';
          const icon = state.sortCol === j ? glyph(state.sortDir === 1 ? 'sort-up' : 'sort-down') : '';
          return `<th aria-sort="${sortAttr}"><button type="button" data-sort="${j}">${esc(label)}${icon}</button></th>`;
        })
        .join('') +
      '</tr>';

    // Rows
    state.renderedRows = mod.getRows(candidates, state);
    state.renderedCount = 0;

    const ctx = listView.prepare();
    $('priceInfo').textContent = ctx.commonStamp
      ? `${ctx.multiStamps ? '主要报价 · ' : ''}${ctx.commonStamp}`
      : '';

    $('list').innerHTML = '';
    if (!state.renderedRows.length) {
      $('list').innerHTML =
        `<tr><td colspan="${mod.columns.length}" style="text-align:center;padding:40px">没有匹配项　<button type="button" class="flat" id="clearFilterBtn">清除筛选</button></td></tr>`;
      $('clearFilterBtn').onclick = () => {
        state.query = '';
        mod.clearFilters?.();
        state.tab = 0;
        $('search').value = '';
        refresh();
      };
      return;
    }

    appendNextBatch();
  }

  function refresh() {
    render();
    $('scroll').scrollTop = 0;
  }

  async function selectModule(moduleId, subId = '', fromNav = false) {
    const mod = moduleById.get(moduleId);
    if (!mod) return;

    // Clicking the already active top-level item toggles its subnav
    if (fromNav && !subId && state.moduleId === moduleId && !state.subId) {
      const subEl = $(`sub-${moduleId}`);
      if (subEl) {
        const nextExpanded = state.expandedModule === moduleId ? '' : moduleId;
        state.expandedModule = nextExpanded;
        subEl.hidden = !nextExpanded;
        $('nav')
          .querySelector(`button[data-mod="${moduleId}"]:not([data-sub])`)
          ?.setAttribute('aria-expanded', String(Boolean(nextExpanded)));
        return;
      }
    }

    const token = ++state.navToken;
    if (mod.dataScript) {
      try {
        await loadScript(mod.dataScript);
      } catch {
        if (token !== state.navToken) return;
        $('msg').textContent = '模块数据加载失败，请检查网络后重试。';
        return;
      }
      if (token !== state.navToken) return;
    }

    if (!state.syncBusy) $('priceStatus').textContent = '';
    state.moduleId = moduleId;
    state.subId = subId;
    state.expandedModule = mod.getSubnav().length ? moduleId : '';
    state.tab = 0;
    state.sortCol = -1;
    state.sortDir = 1;
    state.query = '';
    $('search').value = '';
    document.body.classList.remove('open');
    refresh();
    $('scroll').scrollLeft = 0;
  }

  function bindGlobalEvents() {
    $('menu').onclick = () => document.body.classList.toggle('open');
    document.querySelector('main').addEventListener(
      'click',
      (event) => {
        if (document.body.classList.contains('open') && !event.target.closest('#menu')) {
          document.body.classList.remove('open');
          event.stopPropagation();
        }
      },
      true
    );

    $('nav').addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-mod]');
      if (!btn) return;
      const route = '#'+btn.dataset.mod+(btn.dataset.sub ? '/'+encodeURIComponent(btn.dataset.sub) : '');
      if (location.hash === route) selectModule(btn.dataset.mod, btn.dataset.sub || '', true);
      else location.hash = route;
    });

    $('tabs').addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-tab]');
      if (!btn) return;
      state.tab = Number(btn.dataset.tab);
      refresh();
    });

    $('mobileSort').onchange = event => {
      const [col,dir = 1] = event.target.value.split(',').map(Number);
      state.sortCol = col;
      state.sortDir = dir;
      refresh();
    };

    $('head').addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-sort]');
      if (!btn) return;
      const col = Number(btn.dataset.sort);
      const mod = activeModule();
      if (state.sortCol === col) {
        state.sortDir *= -1;
      } else {
        state.sortCol = col;
        state.sortDir = mod.defaultSortDir ? mod.defaultSortDir(col) : 1;
      }
      refresh();
    });

    $('rowsBtn').onclick = () => {
      store.prefs.layout = 'rows';
      store.persistPrefs();
      refresh();
    };
    $('tilesBtn').onclick = () => {
      store.prefs.layout = 'grid';
      store.persistPrefs();
      refresh();
    };

    let searchTimer = null;
    $('search').oninput = () => {
      clearTimeout(searchTimer);
      const token = state.navToken;
      searchTimer = setTimeout(() => {
        if (token !== state.navToken) return;
        state.query = $('search').value.trim().toLowerCase();
        refresh();
      }, 120);
    };

    $('scroll').addEventListener('scroll', () => {
      const el = $('scroll');
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
        appendNextBatch();
      }
    });

    $('xp').onclick = openExperienceDialog;
    $('market').onclick = openMarketSettings;
    $('sync').onclick = syncPrices;
    $('creditsBtn').onclick = openCreditsDialog;
    $('exportBtn').onclick = () => store.exportBackup();
    $('importBtn').onclick = () => $('importFile').click();

    $('importFile').onchange = async (event) => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (state.syncBusy) {
        alert('请先停止价格同步');
        return;
      }
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed?.rivens?.length) await loadScript(moduleById.get('rivens').dataScript);
        if (!confirm('用该备份替换当前本地进度？')) return;
        if (!store.importBackup(parsed)) throw new Error('格式无效');
        $('msg').textContent = '备份已导入';
        render();
      } catch {
        alert('导入失败。请检查备份内容和浏览器剩余空间。');
      }
    };
  }

  function registerModule(mod) {
    modules.push(mod);
    moduleById.set(mod.id, mod);
  }

  const {openExperienceDialog,updateRankBadge} = window.WF.mastery({$,fmt,openDialog,get store(){return store;}});
  const {openMarketSettings,syncPrices} = window.WF.priceSync({$,esc,glyph,state,openDialog,activeModule,render,get store(){return store;}});

  function boot() {
    store = window.WF.createStore();
    if (store.recovery) alert(store.recovery);

    window.addEventListener('wf-save-failed',()=>{
      $('msg').textContent='进度未能写入浏览器，请导出备份后检查可用空间。';
    });
    bindGlobalEvents();
    for (const mod of modules) {
      if (mod.init) mod.init();
    }
    function navigate() {
      const [id, encoded] = location.hash.slice(1).split('/');
      if (id === 'worldstate') {
        location.replace($('worldLink').href);
        return;
      }
      const mod = moduleById.get(id) || modules[0];
      let sub = '';
      try { sub = decodeURIComponent(encoded || ''); } catch {}
      if (!mod.getSubnav().some(item=>String(item.id)===sub)) sub='';
      selectModule(mod.id, sub);
    }
    window.addEventListener('hashchange',navigate);
    navigate();
    function preloadModules() {
      for (const mod of modules) {
        if (mod.preload && mod.dataScript) loadScript(mod.dataScript).catch(() => {});
      }
    }
    if (window.requestIdleCallback) window.requestIdleCallback(preloadModules, { timeout: 900 });
    else setTimeout(preloadModules, 200);
  }

  const api = window.WF || (window.WF = {});
  Object.assign(api, {
    $,
    esc,
    fmt,
    glyph, categoryIcon,
    wikiLink, lineIcon,
    state,
    compareValues,
    registerModule,
    loadScript,
    selectModule,
    render,
    refresh,
    updateCountersOnly,
    removeFilteredRow,
    openDialog,
    boot,
  });
  Object.defineProperty(api, 'store', {
    get() { return store; },
    configurable: true,
  });

  document.addEventListener('DOMContentLoaded', boot);
})();
