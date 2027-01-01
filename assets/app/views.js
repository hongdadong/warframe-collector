(function () {
  const empty = '<span class="emptyValue">—</span>';

  const polarities = {
    madurai: ['Madurai', 'Madurai_Pol.png'],
    vazarin: ['Vazarin', 'Vazarin_Pol.png'],
    naramon: ['Naramon', 'Naramon_Pol.png'],
    zenurik: ['Zenurik', 'Zenurik_Pol.png'],
    unairu: ['Unairu', 'Unairu_Pol.png'],
    penjaga: ['Penjaga', 'Penjaga_Pol.png'],
    umbra: ['Umbra', 'Umbra_Pol.png'],
    universal: ['通用', 'Universal_Pol.png'],
    aura: ['光环', 'Aura_Pol.png'],
  };

  function polarityName(id) {
    return Object.hasOwn(polarities, id) ? polarities[id][0] : id || '无极性';
  }

  function polarityIcon(id) {
    if (!Object.hasOwn(polarities, id)) return empty;
    const [name, file] = polarities[id];
    return `<img class="polarity-icon" src="assets/icons/polarity/${file}" width="20" height="20" alt="${name}" title="${name}">`;
  }

  function priceValue(quote, moduleId) {
    if (moduleId === 'mods') return quote?.p ?? quote?.full;
    return moduleId === 'arcanes' ? quote?.full : quote?.p;
  }

  function renderPriceCell(item, ctx, moduleId) {
    const quote = window.WF.store.getPrice(item.s || item.id);
    const value = priceValue(quote,moduleId);
    if (value == null) return `<td>${empty}</td>`;
    const priceText = `${Number(value.toFixed(2))} P`;
    const stamp = ctx.getStamp(item);
    const subStamp = stamp && stamp !== ctx.commonStamp ? `<small>${window.WF.esc(stamp)}</small>` : '';
    const slug = quote?.slug || item.s;
    if (!slug) return `<td><span>${priceText}</span>${subStamp}</td>`;
    return (
      `<td><a title="${window.WF.esc(stamp || '打开市场')}" target="_blank" rel="noopener" href="https://warframe.market/zh-hans/items/${window.WF.esc(slug)}">` +
      `${priceText}</a>${subStamp}</td>`
    );
  }
  function zhWikiLink(item) {
    const term = item.en || item.n;
    if (!term) return '';
    const query = encodeURIComponent(term);
    return (
      `<a class="iconLink zhWikiLink" href="https://warframe.huijiwiki.com/index.php?search=${query}&amp;go=Go" ` +
      `target="_blank" rel="noopener noreferrer" title="中文维基（灰机）· ${window.WF.esc(item.n)}" ` +
      `aria-label="${window.WF.esc(item.n)} 中文维基">${window.WF.lineIcon('M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14')}</a>`
    );
  }

  function dropLink(term) {
    if (!term) return '';
    const query = encodeURIComponent(term);
    return (
      `<a class="iconLink dropLink" href="https://drop.wf.wiki/search?q=${query}" ` +
      `target="_blank" rel="noopener noreferrer" title="掉落查询 · ${window.WF.esc(term)}" ` +
      `aria-label="查询 ${window.WF.esc(term)} 的掉落">${window.WF.lineIcon('M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4')}</a>`
    );
  }

  function itemLinks(item) {
    return `<span class="itemLinks">${zhWikiLink(item)}${window.WF.wikiLink(item)}${dropLink(item.en || item.n)}</span>`;
  }

  function renderLinksCell(item) {
    return `<td class="linksCell">${itemLinks(item)}</td>`;
  }

  window.WF.views = {empty, polarityName, polarityIcon, priceValue, renderPriceCell, zhWikiLink, dropLink, itemLinks, renderLinksCell};
})();
