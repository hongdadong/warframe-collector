(function () {
  const WF = window.WF;

  const RIVEN_ICON = WF.categoryIcon('紫卡');
  const rivenPolarities = ['madurai', 'vazarin', 'naramon'];

  function fusionPanel(pool, keys, combo) {
    const {rules} = rivenData();
    const recipes = pool.filter(s=>s.recipe).map(s=>{
      const range = calcStatRange(s,rules.disposition,false,combo,rank,false);
      const selected = keys.includes(s.key);
      return `<div class="rv-recipe${selected?' marked':''}">
        <strong>${esc(s.name.replace('融合 · ',''))}${selected?' · 已选':''}</strong>
        <span>${esc(s.recipe)}</span>
        <span>${formatStatValue(range.min,range.unit)} 至 ${formatStatValue(range.max,range.unit)}</span>
      </div>`;
    });
    return `<details class="rv-fusion"${draft.fusionOpen?' open':''}>
      <summary>融合词条 <span>${recipes.length} 种</span></summary>
      <p>每张紫卡可保留一条融合词条。两条原词条合为一条正词条，另一条随机生成。正负数量不变。以下区间按当前等级与组合计算。</p>
      ${recipes.join('')}
    </details>`;
  }

  const TAGS = ['自用', '毕业', '待洗', '待售'];


  let selectedFamilyId = '';
  let comboKey = '3+1-';
  let rank = 8;
  let posKeys = ['cc', 'cd', 'ms'];
  let negKey = 'zoom';


  function rivenData() {
    return (window.WF_DATA && window.WF_DATA.rivens) || { rules: { combos: {}, types: {}, stats: {} }, families: [] };
  }

  function statPool(fam, variant) {
    return WF.rivenMath.statPool(rivenData().rules, fam, variant);
  }

  WF.canEditRiven = card => {
    const {fam,variant}=findVariant(card.familyId,card.variantId);
    if (!fam || !variant || !rivenData().rules.combos[card.combo]) return false;
    const pool=statPool(fam,variant);
    return card.stats.every(st => pool.some(s=>s.key===st.key && (st.neg?s.canNeg:!s.curseOnly)));
  };

  function matchesFamily(f,query) {
    const clean = str => str.toLowerCase().replace(/[\s._-]+/g,'');
    const q = clean(query);
    return [f,...f.variants].some(v => [v.n,v.en].some(name=>{
      let i=0;
      for (const ch of clean(name || '')) if(ch===q[i]) i++;
      return i===q.length;
    }));
  }
  const {calcStatRange} = WF.rivenMath;
  function formatStatValue(val, unit) {
    if(unit === 'x') return '×'+val.toFixed(2);
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}${unit}`;
  }

  function ensureSelectedFamily(families) {
    if (!families.length) return null;
    const existing = families.find((f) => f.id === selectedFamilyId);
    if (existing) return existing;
    const fallback = families.find((f) => f.en.toLowerCase() === 'braton') || families[0];
    selectedFamilyId = fallback.id;
    return fallback;
  }

  function normalizeSelectedStats(pool) {
    if (!pool.length) return;
    const positive = pool.filter(s=>!s.curseOnly);
    const keys = new Set(positive.map(s => s.key));
    const negPool = pool.filter((s) => s.canNeg);
    const used = new Set();
    let hasFusion=false;
    posKeys = posKeys.map(key=>{
      if (!keys.has(key) || used.has(key) || (hasFusion && key.startsWith('sp_'))) {
        key=positive.find(s=>!s.recipe && !used.has(s.key)).key;
      }
      if (key.startsWith('sp_')) hasFusion=true;
      used.add(key);
      return key;
    });

    if (posKeys.slice(0,rivenData().rules.combos[comboKey].posCount).includes(negKey) || !negPool.some((s) => s.key === negKey)) {
      negKey = (negPool.find((s) => !posKeys.includes(s.key)) || negPool[0] || pool[0]).key;
    }
  }

  function findVariant(familyId, variantId) {
    const families = rivenData().families;
    const fam = families.find(f=>f.id===familyId);
    if (!fam) return { fam: null, variant: null };
    const variant = variantId ? fam.variants.find(v=>v.id===variantId) : fam.variants[0];
    return { fam, variant };
  }

  function familyPicker(host, id, initial, select) {
    const {families,rules} = rivenData();
    const listId = id+'Options';
    host.innerHTML = `<span class="weaponPicker">
      <input type="hidden" id="${id}" value="${WF.esc(initial.id)}">
      <input type="text" role="combobox" aria-label="搜索武器族" aria-expanded="false" aria-autocomplete="list" aria-controls="${listId}" autocomplete="off" placeholder="输入武器名、英文名或类别">
      <span role="listbox" id="${listId}" hidden></span></span>`;
    const input = host.querySelector('[role=combobox]'), list = WF.$(listId);
    let current = initial, hits = [], index = 0;
    input.value = current.n;
    function close() {
      list.hidden = true;
      input.value = current.n;
      input.setAttribute('aria-expanded','false');
      input.removeAttribute('aria-activedescendant');
    }
    function highlight(i) {
      if (!hits.length) return;
      list.children[index]?.setAttribute('aria-selected','false');
      index = (i+hits.length)%hits.length;
      const opt = list.children[index];
      opt.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',opt.id);
      opt.scrollIntoView({block:'nearest'});
    }
    function show(q='') {
      q=q.trim().toLowerCase();
      hits=families.filter(f=>!q || matchesFamily(f,q) || rules.types[f.type].toLowerCase().includes(q));
      list.innerHTML=hits.map((f,i)=>`<span role="option" id="${listId}-${i}" data-index="${i}"><b>${WF.esc(f.n)}</b><small>${WF.esc(f.en)} · ${WF.esc(rules.types[f.type].split('（')[0])}</small></span>`).join('') || '<small>没有匹配的武器</small>';
      input.setAttribute('aria-expanded','true');
      input.removeAttribute('aria-activedescendant');
      list.hidden=false;
      highlight(q?0:Math.max(0,hits.indexOf(current)));
    }
    function choose(i) {
      const f=hits[i];
      if (!f) return;
      const changed=f.id!==current.id;
      current=f;
      WF.$(id).value=f.id;
      close();
      if (changed) select(f);
    }
    input.onfocus=()=>{input.select();show();};
    input.onmousedown=e=>{if(document.activeElement!==input){e.preventDefault();input.focus();}};
    input.onclick=()=>{if(list.hidden){show();input.select();}};
    input.oninput=()=>show(input.value);
    input.onblur=close;
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();
        if(list.hidden)show();else highlight(index+(e.key==='ArrowDown'?1:-1));
      }else if(!list.hidden && (e.key==='Enter'||e.key==='Escape')){
        e.preventDefault();e.stopPropagation();
        if(e.key==='Enter')choose(index);else close();
      }
    };
    list.onmousedown=e=>e.preventDefault();
    list.onclick=e=>{
      const opt=e.target.closest('[data-index]');
      if(opt)choose(Number(opt.dataset.index));
    };
  }

  const esc = WF.esc;
  const option = (value, label, selected, disabled=false) =>
    `<option value="${esc(value)}"${selected?' selected':''}${disabled?' disabled':''}>${esc(label)}</option>`;
  const options = (values, current) => values.map(v=>option(v,v,v===current)).join('');
  let draft = {};
  let tagFilter = '';


  function position(val, range) {
    if (val === '' || val == null || !range) return '';
    const {min,max,unit} = range;
    const tolerance = unit === 'x' ? .00501 : .05001;
    if (val < min-tolerance || val > max+tolerance) return '超出区间';
    return Math.max(0,Math.min(100,Math.round((val-min)*100/(max-min))))+'%';
  }

  function scale(range, val) {
    if (!range) return '暂无区间';
    const pct = position(val,range);
    const point = pct.endsWith('%') ? `<i style="left:${pct}"></i>` : '';
    return `<span>${formatStatValue(range.min,range.unit)}</span><span class="rv-track">${point}</span><span>${formatStatValue(range.max,range.unit)}</span>`;
  }

  function startEditor(card={}) {
    selectedFamilyId = card.familyId || selectedFamilyId;
    rank = card.rank ?? 8;
    comboKey = card.combo || '3+1-';
    const stats = card.stats || [];
    posKeys = ['cc','cd','ms'].map((key,i)=>stats.filter(s=>!s.neg)[i]?.key || key);
    negKey = stats.find(s=>s.neg)?.key || 'zoom';
    draft = {...card, values:Object.fromEntries(stats.map(s=>[s.key,String(s.val)]))};
    location.hash = 'rivens';
  }

  function renderCalculator(container) {
    const {families,rules} = rivenData();
    const fam = ensureSelectedFamily(families);
    if (!fam) return;
    const {variant} = findVariant(fam.id, draft.variantId);
    if (!variant) return;
    const combo = rules.combos[comboKey];
    const pool = statPool(fam,variant);
    normalizeSelectedStats(pool);
    const keys = posKeys.slice(0,combo.posCount);
    if (combo.hasNeg) keys.push(negKey);
    const values = draft.values ||= {};
    const fusionKey = keys.find(key=>key.startsWith('sp_'));
    const rows = keys.map((key,i)=>{
      const def = pool.find(s=>s.key===key);
      const neg = i===combo.posCount;
      const range = calcStatRange(def,rules.disposition,neg,combo,rank,variant.bow);
      return {def,neg,range,key};
    });
    const extra = (key,label,html)=>`<div><label for="rv-${key}">${label}</label>${html}</div>`;
    container.innerHTML = `<form id="rv-work" class="rv-ui">
      <div class="rv-options">
        <div><label for="rv-search">武器族</label><div id="calcWeaponHost"></div></div>
        <div><label for="rvVar">武器变体</label><select id="rvVar" ${fam.variants.length===1?'disabled':''}>${fam.variants.map(v=>option(v.id,v.n,v===variant)).join('')}</select></div>
        <div><label for="rvCombo">词条组合</label><select id="rvCombo">${Object.entries(rules.combos).map(([k,c])=>option(k,c.label,k===comboKey)).join('')}</select></div>
        <div><label for="rvCalcRank">等级</label><select id="rvCalcRank">${options([8,7,6,5,4,3,2,1,0],rank)}</select></div>
      </div>
      ${rules.unconfirmedFamilies.includes(fam.en) ? '<p class="rv-unconfirmed">兼容表尚未收录该武器。区间按 WFCD 武器类别估算，物理词条的适用范围待核实。</p>' : ''}
      <div class="rv-line rv-header"><span>词条</span><span>理论区间</span><span>实际数值</span><span title="从最小值到最大值的相对位置，不代表词条优劣">区间位置</span></div>
      ${rows.map(({def,neg,range,key},i)=>{
        const label = neg?'负词条':'正词条 '+(i+1);
        const choices = pool.filter(s=>neg?s.canNeg:!s.curseOnly).map(s=>option(s.key,s.name,s.key===key,s.key!==key && (keys.includes(s.key) || Boolean(s.recipe && fusionKey && fusionKey!==key)))).join('');
        return `<div class="rv-line rv-row${neg?' penalty':''}">
          <div class="rv-choice"><b>${neg?'负':'正'}</b><select aria-label="${label}" data-index="${i}">${choices}</select>
          ${def.recipe?`<small><span>${esc(def.name)} ＝ </span>${esc(def.recipe)}</small>`:''}</div>
          <div class="rv-scale"></div>
          <div class="rv-value"><input type="number" step="any" required aria-label="${esc(def.name)}实际数值" placeholder="${range.max < 0 ? '输入负数' : '输入数值'}" value="${esc(values[key]??'')}"><span>${esc(range.unit==='x'?'×':range.unit)}</span></div>
          <output aria-live="polite"></output></div>`;
      }).join('')}
      ${fusionPanel(pool,keys,combo)}
      <details id="rv-extra" ${draft.open?'open':''}><summary>更多信息 <span>名称、极性、循环次数、段位、备注</span></summary>
        <div class="rv-extra">
          ${extra('name','紫卡名称',`<input id="rv-name" placeholder="${esc(variant.n)} 裂罅" value="${esc(draft.name||'')}">`)}
          <div role="group" aria-label="紫卡极性"><span class="rv-pol-label">极性</span>
            <div class="rv-polarities">${rivenPolarities.map(id=>
              `<button type="button" data-pol="${id}" aria-label="${WF.views.polarityName(id)}" title="${WF.views.polarityName(id)}" aria-pressed="${draft.pol===id}">${WF.views.polarityIcon(id)}</button>`
            ).join('')}</div>
          </div>
          ${extra('rolls','循环次数',`<input id="rv-rolls" type="number" min="0" value="${esc(draft.rolls??0)}">`)}
          ${extra('mr','段位需求',`<input id="rv-mr" type="number" min="8" max="16" value="${esc(draft.mr??8)}">`)}
          ${extra('note','备注',`<input id="rv-note" value="${esc(draft.note||'')}">`)}
        </div>
      </details>
      <div class="rv-foot"><label for="rv-tag">标签</label><select id="rv-tag">${options(TAGS,draft.tag||TAGS[0])}</select>
        <button type="button" id="rvReset">${draft.id?'取消编辑':'重置'}</button>
        <button class="main" type="submit">${draft.id?'保存修改':'存入仓库'}</button>
      </div></form>`;
    const form = WF.$('rv-work');
    form.querySelectorAll('[data-pol]').forEach(btn=>{
      btn.onclick=()=>{
        draft.pol=draft.pol===btn.dataset.pol?'':btn.dataset.pol;
        form.querySelectorAll('[data-pol]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pol===draft.pol)));
      };
    });
    function redraw(focus) {
      draft.fusionOpen = form.querySelector('.rv-fusion').open;
      draft.open = WF.$('rv-extra').open;
      renderCalculator(container);
      container.querySelector(focus)?.focus({preventScroll:true});
    }
    familyPicker(WF.$('calcWeaponHost'),'familyChoice',fam,f=>{
      selectedFamilyId=f.id;
      draft.variantId='';
      if (f.type !== fam.type) draft.values={};
      redraw('#rvVar');
    });
    form.querySelector('[role=combobox]').id='rv-search';
    WF.$('rvVar').onchange=e=>{draft.variantId=e.target.value;redraw('#rvVar');};
    WF.$('rvCombo').onchange=e=>{comboKey=e.target.value;redraw('#rvCombo');};
    WF.$('rvCalcRank').onchange=e=>{rank=Number(e.target.value);redraw('#rvCalcRank');};
    form.querySelectorAll('[id^="rv-"]:is(input,select):not(#rv-search)').forEach(el=>{
      el.oninput=()=>{draft[el.id.slice(3)]=el.value;};
      el.oninvalid=()=>{WF.$('rv-extra').open=true;};
    });
    form.querySelectorAll('.rv-row').forEach((row,i)=>{
      const {key,neg,range} = rows[i];
      const input=row.querySelector('input');
      row.querySelector('select').onchange=e=>{
        if(neg) negKey=e.target.value;
        else posKeys[i]=e.target.value;
        delete values[key];
        delete values[e.target.value];
        redraw('[data-index="'+i+'"]');
      };
      function update() {
        values[key]=input.value;
        const pct=position(input.value,range);
        row.querySelector('.rv-scale').innerHTML=scale(range,input.value);
        row.querySelector('output').textContent=pct||'—';
        row.classList.toggle('outside',pct==='超出区间');
      }
      input.oninput=update;
      update();
    });
    WF.$('rvReset').onclick=()=>{
      const editing=draft.id;
      draft={};
      if(editing) location.hash='rivens/vault';
      else { startEditor(); renderCalculator(container); }
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if (rows.filter(r=>r.def.recipe).length>1) {
        alert('每张紫卡只能保留一个融合词条，请先替换多余的融合词条。');
        return;
      }
      if(form.querySelector('.outside')&&!confirm('部分数值超出理论区间，请核对等级、正负号和单位。仍要保存吗？'))return;
      const saved = WF.store.saveRiven({
        id:draft.id || crypto.randomUUID?.() || `rv_${Date.now()}`, familyId:fam.id, variantId:variant.id,
        weaponName:variant.n,name:draft.name?.trim()||variant.n+' 裂罅',
        combo:comboKey,rank,pol:draft.pol||'',pinned:Boolean(draft.pinned),rolls:Number(draft.rolls)||0,
        mr:Number(draft.mr)||8,tag:WF.$('rv-tag').value,note:draft.note?.trim()||'',
        stats:rows.map(({key,neg})=>({key,neg,val:Number(values[key])}))
      });
      if (!saved) return;
      draft={};tagFilter='';
      location.hash='rivens/vault';
    };
  }

  const renderVault = WF.rivenVault({
    rivenData, findVariant, statPool, formatStatValue, position, scale, startEditor,
    onChange(id, pinned) {
      if (draft.id !== id) return;
      if (pinned === undefined) draft = {};
      else draft.pinned = pinned;
    },
  });

  WF.registerModule({
    id: 'rivens',
    label: '紫卡',
    iconHtml: RIVEN_ICON,
    dataScript: 'assets/data/rivens.js',
    hideMarketControls: true,
    searchPlaceholder: '搜索武器名称、紫卡名称或备注',

    hideSearch(state) { return state.subId !== 'vault'; },

    hideFilters(state) { return state.subId !== 'vault'; },
    renderFilters(host) {
      host.innerHTML = `<select aria-label="按标签筛选" id="rvFilter">${option('','全部标签',!tagFilter)}${options(TAGS,tagFilter)}</select>
      <button id="rvAddBtn" class="main">＋ 录入紫卡</button>`;
      WF.$('rvAddBtn').onclick=()=>{
        if ((draft.id || Object.values(draft.values || {}).some(Boolean)) && !confirm('放弃尚未保存的内容，录入新紫卡？')) return;
        startEditor();
      };
      WF.$('rvFilter').onchange=e=>{tagFilter=e.target.value;WF.refresh();};
    },

    getNavSummary() {
      return { countText: '' };
    },

    getSubnav() {
      const count = WF.store.getRivens().length;
      return [
        { id: 'vault', label: '我的紫卡仓库', iconHtml: WF.lineIcon('M3 4h18v5H3z M5 9v11h14V9 M10 13h4'), countText: count ? `${count}` : '' },
      ];
    },

    getBanner(subId) {
      if (subId === 'vault') {
        return { title: '我的紫卡仓库', subtitle: '' };
      }
      return { title: draft.id ? '编辑紫卡' : '紫卡 · 词条计算', subtitle: '' };
    },

    getTabs() {
      return [];
    },

    renderCustom(container, state) {
      if (state.subId === 'vault') {
        renderVault(container, state.query, tagFilter);
      } else {
        renderCalculator(container, state.query);
      }
    },
  });
})();
