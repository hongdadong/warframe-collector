window.WF.rivenVault = function ({
  rivenData, findVariant, statPool, formatStatValue, position, scale, startEditor, onChange,
}) {
  const WF = window.WF;
  const { esc } = WF;
  const { calcStatRange } = WF.rivenMath;

  function comparison(cards) {
    if (cards.length < 2) return '';
    const {rules}=rivenData();
    const labels=new Map();
    const columns=cards.map(card=>{
      const {fam,variant}=findVariant(card.familyId,card.variantId);
      const pool=fam&&variant?statPool(fam,variant):[];
      const cells=new Map();
      for (const stat of card.stats) {
        const def=pool.find(s=>s.key===stat.key);
        const combo=rules.combos[card.combo];
        const range=def&&combo?calcStatRange(def,rules.disposition,stat.neg,combo,card.rank??8,variant?.bow):null;
        labels.set(stat.key,def?.name||stat.key);
        cells.set(stat.key,`<span class="${stat.neg?'penalty':''}">${esc(formatStatValue(stat.val,range?.unit||''))}</span>
          <small>${stat.neg?'负':'正'} · ${position(stat.val,range)||'—'}</small>`);
      }
      return cells;
    });
    return `<div class="rv-compare" tabindex="0" role="region" aria-label="置顶紫卡对比">
      <table><thead><tr><th>词条对比</th>${cards.map((c,i)=>`<th scope="col">${i+1} · ${esc(c.name)}<small>${esc(c.weaponName)} · 等级 ${esc(c.rank??8)}</small></th>`).join('')}</tr></thead>
      <tbody>${[...labels].map(([key,label])=>`<tr><th scope="row">${esc(label)}</th>${columns.map(col=>`<td>${col.get(key)||'—'}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
  }

  function renderVault(container, query, tagFilter) {
    const {rules}=rivenData();
    const cards=WF.store.getRivens();
    const visible=cards.filter(c=>(!tagFilter||c.tag===tagFilter)&&
      [c.name,c.weaponName,c.note,c.tag].join(' ').toLowerCase().includes(query));
    const byId = new Map(cards.map(c => [String(c.id),c]));
    const pins=visible.filter(c=>c.pinned);
    const ordered=[...pins,...visible.filter(c=>!c.pinned)];
    container.innerHTML=`<section class="rv-ui">
      ${comparison(pins)}
      <div class="rv-cards">${ordered.map(card=>{
        const {fam,variant}=findVariant(card.familyId,card.variantId);
        const pool=fam&&variant?statPool(fam,variant):[];
        const pinned=Boolean(card.pinned);
        return `<article class="rv-card" data-card="${esc(card.id)}">
          <header><strong>${esc(card.name)}</strong><span>${esc(card.tag||'')}</span></header>
          <small>${esc(card.weaponName)} · 等级 ${esc(card.rank??8)}${card.pol ? ' · '+WF.views.polarityIcon(card.pol) : ''} · ${esc(card.rolls??0)} 洗 · 段位 ${esc(card.mr??8)}</small>
          <div class="rv-stats">${card.stats.map(st=>{
            const def=pool.find(d=>d.key===st.key);
            const range=def&&rules.combos[card.combo]?calcStatRange(def,rules.disposition,st.neg,rules.combos[card.combo],card.rank??8,variant?.bow):null;
            const pct=position(st.val,range);
            return `<div class="rv-card-stat${st.neg?' penalty':''}${pct==='超出区间'?' outside':''}">
              <div><span>${esc(def?.name||st.key)}</span><b>${esc(formatStatValue(st.val,range?.unit||''))}</b><output>${pct}</output></div>
              <div class="rv-scale">${scale(range,st.val)}</div>
              ${def?.recipe?`<small class="rv-source">${esc(def.recipe)}</small>`:''}</div>`;
          }).join('')}</div>
          ${card.note?`<p>${esc(card.note)}</p>`:''}
          <footer><button data-pin aria-pressed="${pinned}">${pinned?'取消置顶':'置顶对比'}</button><button data-edit>编辑</button><button data-remove>删除</button></footer>
        </article>`;
      }).join('')}</div>
      ${ordered.length?'':`<p class="rv-empty">${cards.length?'没有符合条件的紫卡':'还没有紫卡，点击「录入紫卡」开始记录。'}</p>`}</section>`;
    container.querySelectorAll('[data-card]').forEach(el=>{
      const card=byId.get(el.dataset.card);
      el.querySelector('[data-pin]').onclick=()=>{
        if (!WF.store.saveRiven({...card,pinned:!card.pinned})) return;
        onChange(card.id, !card.pinned);
        WF.refresh();
      };
      const edit=el.querySelector('[data-edit]');
      if (WF.canEditRiven(card)) edit.onclick=()=>startEditor(card);
      else {
        edit.disabled=true;
        edit.textContent='词条或武器已变更';
        edit.title='保留原始记录，当前规则下无法编辑';
      }
      el.querySelector('[data-remove]').onclick=()=>{
        if(!confirm('删除紫卡「'+card.name+'」？'))return;
        if (!WF.store.deleteRiven(card.id)) return;
        onChange(card.id);
        WF.refresh();
      };
    });
  }

  return renderVault;
};
