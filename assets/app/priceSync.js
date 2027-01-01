window.WF.priceSync = function (app) {
  const {$,esc,glyph,state,openDialog,activeModule,render} = app;
  const { MARKET_MODES, fetchJson, getMirror, extractMirrorPrice, extractLivePrice, orderUrl } = window.WF.market;
  function openMarketSettings() {
    if (state.syncBusy) return;
    const prefs = app.store.prefs;
    const isHttps = location.protocol === 'https:';
    const modeOptions = Object.entries(MARKET_MODES)
      .map(([key, label]) => `<option value="${key}">${label}</option>`)
      .join('');

    openDialog(
      '市场价格设置',
      `<label>同步来源<select id="mMode">${modeOptions}</select></label>` +
        `<label id="mMetricRow">统计口径<select id="mMetric"><option value="median">成交中位价</option><option value="min_price">最低卖价</option></select></label>` +
        `<div id="mProxyRow"><label>代理前缀<input id="mPrefix" value="${esc(prefs.proxyPrefix)}"></label><small>仅填写自己信任的代理，将追加编码后的 WFM 接口地址。</small></div>` +
        `<p id="mHint"></p>` +
        `<small>市场价格保存在独立缓存中，不占用个人进度备份。</small>`,
      () => {
        const mode = $('mMode').value;
        const prefix = $('mPrefix').value.trim();
        if (mode === 'proxy' && !/^https?:\/\/\S+$/i.test(prefix)) {
          alert('请填写有效的代理前缀');
          return false;
        }
        $('priceStatus').textContent = '';
        const previous = {...prefs};
        prefs.marketMode = mode;
        prefs.marketMetric = $('mMetric').value;
        prefs.proxyPrefix = prefix;
        if (!app.store.persistPrefs()) {
          Object.assign(prefs,previous);
          $('mHint').textContent='无法保存设置，请检查浏览器可用空间。';
          return false;
        }
      }
    );

    $('mMode').value = prefs.marketMode || 'cdn';
    $('mMetric').value = prefs.marketMetric;

    const updateHint = () => {
      const mode = $('mMode').value;
      const isLive = mode === 'live' || mode === 'proxy';
      $('mProxyRow').hidden = mode !== 'proxy';
      $('mMetricRow').hidden = isLive;
      if (mode === 'live' && isHttps) {
        $('mHint').textContent = '查询实时挂单，请在项目根目录运行 python3 scripts/local_proxy.py 并使用打开的页面。在线站点可选择 jsDelivr、GitHub Raw 或自定义代理。';
      } else if (isLive) {
        $('mHint').textContent = '查询 PC 跨平台在线玩家的最低可见卖价。如遇跨域限制，请在项目根目录运行 python3 scripts/local_proxy.py 并使用打开的页面。';
      } else {
        $('mHint').textContent = 'FrameForgePricing 每日统计。只请求所选来源，失败时保留该来源的旧价。';
      }
    };
    $('mMode').onchange = updateHint;
    updateHint();
  }

  async function syncPrices() {
    if (state.syncBusy) {
      state.syncStop = true;
      state.syncController?.abort();
      return;
    }

    if (!app.store.prefs.marketMode) return openMarketSettings();
    const mod = activeModule();
    const navToken = state.navToken;
    const { marketMode: mode, marketMetric: metric, proxyPrefix: prefix } = app.store.prefs;
    const isLive = mode === 'live' || mode === 'proxy';
    const rawTargets = mod.getSyncTargets ? mod.getSyncTargets(state.renderedRows) : [];
    const work = isLive ? rawTargets.filter((x) => x.s) : rawTargets;
    if (!work.length) {
      $('priceStatus').textContent = '当前列表没有可同步市场价的条目';
      return;
    }

    let completed = 0;
    let quoted = 0;
    let errors = 0;
    let consecutiveErrors = 0;
    let sourceLabel = MARKET_MODES[mode];

    state.syncBusy = true;
    state.syncStop = false;
    $('sync').textContent = '停止同步';
    $('priceStatus').textContent = '正在获取市场数据…';

    try {
      if (isLive) {
        for (const item of work) {
          if (state.syncStop) break;
          $('priceStatus').textContent = `正在查询 ${completed + errors + 1} / ${work.length}　${item.n}`;
          const reqUrl = orderUrl(mode, prefix, item.s);
          try {
            const payload = await fetchJson(reqUrl, state);
            if (state.syncStop) break;
            if (!Array.isArray(payload.data)) throw new Error('无效响应');
            const quote = extractLivePrice(payload.data, item);
            app.store.setPrice(item.s, quote);
            completed++;
            if (window.WF.views.priceValue(quote, mod.id) != null) quoted++;
            consecutiveErrors = 0;
          } catch {
            if (state.syncStop) break;
            errors++;
            if (++consecutiveErrors >= 3) break;
          }

          if (completed + errors < work.length) {
            await new Promise((resolve) => setTimeout(resolve, 420));
          }
        }
      } else {
        const index = await getMirror(mode, state);
        if (index && !state.syncStop) {
          for (const item of work) {
            const quote = extractMirrorPrice(index, item, metric);
            if (quote.p != null || quote.full != null || item.s) {
              app.store.setPrice(item.s || item.id, quote);
              completed++;
              if (window.WF.views.priceValue(quote, mod.id) != null) quoted++;
            }
          }
        }
      }

      const stopped = state.syncStop || consecutiveErrors >= 3 ? '已停止 · ' : '';
      const errNote = errors ? `。请求失败 ${errors} 项，已保留旧价。` : '';
      $('priceStatus').textContent = isLive
        ? `${stopped}${sourceLabel}　更新 ${completed} / ${work.length} 项，有报价 ${quoted} 项${errNote}`
        : `${stopped}${sourceLabel}　同步完成，共匹配到 ${quoted} 项报价`;
    } catch {
      $('priceStatus').textContent = '无法读取价格源，已保留旧价，请检查网络或切换来源。';
    } finally {
      state.syncBusy = false;
      $('sync').innerHTML = `${glyph('arrows-clockwise')}同步价格`;
      if (!app.store.persistPrices()) $('priceStatus').textContent += ' 本次报价未写入缓存。';
      // Finish the shared sync without rebuilding a different page.
      if (navToken === state.navToken && mod === activeModule()) render();
    }
  }

  return {openMarketSettings,syncPrices};
};
