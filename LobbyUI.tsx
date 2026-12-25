import {
  Activity,
  Award,
  Check,
  Gift,
  Lock,
  Play,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  User,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  BUNDLE_LIST,
  GAME_MODES,
  getWeaponUpgradeCost,
  RARITY_COLORS,
  WEAPON_LIST,
  WEAPON_SKIN_LIST,
} from '../constants';
import type {
  BundleId,
  GameModeId,
  GraphicsQuality,
  LobbyTab,
  PlayerProgress,
  WeaponId,
  WeaponSkinId,
} from '../types';
import {gameAudio} from '../utils';

interface LobbyUIProps {
  progress: PlayerProgress;
  setProgress: React.Dispatch<React.SetStateAction<PlayerProgress>>;
  activeTab: LobbyTab;
  setActiveTab: (tab: LobbyTab) => void;
  onStartMatch: () => void;
  sfxMuted: boolean;
  onToggleSfx: () => void;
  musicMuted: boolean;
  onToggleMusic: () => void;
  assistOn: boolean;
  onToggleAssist: () => void;
  onOpenHowToPlay: () => void;
}

const TAB_ITEMS: Array<{id: LobbyTab; label: string; icon: React.ReactNode}> = [
  {id: 'play', label: 'PLAY', icon: <Play size={14} />},
  {id: 'guns', label: 'GUNS', icon: <Target size={14} />},
  {id: 'bundles', label: 'OUTFITS', icon: <Shield size={14} />},
  {id: 'store', label: 'STORE', icon: <ShoppingBag size={14} />},
  {id: 'profile', label: 'PROFILE', icon: <User size={14} />},
  {id: 'settings', label: 'SET', icon: <Settings size={14} />},
];

function StatBar({label, value, max, color}: {label: string; value: number; max: number; color: string}) {
  const pct = Math.min(100, Math.max(8, (value / max) * 100));
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="w-12 text-slate-400 font-bold tracking-wider">{label}</span>
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{width: `${pct}%`}} />
      </div>
      <span className="w-7 text-right font-bold text-slate-200">{value}</span>
    </div>
  );
}

/** Interactive 3D Lobby HUD leaving the center showcase open for character inspection. */
export function LobbyUI({
  progress,
  setProgress,
  activeTab,
  setActiveTab,
  onStartMatch,
  sfxMuted,
  onToggleSfx,
  musicMuted,
  onToggleMusic,
  assistOn,
  onToggleAssist,
  onOpenHowToPlay,
}: LobbyUIProps) {
  const [crateResult, setCrateResult] = useState<string>('');
  const selectedWeapon = WEAPON_LIST.find((w) => w.id === progress.equippedWeapon) ?? WEAPON_LIST[0];
  const weaponLevel = progress.weaponLevels[selectedWeapon.id] ?? 1;
  const upgradeCost = getWeaponUpgradeCost(weaponLevel);
  const rank = 1 + Math.floor(progress.xp / 400);
  const rankPct = ((progress.xp % 400) / 400) * 100;

  const selectMode = (mode: GameModeId) => {
    gameAudio.playCrispClick();
    setProgress((prev) => ({...prev, selectedMode: mode}));
  };

  const equipWeapon = (id: WeaponId) => {
    gameAudio.playCrispClick();
    setProgress((prev) => {
      const nextLoadout = prev.loadout.includes(id)
        ? prev.loadout
        : [id, ...prev.loadout.slice(0, 3)];
      return {...prev, equippedWeapon: id, loadout: nextLoadout};
    });
  };

  const buyOrEquipSkin = (weaponId: WeaponId, skinId: WeaponSkinId, cost: number) => {
    const owned = progress.ownedSkins[weaponId]?.includes(skinId);
    if (owned) {
      gameAudio.playCrispClick();
      setProgress((prev) => ({
        ...prev,
        equippedSkins: {...prev.equippedSkins, [weaponId]: skinId},
      }));
      return;
    }
    if (progress.credits < cost) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playConfirmSelect();
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits - cost,
      ownedSkins: {
        ...prev.ownedSkins,
        [weaponId]: [...(prev.ownedSkins[weaponId] ?? ['standard']), skinId],
      },
      equippedSkins: {...prev.equippedSkins, [weaponId]: skinId},
    }));
  };

  const upgradeWeapon = (weaponId: WeaponId) => {
    const lvl = progress.weaponLevels[weaponId] ?? 1;
    const cost = getWeaponUpgradeCost(lvl);
    if (lvl >= 3 || progress.credits < cost) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playPowerupChime();
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits - cost,
      weaponLevels: {...prev.weaponLevels, [weaponId]: lvl + 1},
    }));
  };

  const buyOrEquipBundle = (bundleId: BundleId, cost: number) => {
    const owned = progress.ownedBundles.includes(bundleId);
    if (owned) {
      gameAudio.playCrispClick();
      setProgress((prev) => ({...prev, selectedBundle: bundleId}));
      return;
    }
    if (progress.credits < cost) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playLevelUpStinger();
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits - cost,
      ownedBundles: [...prev.ownedBundles, bundleId],
      selectedBundle: bundleId,
    }));
  };

  const claimDaily = () => {
    if (progress.dailyClaimed) return;
    gameAudio.playLevelUpStinger();
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits + 300,
      xp: prev.xp + 120,
      dailyClaimed: true,
    }));
  };

  const openSupplyCrate = () => {
    const cost = 200;
    if (progress.credits < cost) {
      gameAudio.playErrorBuzz();
      setCrateResult('Need 200 Credits');
      return;
    }
    // Free-to-play earned Field Credits crate rewarding cosmetics or bonus credits
    const lockedBundles = BUNDLE_LIST.filter((b) => !progress.ownedBundles.includes(b.id));
    if (lockedBundles.length > 0 && Math.random() < 0.4) {
      const prize = lockedBundles[Math.floor(Math.random() * lockedBundles.length)];
      gameAudio.playLevelUpStinger();
      setProgress((prev) => ({
        ...prev,
        credits: prev.credits - cost,
        ownedBundles: [...prev.ownedBundles, prize.id],
        selectedBundle: prize.id,
      }));
      setCrateResult(`Unlocked Outfit: ${prize.name}!`);
      return;
    }
    const lockedSkinWeapon = WEAPON_LIST.find((w) =>
      WEAPON_SKIN_LIST.some((s) => !progress.ownedSkins[w.id]?.includes(s.id)),
    );
    if (lockedSkinWeapon && Math.random() < 0.55) {
      const skin = WEAPON_SKIN_LIST.find(
        (s) => !progress.ownedSkins[lockedSkinWeapon.id]?.includes(s.id),
      )!;
      gameAudio.playConfirmSelect();
      setProgress((prev) => ({
        ...prev,
        credits: prev.credits - cost,
        ownedSkins: {
          ...prev.ownedSkins,
          [lockedSkinWeapon.id]: [...(prev.ownedSkins[lockedSkinWeapon.id] ?? ['standard']), skin.id],
        },
        equippedSkins: {...prev.equippedSkins, [lockedSkinWeapon.id]: skin.id},
      }));
      setCrateResult(`Unlocked ${lockedSkinWeapon.name} · ${skin.name}!`);
      return;
    }
    const bonus = 140 + Math.floor(Math.random() * 140);
    gameAudio.playCoinPickup();
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits - cost + bonus,
    }));
    setCrateResult(`Bonus +${bonus} Field Credits`);
  };

  return (
    <div
      data-overlay-container=""
      data-playground-modal="true"
      className="absolute inset-0 z-30 pointer-events-none flex flex-col justify-between">
      {/* Top Bar */}
      <div className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gradient-to-b from-slate-950/85 via-slate-950/50 to-transparent pointer-events-auto">
        <div className="flex items-center gap-2 min-w-0">
          <div className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-teal-400/50 shadow flex items-center gap-2">
            <span className="text-sm sm:text-base font-black tracking-wider text-teal-300 whitespace-nowrap">
              HORIZON DROP
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-900/80 border border-slate-700 text-[11px] font-bold text-slate-200">
            <Award size={12} className="text-amber-400" />
            <span>LV {rank}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div className="px-2.5 py-1 rounded-md bg-slate-900/90 border border-amber-400/60 flex items-center gap-1.5 text-xs font-bold text-amber-300 whitespace-nowrap">
            <Zap size={13} />
            <span>{progress.credits} CR</span>
          </div>
          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="min-h-[34px] px-2.5 py-1 rounded-md bg-slate-900/85 hover:bg-slate-800 border border-slate-600 text-[11px] font-bold text-slate-200 transition-colors">
            GUIDE
          </button>
        </div>
      </div>

      {/* Main Content — Side-docked panel keeping 3D fighter unobstructed! */}
      <div className="flex-1 min-h-0 flex items-end md:items-center justify-end px-2.5 sm:px-4 py-1 pointer-events-none">
        {activeTab === 'play' ? (
          <div className="w-full max-w-xs [@media(max-height:450px)]:max-w-[290px] max-h-[calc(100dvh-120px)] overflow-y-auto pointer-events-auto rounded-xl bg-slate-950/88 border border-slate-700/80 backdrop-blur-md p-3 [@media(max-height:450px)]:p-2 flex flex-col gap-2 shadow-2xl">
            <div className="flex items-center justify-between [@media(max-height:450px)]:hidden">
              <span className="text-[11px] font-bold tracking-widest text-teal-300">
                SELECT MODE
              </span>
              <span className="text-[10px] text-slate-400">Drag 3D hero to spin</span>
            </div>

            {/* Primary CTA always ABOVE fold */}
            <button
              type="button"
              data-testid="start-button"
              autoFocus
              onClick={onStartMatch}
              className="w-full min-h-[48px] [@media(max-height:450px)]:min-h-[44px] rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black tracking-wider text-base shadow-lg flex items-center justify-center gap-2 transition-transform active:scale-[0.98]">
              <Play size={18} fill="currentColor" />
              {progress.selectedMode === 'training' ? 'ENTER RANGE' : 'START MATCH'}
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              {GAME_MODES.map((m) => {
                const active = progress.selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => selectMode(m.id)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-teal-500/25 border-teal-300 text-teal-200'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}>
                    <div className="text-[11px] font-black tracking-wider">{m.shortLabel}</div>
                    <div className="text-[9px] text-slate-400 truncate [@media(max-height:450px)]:hidden">
                      {m.id === 'solo'
                        ? '1v11 AI'
                        : m.id === 'duo'
                          ? '2v10 AI'
                          : m.id === 'squad'
                            ? '4v12 AI'
                            : 'Range'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-300 px-1 [@media(max-height:450px)]:hidden">
              <span>WINS: <strong className="text-amber-300">{progress.wins}</strong></span>
              <span>KILLS: <strong className="text-teal-300">{progress.kills}</strong></span>
              <span>HS: <strong className="text-rose-300">{progress.headshots}</strong></span>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-sm [@media(max-height:450px)]:max-w-md max-h-[calc(100dvh-132px)] overflow-y-auto pointer-events-auto rounded-xl bg-slate-950/92 border border-slate-700/80 backdrop-blur-md p-3 flex flex-col gap-2.5 shadow-2xl">
            {activeTab === 'guns' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black tracking-widest text-teal-300">GUN COLLECTION</h2>
                  <span className="text-[10px] font-bold text-amber-300">LV {weaponLevel}/3</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WEAPON_LIST.map((w) => {
                    const active = w.id === selectedWeapon.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => equipWeapon(w.id)}
                        className={`min-h-[42px] px-1.5 py-1 rounded-lg border text-center transition-colors ${
                          active
                            ? 'bg-teal-500/25 border-teal-300 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}>
                        <div className="text-[10px] font-black leading-tight truncate">{w.name}</div>
                        <div className="text-[9px] text-slate-400">{w.categoryLabel}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{selectedWeapon.name}</span>
                    <button
                      type="button"
                      disabled={weaponLevel >= 3}
                      onClick={() => upgradeWeapon(selectedWeapon.id)}
                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        weaponLevel >= 3
                          ? 'bg-slate-700 text-slate-400'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}>
                      {weaponLevel >= 3 ? 'MAXED' : `UPGRADE ${upgradeCost} CR`}
                    </button>
                  </div>
                  <StatBar label="DMG" value={Math.round(selectedWeapon.damage * (weaponLevel === 3 ? 1.24 : weaponLevel === 2 ? 1.12 : 1))} max={110} color="bg-rose-400" />
                  <StatBar label="RATE" value={Math.round(selectedWeapon.fireRate * 8)} max={100} color="bg-amber-400" />
                  <StatBar label="RANGE" value={Math.min(100, Math.round((selectedWeapon.range / 135) * 100))} max={100} color="bg-teal-400" />
                </div>
                <div className="text-[10px] font-bold text-slate-400 tracking-wider">SKINS</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {WEAPON_SKIN_LIST.map((skin) => {
                    const owned = progress.ownedSkins[selectedWeapon.id]?.includes(skin.id);
                    const equipped = progress.equippedSkins[selectedWeapon.id] === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => buyOrEquipSkin(selectedWeapon.id, skin.id, skin.cost)}
                        className={`min-h-[40px] px-2 py-1 rounded-lg border flex items-center justify-between text-[10px] font-bold ${
                          equipped
                            ? 'bg-teal-600/30 border-teal-300 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}>
                        <span className="flex items-center gap-1.5 truncate">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                            style={{background: skin.accent}}
                          />
                          <span className="truncate">{skin.name}</span>
                        </span>
                        {equipped ? (
                          <Check size={12} className="text-teal-300 shrink-0" />
                        ) : owned ? (
                          <span className="text-[9px] text-teal-300">USE</span>
                        ) : (
                          <span className="text-[9px] text-amber-300">{skin.cost}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'bundles' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black tracking-widest text-teal-300">BUNDLE COLLECTION</h2>
                  <span className="text-[10px] text-slate-400">
                    {progress.ownedBundles.length}/{BUNDLE_LIST.length} Owned
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BUNDLE_LIST.map((b) => {
                    const owned = progress.ownedBundles.includes(b.id);
                    const equipped = progress.selectedBundle === b.id;
                    const rar = RARITY_COLORS[b.rarity] ?? RARITY_COLORS.rare;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => buyOrEquipBundle(b.id, b.cost)}
                        className={`min-h-[56px] p-2 rounded-lg border text-left flex flex-col justify-between transition-all ${
                          equipped
                            ? `${rar.bg} border-white shadow`
                            : `bg-slate-900/90 ${rar.border} hover:bg-slate-800`
                        }`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[8px] font-black tracking-wider ${rar.text}`}>
                            {rar.label}
                          </span>
                          <span
                            className="w-3 h-3 rounded-sm border border-white/40"
                            style={{background: b.jacketColor}}
                          />
                        </div>
                        <div className="text-[11px] font-bold text-white leading-tight truncate">{b.name}</div>
                        <div className="text-[9px] font-black flex items-center gap-1">
                          {equipped ? (
                            <span className="text-teal-300 flex items-center gap-0.5"><Check size={10} /> EQUIPPED</span>
                          ) : owned ? (
                            <span className="text-slate-300">EQUIP</span>
                          ) : (
                            <span className="text-amber-300 flex items-center gap-0.5"><Lock size={9} /> {b.cost} CR</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'store' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black tracking-widest text-amber-300">ARMORY EXCHANGE</h2>
                  <span className="text-[10px] text-slate-400">Earned Credits Only</span>
                </div>
                <div className="p-2.5 rounded-lg bg-gradient-to-br from-amber-950/70 to-slate-900 border border-amber-400/60 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles size={18} className="text-amber-300 shrink-0" />
                    <div>
                      <div className="text-xs font-black text-white">Tactical Supply Crate</div>
                      <div className="text-[10px] text-amber-100/80">
                        Unlock random Outfits, Weapon Skins, or Bonus Credits.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openSupplyCrate}
                    className="w-full min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs tracking-wider">
                    OPEN CRATE · 200 CR
                  </button>
                  {crateResult && (
                    <div className="text-[11px] font-bold text-center text-teal-300">{crateResult}</div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BUNDLE_LIST.filter((b) => !progress.ownedBundles.includes(b.id))
                    .slice(0, 2)
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => buyOrEquipBundle(b.id, b.cost)}
                        className="min-h-[54px] p-2 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400 text-left">
                        <div className="text-[10px] font-black text-white truncate">{b.name}</div>
                        <div className="text-[10px] font-bold text-amber-300 mt-1">{b.cost} CR</div>
                      </button>
                    ))}
                </div>
              </>
            )}

            {activeTab === 'profile' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black tracking-widest text-teal-300">OPERATOR PROFILE</h2>
                  <span className="text-[11px] font-black text-amber-300">RANK {rank}</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-slate-300">
                    <span>XP Progress</span>
                    <span>{progress.xp % 400} / 400</span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-400" style={{width: `${rankPct}%`}} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-[9px] text-slate-400">MATCHES</div>
                    <div className="font-black text-white">{progress.matches}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-[9px] text-slate-400">VICTORIES</div>
                    <div className="font-black text-amber-300">{progress.wins}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-[9px] text-slate-400">ELIMINATIONS</div>
                    <div className="font-black text-teal-300">{progress.kills}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-[9px] text-slate-400">HEADSHOTS</div>
                    <div className="font-black text-rose-300">{progress.headshots}</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={progress.dailyClaimed}
                  onClick={claimDaily}
                  className={`w-full min-h-[44px] rounded-lg font-black text-xs flex items-center justify-center gap-2 ${
                    progress.dailyClaimed
                      ? 'bg-slate-800 text-slate-500 border border-slate-700'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}>
                  <Gift size={15} />
                  {progress.dailyClaimed ? 'DAILY REWARD CLAIMED' : 'CLAIM DAILY +300 CR'}
                </button>
              </>
            )}

            {activeTab === 'settings' && (
              <>
                <h2 className="text-xs font-black tracking-widest text-teal-300">SETTINGS</h2>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col gap-1.5">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-slate-300">Look Sensitivity</span>
                    <span className="text-teal-300">{progress.sensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={progress.sensitivity}
                    onChange={(e) =>
                      setProgress((prev) => ({
                        ...prev,
                        sensitivity: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-teal-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleSfx}
                    className="min-h-[44px] px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200">
                    {sfxMuted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} className="text-teal-300" />}
                    SFX: {sfxMuted ? 'Off' : 'On'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMusic}
                    className="min-h-[44px] px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200">
                    {musicMuted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} className="text-teal-300" />}
                    Music: {musicMuted ? 'Off' : 'On'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      const next: GraphicsQuality = progress.graphics === 'high' ? 'balanced' : 'high';
                      setProgress((prev) => ({...prev, graphics: next}));
                    }}
                    className="min-h-[44px] px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200">
                    <Activity size={14} className="text-amber-300" />
                    GFX: {progress.graphics === 'high' ? 'High' : 'Fast'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleAssist}
                    className="min-h-[44px] px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200">
                    Assist: {assistOn ? 'On' : 'Off'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Tab Navigation Bar */}
      <div className="w-full max-w-full overflow-x-auto px-2 pb-2 pt-1 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent pointer-events-auto">
        <div className="flex items-center justify-center gap-1 min-w-0 max-w-xl mx-auto">
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setActiveTab(tab.id);
                }}
                className={`flex-1 min-w-[52px] min-h-[44px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-[9px] sm:text-[10px] font-black tracking-wider transition-colors ${
                  active
                    ? 'bg-teal-500/30 border-teal-300 text-teal-200 shadow'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-400 hover:text-white'
                }`}>
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
