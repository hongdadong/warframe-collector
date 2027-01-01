(function () {
  const MIRROR_URLS = {
    cdn: 'https://cdn.jsdelivr.net/gh/WyrmStudios/FrameForgePricing@main/price_history_latest.json',
    git: 'https://raw.githubusercontent.com/WyrmStudios/FrameForgePricing/main/price_history_latest.json',
  };

  const MARKET_MODES = {
    cdn: 'jsDelivr',
    git: 'GitHub Raw',
    live: '实时挂单',
    proxy: '自定义代理',
  };

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .replaceAll('&', 'and')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  }

  async function fetchJson(url, state) {
    state.syncController = new AbortController();
    const timer = setTimeout(() => state.syncController.abort(), 20000);
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        signal: state.syncController.signal,
        credentials: 'omit',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function buildMirrorIndex(raw) {
    const map = new Map();
    for (const [name, list] of Object.entries(raw)) {
      if (!Array.isArray(list)) continue;
      for (const order of list) {
        if (!order?.item_id || !['closed', 'sell'].includes(order.order_type)) continue;
        if (!/^\d{4}-\d\d-\d\d/.test(order.datetime || '')) continue;
        const key = `${order.item_id}|${order.mod_rank ?? 0}|${order.order_type}`;
        if (!map.has(key) || map.get(key).datetime < order.datetime) {
          map.set(key, order);
        }
        map.set(`name:${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`, {
          id: order.item_id,
          slug: slugify(name),
        });
      }
    }
    if (map.size < 100) throw new Error('无效的镜像数据');
    return map;
  }

  function extractMirrorPrice(index, item, metric) {
    const candidates = [];
    if (item.s) candidates.push(item.s);
    if (item.en) {
      const base = slugify(item.en);
      if (base) {
        candidates.push(`${base}_set`);
        candidates.push(base);
      }
    }
    let hit = null;
    for (const cand of candidates) {
      hit = index.get(`name:${cand.replace(/[^a-z0-9]/g, '')}`);
      if (hit) break;
    }
    const itemId = hit?.id || null;
    const dates = new Set();

    const pick = (rank) => {
      if (!itemId) return null;
      const orderType = metric === 'median' ? 'closed' : 'sell';
      const entry = index.get(`${itemId}|${rank}|${orderType}`);
      if (!entry || !Number.isFinite(entry[metric]) || entry[metric] <= 0) return null;
      dates.add(entry.datetime.slice(0, 10));
      return entry[metric];
    };

    const p = pick(0);
    const full = item.rank != null ? pick(item.rank) : null;
    return {
      p,
      full,
      slug: hit?.slug || item.s || '',
      time: [...dates].join(' / '),
      basis: metric === 'median' ? '成交中位' : '最低卖价',
    };
  }

  function extractLivePrice(orders, item) {
    const sells = orders.filter(
      (o) => o.type === 'sell' && o.visible !== false && o.user?.status === 'ingame' && Number.isSafeInteger(o.platinum) && o.platinum > 0
    );
    const minByRank = (rank) =>
      sells
        .filter((o) => Number(o.rank ?? 0) === rank)
        .map((o) => o.platinum)
        .sort((a, b) => a - b)[0] ?? null;
    return {
      p: minByRank(0),
      full: item.rank != null ? minByRank(item.rank) : null,
      time: new Date().toLocaleString('zh-CN'),
      basis: '实时最低',
    };
  }

  async function getMirror(mode, state) {
    if (!Object.hasOwn(MIRROR_URLS, mode)) throw new Error('请选择价格源');
    return buildMirrorIndex(await fetchJson(MIRROR_URLS[mode], state));
  }

  function orderUrl(mode, prefix, slug) {
    const api = 'https://api.warframe.market/v2/orders/item/' + slug;
    if (mode === 'proxy') return prefix + encodeURIComponent(api);
    return location.origin === 'http://127.0.0.1:17862' ? '/orders/' + slug : api;
  }

  window.WF.market = { MARKET_MODES, fetchJson, getMirror, extractMirrorPrice, extractLivePrice, orderUrl };
})();
