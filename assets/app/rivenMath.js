(function () {
  function statPool(rules, fam, variant) {
    const blocked = new Set(fam.blocked || []);
    const pool = rules.stats[fam.profile || fam.type].filter(s=>!blocked.has(s.key)).map(s=>({
      ...s,
      canNeg:s.canNeg && !s.negative?.some(flag=>variant?.[flag]),
      curseOnly:s.curseOnly || s.positive?.some(flag=>variant?.[flag])
    })).filter(s=>!s.curseOnly || s.canNeg);
    const names = new Map(pool.map(s=>[s.key,s.name]));
    return pool.flatMap(s=>{
      if (!s.pairs) return [s];
      const recipe=s.pairs.filter(([a,b])=>names.has(a)&&names.has(b))
        .map(([a,b])=>names.get(a)+' + '+names.get(b)).join(' 或 ');
      return recipe ? [{...s,name:'融合 · '+s.name,recipe}] : [];
    });
  }
  function calcStatRange(statDef, disp, isNeg, combo, rRank, isBow) {
    const mult = isNeg ? combo.neg : combo.pos;
    if (!mult) return null;
    const bowFactor = isBow && statDef.bowMult ? statDef.bowMult : 1;
    // b is the per-rank coefficient. Full rank uses 9 increments of 10.
    const rankFactor = (rRank + 1) / 9;
    const mid = statDef.b * 90 * (statDef.unit === '%' ? 100 : 1) * disp * mult * bowFactor * rankFactor;
    const a = mid * 0.9;
    const b = mid * 1.1;
    const offset = statDef.unit === 'x' ? 1 : 0;
    return {
      min: offset + Math.min(a, b),
      max: offset + Math.max(a, b),
      unit: statDef.unit || '',
    };
  }

  window.WF.rivenMath = {statPool, calcStatRange};
})();
