window.WF.equipmentParts = function ({ itemById, syncRowStatus, renderParts, isMastered }) {
  const WF = window.WF;
  function setCount(chip, count) {
    const row = chip.closest('tr');
    if (!WF.store.setEquipmentPart(row.dataset.id, chip.dataset.slot, count)) return;
    chip.dataset.held = String(count);
    const need = Number(chip.dataset.target);
    const full = count >= need;
    const quantity = chip.querySelector('.partQty');
    if (quantity) quantity.textContent = count + '/' + need;
    chip.classList.toggle('complete', full);
    chip.classList.toggle('partial', count > 0 && !full);
    const toggle = chip.querySelector('.partToggle');
    toggle?.setAttribute('aria-pressed', String(full));
    if (active === chip && panel.classList.contains('adjust')) updateAdjust();
    syncRowStatus(row,itemById(row.dataset.id));
    if (!chip.isConnected) closePanel();
  }

  const panel = document.createElement('div');
  panel.id = 'partTip';
  panel.hidden = true;
  document.body.append(panel);
  let active, timer, hold, heldChip;
  function closePanel() {
    clearTimeout(timer);
    active?.querySelector('[aria-expanded]')?.setAttribute('aria-expanded','false');
    active = null;
    panel.hidden = true;
    panel.replaceChildren();
  }
  function positionPanel() {
    const r = active.getBoundingClientRect();
    panel.style.left = Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,
      r.left+(r.width-panel.offsetWidth)/2))+'px';
    panel.style.top = Math.max(8,r.top>panel.offsetHeight+10 ? r.top-panel.offsetHeight-5 :
      Math.min(innerHeight-panel.offsetHeight-8,r.bottom+5))+'px';
  }
  function updateAdjust() {
    const {held,target}=active.dataset;
    const step=panel.querySelector('.step');
    step.style.setProperty('--progress',held/target*100+'%');
    step.dataset.empty=String(held==='0');
    step.classList.toggle('filled',held===target);
    const input=step.querySelector('input');
    input.value=held;
    input.setAttribute('aria-valuenow',held);
    panel.querySelector('.partMinus').disabled=Number(held)===0;
    panel.querySelector('.partPlus').disabled=Number(held)>=Number(target);
  }
  function showPanel(chip, choose=false) {
    if (!chip?.isConnected) return;
    clearTimeout(timer);
    if (active===chip && !choose) return;
    closePanel();
    active=chip;
    panel.hidden=false;
    const adjust=chip.matches('.multi:not(.mastered)');
    panel.className=choose?'picker':adjust?'adjust':'';
    panel.setAttribute('role',choose||adjust?'group':'tooltip');
    panel.textContent=chip.dataset.label;
    if (choose) {
      const row=chip.closest('tr');
      const item=itemById(row.dataset.id);
      const slot=chip.dataset.slot;
      const part=item.parts.find(p=>p[0]===slot);
      const selected=WF.store.getEquipmentSlot(item.id,'choices',slot);
      const held=chip.dataset.held==='1';
      panel.innerHTML=`<div class="partHeading"><strong>${WF.esc(part[2])}</strong></div>`+
        (part[3].length>8?'<input type="search" aria-label="搜索部件" placeholder="搜索部件">':'')+
        '<div class="partOptions"></div>';
      const list=panel.querySelector('.partOptions');
      const add=(name,id,owned,action=false)=>{
        const btn=document.createElement('button');
        btn.type='button';
        btn.textContent=name;
        if (!action) btn.setAttribute('aria-pressed',String(held && selected === id));
        btn.onclick=()=>{
          if (!WF.store.setEquipmentChoice(item.id,slot,id,owned)) return;
          closePanel();
          row.querySelector('.partList').innerHTML=renderParts(item);
          syncRowStatus(row,item);
          row.querySelector(`[data-slot="${CSS.escape(slot)}"] button`)?.focus({preventScroll:true});
        };
        (action ? panel.querySelector('.partHeading') : list).append(btn);
      };
      add(held?'取消拥有':'标记拥有','',!held,true);
      for (const [id,name] of part[3]) add(name,id,true);
      const input=panel.querySelector('input');
      if (input) input.oninput=()=>{
        for(const btn of list.children) btn.hidden=!btn.textContent.toLowerCase().includes(input.value.trim().toLowerCase());
      };
      chip.querySelector('button').setAttribute('aria-expanded','true');
    } else if (adjust) {
      const target=Number(chip.dataset.target);
      panel.insertAdjacentHTML('beforeend',`<div class="step">
        <button type="button" data-delta="-1" class="partMinus" aria-label="减少一件">${WF.glyph('minus-bold')}</button>
        <input inputmode="numeric" role="spinbutton" aria-label="持有数量" aria-valuemin="0" aria-valuemax="${target}">
        <button type="button" class="fillTarget" title="补齐部件" aria-label="补齐部件">/ ${target}</button>
        <button type="button" data-delta="1" class="partPlus" aria-label="增加一件">${WF.glyph('plus-bold')}</button>
      </div>`);
      const input=panel.querySelector('input');
      input.onfocus=()=>input.select();
      input.oninput=()=>{
        if (!input.value) return;
        if (/^[0-9]+$/.test(input.value)) setCount(chip,Math.min(target,Number(input.value)));
        if (active===chip) updateAdjust();
      };
      input.onblur=()=>{if(active===chip) updateAdjust()};
      input.onkeydown=e=>{
        if (e.key==='Enter') input.blur();
        if (['ArrowUp','ArrowDown'].includes(e.key)) {
          e.preventDefault();
          setCount(chip,Math.max(0,Math.min(target,Number(chip.dataset.held)+(e.key==='ArrowUp'?1:-1))));
        }
      };
      panel.querySelector('.fillTarget').onclick=()=>setCount(chip,target);
      panel.querySelector('.partMinus').onclick=()=>setCount(chip,Number(chip.dataset.held)-1);
      panel.querySelector('.partPlus').onclick=()=>setCount(chip,Number(chip.dataset.held)+1);
      updateAdjust();
    }
    positionPanel();
    if (choose) panel.querySelector('input, .partOptions button').focus({preventScroll:true});
  }

  function bindListEvents() {
    const list=WF.$('list');
    const choosing=()=>panel.classList.contains('picker') && !panel.hidden;
    function leave() {
      if (!choosing() && !panel.querySelector('input:focus')) timer=setTimeout(closePanel,180);
    }
    panel.onpointerenter=()=>clearTimeout(timer);
    panel.onpointerleave=leave;
    for(const type of ['resize','hashchange','scroll']) window.addEventListener(type,e=>{
      if (!panel.contains(e.target instanceof Node ? e.target : null)) closePanel();
    },true);
    new MutationObserver(()=>{if(active&&!active.isConnected) closePanel();}).observe(list,{childList:true,subtree:true});
    document.addEventListener('pointerdown',e=>{
      if (!panel.contains(e.target) && !active?.contains(e.target)) closePanel();
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape' && active){
        const trigger=active.querySelector('button');
        trigger?.focus({preventScroll:true});
        closePanel();
      }
    });
    document.addEventListener('focusin',e=>{
      if (active && !panel.contains(e.target) && !active.contains(e.target)) closePanel();
    });
    list.addEventListener('pointerover',e=>{
      if(e.pointerType==='mouse' && !choosing()) showPanel(e.target.closest('.partChip'));
    });
    list.addEventListener('pointerout',e=>{
      if(active?.contains(e.target) && !active.contains(e.relatedTarget)) leave();
    });
    list.addEventListener('focusin',e=>{
      if(e.target.matches(':focus-visible')) showPanel(e.target.closest('.partChip'));
    });
    list.addEventListener('keydown',e=>{
      if(e.target.closest('.multi') && e.key==='ArrowDown'){
        e.preventDefault();
        showPanel(e.target.closest('.multi'));
        panel.querySelector('button:enabled')?.focus();
      }
    });
    list.addEventListener('pointerdown',e=>{
      heldChip=null;
      const chip=e.target.closest('.partChip');
      if (chip && e.pointerType==='touch') hold=setTimeout(()=>{
        heldChip=chip;
        showPanel(chip);
      },450);
    });
    for(const type of ['pointerup','pointercancel','pointermove']) list.addEventListener(type,()=>clearTimeout(hold));
    list.addEventListener('click',e=>{
      if(WF.state.moduleId!=='equipment') return;
      const row=e.target.closest('tr[data-id]');
      if(!row) return;
      if(e.target.closest('button.state')){
        const item=itemById(row.dataset.id);
        if (!WF.store.setEquipmentMastery(item.id,!isMastered(item))) return;
        closePanel();
        row.querySelector('.partList').innerHTML=renderParts(item);
        syncRowStatus(row,item);
        return;
      }
      const chip=e.target.closest('.partToggle')?.closest('.partChip');
      if(!chip || heldChip===chip) return;
      if(chip.classList.contains('hasChoice')){
        if(choosing() && active===chip) closePanel();
        else showPanel(chip,true);
        return;
      }
      const held=Number(chip.dataset.held);
      setCount(chip, held>=Number(chip.dataset.target)?held-1:held+1);
    });
  }

  return bindListEvents;
};
