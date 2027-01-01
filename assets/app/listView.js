window.WF.listView = function (app) {
  const { $, state, activeModule, render } = app;
  const BATCH_SIZE = 80;
  function removeFilteredRow(row) {
    const index = state.renderedRows.findIndex(x=>x.id===row.dataset.id);
    if (index < 0 || index >= state.renderedCount) return;
    state.renderedRows.splice(index,1);
    state.renderedCount--;
    row.remove();
    if (!state.renderedRows.length) render();
    else if (!state.renderedCount) appendNextBatch();
  }

  let renderContext = null;

  function appendNextBatch() {
    const mod = activeModule();
    const list = $('list');
    const total = state.renderedRows.length;
    if (state.renderedCount >= total) return;

    const prevMore = list.querySelector('.moreRow');
    if (prevMore) prevMore.remove();

    const end = Math.min(total, state.renderedCount + (mod.batchSize ?? BATCH_SIZE));
    const ctx = renderContext;
    const html = [];
    for (let idx = state.renderedCount; idx < end; idx++) {
      const item = state.renderedRows[idx];
      html.push(mod.renderRow(item, ctx));
    }
    state.renderedCount = end;

    if (end < total) {
      html.push(
        `<tr class="moreRow"><td colspan="${mod.columns.length}"><button type="button" class="flat" id="loadMoreBtn">加载更多（剩余 ${total - end} 项）</button></td></tr>`
      );
    }

    list.insertAdjacentHTML('beforeend', html.join(''));
    const moreBtn = $('loadMoreBtn');
    if (moreBtn) moreBtn.onclick = appendNextBatch;
  }

  function getRenderContext() {
    const stamps = new Map();
    const getStamp = (item) => {
      const quote = app.store.getPrice(item.s || item.id);
      return quote?.time ? `${quote.basis || '历史报价'} · ${quote.time}` : '';
    };
    if (app.store.prefs.marketMode) {
      for (const item of state.renderedRows) {
        const stamp = getStamp(item);
        if (stamp) stamps.set(stamp, (stamps.get(stamp) || 0) + 1);
      }
    }
    const commonStamp = [...stamps].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return {
      subId: state.subId,
      gridView: app.store.prefs.layout === 'grid',
      commonStamp,
      multiStamps: stamps.size > 1,
      getStamp,
    };
  }

  return {
    removeFilteredRow,
    appendNextBatch,
    reset() { renderContext = null; },
    prepare() {
      renderContext = getRenderContext();
      return renderContext;
    },
  };
};
