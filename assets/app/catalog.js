(function () {
  const WF = window.WF = window.WF || {};
  const empty = [];

  WF.completionTabs = function (items, isDone, pending, complete) {
    const done = items.filter(isDone).length;
    return [
      { label: '全部', count: items.length },
      { label: pending, count: items.length - done },
      { label: complete, count: done },
    ];
  };

  // Catalog arrays are replaced on load. Only index immutable item data.
  WF.createCatalog = function (key, categories, isDone) {
    let source;
    let byId;
    let groups;

    function allItems() {
      const items = window.WF_DATA[key] || empty;
      if (items !== source) {
        byId = new Map();
        groups = new Map();
        for (const item of items) {
          byId.set(item.id, item);
          for (const id of new Set(categories(item).map(String))) {
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id).push(item);
          }
        }
        source = items;
      }
      return items;
    }

    function filterBySub(id = '') {
      const items = allItems();
      return id === '' ? items : groups.get(String(id)) || empty;
    }

    function countText(id) {
      const items = filterBySub(id);
      let done = 0;
      for (const item of items) if (isDone(item)) done++;
      return `${done}/${items.length}`;
    }

    return {
      allItems,
      filterBySub,
      countText,
      itemById(id) {
        allItems();
        return byId.get(id);
      },
      groupIds() {
        allItems();
        return [...groups.keys()];
      },
    };
  };
})();
