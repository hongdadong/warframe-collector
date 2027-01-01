window.WF.mastery = function (app) {
  const {$,fmt,openDialog} = app;
  const XP_LABELS = [
    '战甲', '主要武器', '次要武器', '近战武器', '组合枪', '任务',
    '钢铁之路任务', '航道星舰内源之力', '漂泊者内源之力', '守护', '守护武器',
    '同伴', '曲翼', '曲翼枪械', '曲翼近战武器', '增幅器', 'K式悬浮板', '殁世机甲',
  ];

  const XP_GROUPS = [
    ['装备', [0, 1, 2, 3, 4, 15]],
    ['守护、同伴与曲翼', [9, 10, 11, 12, 13, 14]],
    ['载具、任务与内源', [16, 17, 5, 6, 7, 8]],
  ];

  function rankOf(xp) {
    const rank = xp < 2250000
      ? Math.floor(Math.sqrt(xp / 2500))
      : 30 + Math.floor((xp - 2250000) / 147500);
    const label = (n) => (n > 30 ? `传奇 ${n - 30}` : `${n} 段`);
    const next = rank < 30 ? 2500 * (rank + 1) ** 2 : 2250000 + (rank - 29) * 147500;
    const start = rank < 30 ? 2500 * rank * rank : next - 147500;
    return { rank, name: label(rank), target: label(rank + 1), start, next };
  }

  function updateRankBadge() {
    const totalXp = app.store.save.xp.reduce((sum, n) => sum + n, 0);
    const info = rankOf(totalXp);
    const pct = ((totalXp - info.start) / (info.next - info.start)) * 100;
    $('xp').innerHTML = `<b>${info.name}</b><span>${fmt(totalXp)} 经验</span><i><em style="width:${pct}%"></em></i>`;
    $('xp').title = `距${info.target} 还差 ${fmt(info.next - totalXp)}`;
  }

  function openExperienceDialog() {
    const caps = (app.store.save.caps || app.store.DEFAULT_CAPS).slice();
    const baseline = app.store.save.xp.slice();
    const input = (i, key, val) =>
      `<input id="${key}${i}" class="${key}" inputmode="numeric" autocomplete="off" aria-label="${XP_LABELS[i]}${key === 'c' ? '经验上限' : '当前经验'}" aria-describedby="err${i}" value="${fmt(val)}">`;

    const sections = XP_GROUPS.map(([title, ids]) =>
      `<section class="xpGroup"><h3>${title}</h3>` +
      '<div class="xpColumns"><span>分类</span><span>当前经验</span><span>上限</span></div>' +
      ids.map(i =>
        `<div class="xpair"><span class="xname">${XP_LABELS[i]}</span>` +
        input(i, 'e', baseline[i]) + input(i, 'c', caps[i]) +
        `<small id="err${i}"></small></div>`
      ).join('') + '</section>'
    ).join('');

    openDialog('段位经验', `<div id="estimate"></div><small id="xnotice" role="status"></small><div class="gridXP">${sections}</div>`, () => {
      const result = preview();
      if (!result.valid) {
        $('form').querySelector('[aria-invalid="true"]')?.focus();
        return false;
      }
      app.store.save.caps = result.limits;
      app.store.save.xp = result.values;
      if (!app.store.persistSave()) {
        $('xnotice').textContent = '保存失败，原经验未更改。请检查浏览器可用空间。';
        return false;
      }
      updateRankBadge();
    });

    const form = $('form');
    const parseIntStr = (s) => {
      const trimmed = s.trim();
      return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(trimmed) ? Number(trimmed.replaceAll(',', '')) : NaN;
    };

    function preview() {
      const values = XP_LABELS.map((_, i) => parseIntStr($(`e${i}`).value));
      const limits = XP_LABELS.map((_, i) => parseIntStr($(`c${i}`).value));
      let valid = true;

      values.forEach((cur, i) => {
        const eEl = $(`e${i}`);
        const cEl = $(`c${i}`);
        const row = eEl.closest('.xpair');
        const max = limits[i];
        const errE = !app.store.isNat(cur);
        const errC = !app.store.isNat(max) || !max;
        const msg = errE ? '请输入非负整数' : errC ? '上限须为正整数' : cur > max ? '当前经验不能超过上限' : '';
        row.classList.toggle('reached', !msg && cur === max);
        row.classList.toggle('invalid', Boolean(msg));
        eEl.setAttribute('aria-invalid', String(Boolean(msg) && (errE || !errC)));
        cEl.setAttribute('aria-invalid', String(Boolean(msg) && (errC || !errE)));
        $(`err${i}`).textContent = msg;
        if (msg) valid = false;
      });

      const sum = values.every(v => app.store.isNat(v)) ? values.reduce((a, b) => a + b, 0) : baseline.reduce((a, b) => a + b, 0);
      if (!app.store.isNat(sum)) valid = false;
      const info = rankOf(sum);
      const pct = ((sum - info.start) / (info.next - info.start)) * 100;
      $('estimate').innerHTML =
        `<div class="xpHeroTop">` +
          `<div class="xpRankBlock"><span class="xpRankBadge">${info.name}</span><b>${fmt(sum)} 经验</b></div>` +
          `<div class="xpNextBlock">距${info.target}还差 <b>${fmt(info.next - sum)}</b></div>` +
        `</div>` +
        `<div class="meter"><div style="width:${pct}%"></div></div>`;
      $('xnotice').textContent = valid ? '' : '请检查标红项的数值范围';
      form.querySelector('.main').disabled = !valid;
      return { values, limits, valid };
    }

    for (const el of form.querySelectorAll('input')) {
      el.onfocus = () => { el.value = el.value.replaceAll(',', ''); el.select(); };
      el.oninput = preview;
      el.onblur = () => {
        const num = parseIntStr(el.value);
        if (app.store.isNat(num)) el.value = fmt(num);
      };
    }

    preview();
    const heading = form.querySelector('strong');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  return {openExperienceDialog,updateRankBadge};
};
