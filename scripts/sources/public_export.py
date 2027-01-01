"""Keep only Riven and arcane pack fields from a pinned Public Export Plus revision."""
import json
import re

REPO = 'calamity-inc/warframe-public-export-plus'
CLASSES = {
    "LotusArchgun": "archgun", "LotusRifle": "rifle", "LotusShotgun": "shotgun",
    "LotusPistol": "pistol", "LotusModularPistol": "pistol",
    "PlayerMeleeWeapon": "melee", "LotusModularMelee": "melee",
}
KEYS = dict(zip(
    """ArmorPiercingDamage CritChance CritDamage ElectricityDamage FireDamage FireRate FreezeDamage
    ImpactDamage ProcTime SlashDamage StunChance ToxinDamage AmmoMax ClipMax DamageAmount
    FireIterations ProjectileSpeed PunctureDepth RecoilReduction ReloadSpeed FactionDamageCorpus
    FactionDamageGrineer FactionDamageInfested ZoomFov WeakpointDamage WeakpointCriticalChance
    AmmoEfficiency MagazineReloadHolstered StatusDamage GasDamage CorrosiveDamage ViralDamage
    RadiationDamage BlastDamage MagneticDamage FactionDamageOrokin FactionDamageTechrot
    FactionDamageScaldra MeleeDamage ComboDuration SlideAttackCritChance MeleeRangeInc
    MeleeFinisherDamage MeleeComboEfficiency MeleeComboInitialBonus MeleeComboPointsOnHit
    MeleeComboBonusOnHit MeleeHeavyAttackDamage MeleeHeavyAttackCharge MeleeParryAngle MeleeSlamDamage""".split(),
    """punc cc cd elec heat fr cold imp sd slash sc toxin ammo mag dmg ms spd pt rec rld
    fac_c fac_g fac_i zoom sp_wpdmg sp_wpcrit sp_ammoeff sp_holster sp_status sp_gas sp_corrosive
    sp_viral sp_radiation sp_blast sp_magnetic sp_orokin sp_techrot sp_scaldra dmg cdur slide rng
    fin heff ic cgain ccount sp_heavydmg sp_windup sp_parry sp_slam""".split(), strict=True))


def key(tag, kind):
    tag = tag.removeprefix('Weapon').removesuffix('Mod').replace('MeleeFaction', 'Faction')
    return 'as' if kind == 'melee' and tag == 'FireRate' else KEYS.get(tag, tag)


def concrete_id(path):
    # These abstract parents are not themselves present in WFCD.
    parent, _, name = path.rpartition('/')
    names = {"DarkDaggerBase": "DarkDagger", "QuadShotgunBase": "QuadShotgun"}
    return parent + '/' + names.get(name, name)


def exclusions(raw):
    result = {}
    for path, tags in raw.items():
        result[concrete_id(path)] = sorted(key(tag, '') for tag in tags)
    return result



def latest_revision(fetch):
    url = f'https://api.github.com/repos/{REPO}/commits/senpai'
    sha = json.loads(fetch(url))['sha']
    if not re.fullmatch('[0-9a-f]{40}', sha):
        raise ValueError('Invalid Public Export Plus revision')
    return sha


def snapshot(ref, fetch):
    def read(file):
        return json.loads(fetch(f'https://raw.githubusercontent.com/{REPO}/{ref}/{file}.json'))

    upgrades = read('ExportUpgrades')
    packs = read('ExportBoosterPacks')
    zh = read('dict.zh')
    en = read('dict.en')
    def label(tag):
        return zh.get(tag) or en.get(tag) or tag.split('/')[-1]

    profiles = {}
    for path, raw in upgrades.items():
        if not raw.get('mergeOptions'):
            continue
        name = path.split('/')[-1].removesuffix('RandomModRare')
        entries = []
        for entry in raw['upgradeEntries']:
            val = entry['upgradeValues'][0]
            entries.append(dict(tag=entry['tag'], name=label(val['locTag']), value=val['value'],
                                reverse=val.get('reverseValueSymbol', False),
                                advanced=entry['isAdvancedTrait'], buff=entry['canBeBuff'],
                                curse=entry['canBeCurse'], positive=entry.get('buffRestrictions', []),
                                negative=entry.get('curseRestrictions', [])))
        profiles[name] = dict(entries=entries, recipes=raw['mergeOptions'], weapons=raw['compatibleItems'])
    if profiles.keys() != CLASSES.keys():
        raise ValueError(f'Unexpected Riven classes: {profiles.keys() ^ CLASSES.keys()}')
    arcane = {}
    for path, pack in packs.items():
        if 'ArcanePack' in path.split('/')[-1]:
            name = label(pack['name']).removesuffix('赋能组合包').strip()
            for item in pack['components']:
                uid = item['Item']
                if uid in arcane and arcane[uid] != name:
                    raise ValueError(f'Multiple arcane packs for {uid}')
                arcane[uid] = name
    blocked = read('supplementals/riven_unrollables')
    if not arcane or not blocked:
        raise ValueError('Incomplete Public Export Plus data')
    return dict(revision=ref, profiles=profiles, arcane=arcane, blocked=blocked)


def build_profiles(source):
    profiles, compatible = {}, {}
    for group, raw in source['profiles'].items():
        kind = CLASSES[group]
        profile = {'LotusModularPistol':'kitgun','LotusModularMelee':'zaw'}.get(group, kind)
        for uid in raw['weapons']:
            compatible[concrete_id(uid)] = (kind, profile)
        stats, tags = {}, {}
        for row in raw['entries']:
            k = key(row['tag'], kind)
            if row['advanced'] and not k.startswith('sp_'):
                k = 'sp_' + k
            if k in stats:
                raise ValueError(f'Duplicate Riven stat: {group} {k}')
            tags[row['tag']] = k
            name = re.sub(r'<[^>]*>|\|[^|]+\||%', '', row['name']).strip()
            if k == 'cdur':
                name = name.removeprefix('秒')
            unit = {'pt':'m','rng':'m','cdur':'s','ic':''}.get(k, 'x' if 'FactionDamage' in row['tag'] else '%')
            b = row['value'] * (-1 if row['reverse'] else 1)
            # Update 45: scale only known pre-buff IPS bases, not already adjusted exports.
            if k in ('punc','imp','slash') and b in (.01,.0133,.01333,.013333):
                b *= 1.5
            stat = dict(key=k, name=name, unit=unit, b=b, canNeg=row['curse'] and not row['advanced'])
            if not row['buff'] and not row['advanced']:
                stat['curseOnly'] = True
            if k == 'fr' and kind == 'rifle':
                stat['bowMult'] = 2
            if row['advanced']:
                stat['pairs'] = []
            for sign in ('positive','negative'):
                flags = [x.removeprefix('Not').lower() for x in row[sign] if x != 'DamageTypes']
                if flags:
                    stat[sign] = flags
            stats[k] = stat
        for rec in raw['recipes']:
            out, a, b = [tags[rec[t]] for t in ('resultTag','primaryIngredient','secondaryIngredient')]
            stats[out]['pairs'].append([a,b])
        if not raw['weapons'] or not raw['recipes'] or any(s.get('pairs') == [] for s in stats.values()):
            raise ValueError(f'Incomplete profile {group}')
        profiles[profile] = list(stats.values())
    return profiles, compatible, exclusions(source['blocked'])
