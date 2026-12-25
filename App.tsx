// tslint:disable
/* eslint-disable */
import {
  Crosshair,
  Heart,
  Menu,
  Play,
  RotateCw,
  Shield,
  Trophy,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {LobbyUI} from './components/LobbyUI';
import {
  createInitialProgress,
  getConfig,
  WEAPONS,
} from './constants';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  AimLookSurface,
  createTouchState,
  FloatingStick,
  HoldButton,
  TapButton,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  HudSnapshot,
  LobbyTab,
  MatchSummary,
  PlayerProgress,
  WeaponId,
} from './types';
import {formatTime} from './utils';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  gameAudio,
  type GameState,
  MenuOverlay,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

const createEmptyHud = (): HudSnapshot => ({
  hp: 100,
  maxHp: 100,
  armor: 50,
  maxArmor: 100,
  aliveCount: 12,
  totalCount: 12,
  alliesAlive: 0,
  kills: 0,
  headshots: 0,
  damageDealt: 0,
  weaponId: 'vx7',
  ammo: 30,
  magSize: 30,
  reloading: false,
  reloadProgress: 0,
  crouching: false,
  sprinting: false,
  ads: false,
  ringPhase: 1,
  ringTimer: 28,
  ringRadius: 68,
  ringCenterX: 0,
  ringCenterZ: 0,
  inZone: true,
  playerX: 0,
  playerZ: 14,
  playerYaw: 0,
  hitMarker: 'none',
  hitFlash: 0,
  damageDirAngle: 0,
  damageFlash: 0,
  nearLootLabel: '',
  medkits: 2,
  radarDots: [],
  killFeed: [],
  trainingHits: 0,
  trainingHeadshots: 0,
});

/** Compact top-left tactical minimap radar (drawn via 2D Canvas API at ~12 Hz). */
function TacticalRadar({
  hudRef,
  tick,
  isTraining,
}: {
  hudRef: React.MutableRefObject<HudSnapshot>;
  tick: number;
  isTraining: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 96;
    const half = size / 2;
    const scale = isTraining ? 1.15 : 0.72;
    const h = hudRef.current;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(0, 0, size, size);

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, Math.max(0, half - 4), 0, Math.PI * 2);
    ctx.stroke();

    // Pulse Ring boundary
    if (!isTraining) {
      const rx = half + (h.ringCenterX - h.playerX) * scale;
      const rz = half + (h.ringCenterZ - h.playerZ) * scale;
      ctx.strokeStyle = '#14B8A6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, rz, Math.max(0, h.ringRadius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Entities relative to player
    for (let i = 0; i < h.radarDots.length; i++) {
      const d = h.radarDots[i];
      const dx = half + (d.x - h.playerX) * scale;
      const dz = half + (d.z - h.playerZ) * scale;
      if (dx < 2 || dx > size - 2 || dz < 2 || dz > size - 2) continue;
      ctx.fillStyle =
        d.kind === 'ally'
          ? '#22D3EE'
          : d.kind === 'loot'
            ? '#FACC15'
            : d.kind === 'target'
              ? '#F97316'
              : '#EF4444';
      ctx.beginPath();
      ctx.arc(dx, dz, d.kind === 'loot' ? 2.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron oriented to yaw
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-h.playerYaw);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hudRef, tick, isTraining]);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg border border-teal-400/50 shadow-lg pointer-events-none"
    />
  );
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = initialLevel;
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);

  // Lobby & Progression State
  const [progress, setProgress] = useState<PlayerProgress>(createInitialProgress);
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('play');
  const [lastSummary, setLastSummary] = useState<MatchSummary | null>(null);

  // Fast HUD ref synced at ~12Hz via hudTick
  const hudRef = useRef<HudSnapshot>(createEmptyHud());
  const [hudTick, setHudTick] = useState(0);
  const activeWeaponRef = useRef<WeaponId>(progress.equippedWeapon);
  const countdownRef = useRef(0);
  const actionSignalRef = useRef<{
    switchWeapon?: WeaponId;
    reload?: number;
    useMedkit?: number;
    toggleAds?: number;
    toggleCrouch?: number;
  }>({});

  // Reset touch state safely on state/menu transitions
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  // Load distinct Google Font for tactical shooter UI
  useEffect(() => {
    const id = 'horizon-drop-font';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;700&display=swap';
    document.head.appendChild(link);
  }, []);

  // Apply configured audio volume
  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
  }, []);

  // Win/Loss stingers
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') gameAudio.playDefeatMotif();
    if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  // Escape key toggles Pause Game Menu cleanly (keeping primary gameState === 'PLAYING')
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (isHowToPlayOpen) {
        setIsHowToPlayOpen(false);
        return;
      }
      if (gameStateRef.current.status === 'PLAYING') {
        setIsGameMenuOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowToPlayOpen]);

  // Android TV / Back-key handshake
  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as unknown as Record<string, unknown>).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY', value: canHandleBackKey},
        '*',
      );
    }
  }, [gameState.status]);

  // --- Game Init / Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setLastSummary(null);
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      hudRef.current = createEmptyHud();
      setHudTick((t) => t + 1);
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level,
        score,
      }));
      setGameKey((prev) => prev + 1);
      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  const returnToLobby = useCallback(() => {
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  const handleMatchEnd = useCallback((summary: MatchSummary) => {
    setLastSummary(summary);
    setProgress((prev) => ({
      ...prev,
      credits: prev.credits + summary.creditsEarned,
      xp: prev.xp + summary.xpEarned,
      matches: prev.matches + (summary.mode === 'training' ? 0 : 1),
      wins: prev.wins + (summary.won && summary.mode !== 'training' ? 1 : 0),
      kills: prev.kills + summary.kills,
      headshots: prev.headshots + summary.headshots,
      bestScore: Math.max(prev.bestScore, gameStateRef.current.score),
    }));
  }, []);

  const onHudUpdate = useCallback(() => {
    setHudTick((t) => (t + 1) % 100000);
  }, []);

  const toggleSfx = useCallback(() => {
    const muted = gameAudio.toggleMute();
    setSfxMuted(muted);
  }, []);

  const toggleMusic = useCallback(() => {
    setMusicMuted((m) => !m);
  }, []);

  const toggleAssist = useCallback(() => {
    setAssistOn((a) => !a);
  }, []);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const hud = hudRef.current;
  const isPlaying = gameState.status === 'PLAYING';
  const isTraining = progress.selectedMode === 'training';
  const isMusicPlaying = isPlaying || gameState.status === 'START';
  const curWeapon = WEAPONS[hud.weaponId] ?? WEAPONS.vx7;
  const showCountdown = isPlaying && !isGameMenuOpen && countdownRef.current > 0;
  const lowHp = isPlaying && hud.hp < 35;

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-slate-950 text-white select-none"
      style={{fontFamily: getConfig('fontFamily')}}>
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* Compact Gameplay Header (Single row landscape, max 2 rows portrait, top-right ONLY Menu) */}
      {isPlaying && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-950/85 border-b border-slate-800/80 z-20 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {isTraining ? (
              <div className="px-1.5 py-0.5 rounded bg-amber-900/60 border border-amber-400/50 text-[10px] sm:text-xs font-bold text-amber-300 whitespace-nowrap">
                HITS {hud.trainingHits} · HS {hud.trainingHeadshots}
              </div>
            ) : (
              <>
                <div className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] sm:text-xs font-bold text-white whitespace-nowrap">
                  ALIVE {hud.aliveCount}
                </div>
                <div className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/50 text-[10px] sm:text-xs font-bold text-rose-200 whitespace-nowrap">
                  KILLS {hud.kills}
                </div>
                <div
                  className={`px-1.5 py-0.5 rounded border text-[10px] sm:text-xs font-bold whitespace-nowrap ${
                    hud.inZone
                      ? 'bg-teal-950/70 border-teal-400/50 text-teal-200'
                      : 'bg-rose-900/85 border-rose-300 text-white animate-pulse'
                  }`}>
                  RING {hud.ringTimer}s
                </div>
              </>
            )}
            <div className="px-1.5 py-0.5 rounded bg-slate-900 border border-emerald-500/40 text-[10px] sm:text-xs font-bold text-emerald-300 whitespace-nowrap flex items-center gap-1">
              <Heart size={10} /> {hud.hp}
              <span className="max-[400px]:hidden text-sky-300 ml-1 inline-flex items-center gap-0.5">
                <Shield size={10} /> {hud.armor}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label="Game Menu"
            data-testid="menu-button"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsGameMenuOpen((o) => !o);
            }}
            className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-black text-white flex items-center gap-1">
            <Menu size={14} />
            <span className="max-[400px]:hidden">Menu</span>
          </button>
        </header>
      )}

      {/* Main 3D Viewport Area */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          progress={progress}
          isPaused={isGameMenuOpen || isHowToPlayOpen}
          assistOn={assistOn}
          activeWeaponRef={activeWeaponRef}
          hudRef={hudRef}
          onHudUpdate={onHudUpdate}
          onMatchEnd={handleMatchEnd}
          actionSignalRef={actionSignalRef}
          countdownRef={countdownRef}
        />

        {/* In-Match Overlays (Crosshair, Damage Vignette, Minimap, Kill Feed, Loadout) */}
        {isPlaying && !isGameMenuOpen && !isHowToPlayOpen && (
          <div className="absolute inset-0 pointer-events-none z-10">
            {/* Low HP & Damage Vignette */}
            {(lowHp || hud.damageFlash > 0.05) && (
              <div
                className="absolute inset-0 transition-opacity duration-75"
                style={{
                  boxShadow: `inset 0 0 85px rgba(239, 68, 68, ${
                    Math.max(lowHp ? 0.42 : 0, hud.damageFlash * 0.65)
                  })`,
                }}
              />
            )}

            {/* Center Tactical Crosshair + Hit Marker */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
              <div className="relative w-7 h-7 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_4px_#000]" />
                <div className="absolute w-4 h-[1.5px] -left-1 bg-white/80" />
                <div className="absolute w-4 h-[1.5px] -right-1 bg-white/80" />
                <div className="absolute h-4 w-[1.5px] -top-1 bg-white/80" />
                <div className="absolute h-4 w-[1.5px] -bottom-1 bg-white/80" />
                {hud.hitFlash > 0.08 && (
                  <div
                    className={`absolute inset-0 flex items-center justify-center font-black text-base ${
                      hud.hitMarker === 'kill'
                        ? 'text-red-500 scale-125'
                        : hud.hitMarker === 'headshot'
                          ? 'text-yellow-300 scale-115'
                          : 'text-white'
                    }`}
                    style={{opacity: hud.hitFlash}}>
                    ✕
                  </div>
                )}
              </div>
              {hud.hitFlash > 0.15 && hud.hitMarker === 'headshot' && (
                <div className="absolute top-6 text-[10px] font-black tracking-widest text-yellow-300 drop-shadow">
                  HEADSHOT
                </div>
              )}
              {hud.hitFlash > 0.15 && hud.hitMarker === 'kill' && (
                <div className="absolute top-6 text-[10px] font-black tracking-widest text-rose-400 drop-shadow">
                  ELIMINATED
                </div>
              )}
            </div>

            {/* Top-left Radar & Quick Weapon Strip (strictly clear of bottom touch corners!) */}
            <div className="absolute top-2 left-2 flex items-start gap-2">
              <TacticalRadar hudRef={hudRef} tick={hudTick} isTraining={isTraining} />
              <div className="flex flex-col gap-1">
                {/* Quick Weapon Switcher */}
                <div className="flex flex-wrap gap-1 pointer-events-auto">
                  {progress.loadout.map((wid, idx) => {
                    const active = hud.weaponId === wid;
                    return (
                      <button
                        key={wid}
                        type="button"
                        onClick={() => {
                          actionSignalRef.current.switchWeapon = wid;
                        }}
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${
                          active
                            ? 'bg-teal-500/80 border-teal-200 text-slate-950'
                            : 'bg-slate-950/75 border-slate-600 text-slate-300'
                        }`}>
                        {!showTouchControls && <span className="mr-0.5 text-slate-400">{idx + 1}</span>}
                        {WEAPONS[wid].categoryLabel.slice(0, 3).toUpperCase()}
                      </button>
                    );
                  })}
                </div>
                {/* Ammo / Reload Chip */}
                <div className="flex items-center gap-1 pointer-events-auto">
                  <div className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-[10px] font-black text-amber-300">
                    {hud.reloading
                      ? 'RELOADING...'
                      : curWeapon.isMelee
                        ? 'BLADE'
                        : `${hud.ammo}/${hud.magSize}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      actionSignalRef.current.reload = (actionSignalRef.current.reload ?? 0) + 1;
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-600 text-[9px] font-bold text-white">
                    RLD
                  </button>
                  {hud.medkits > 0 && !isTraining && (
                    <button
                      type="button"
                      onClick={() => {
                        actionSignalRef.current.useMedkit = (actionSignalRef.current.useMedkit ?? 0) + 1;
                      }}
                      className="px-1.5 py-0.5 rounded bg-emerald-700/85 border border-emerald-400/70 text-[9px] font-bold text-white">
                      MED {hud.medkits}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Kill Feed Notifications (Top Right below Header) */}
            {hud.killFeed.length > 0 && (
              <div className="absolute top-2 right-2 flex flex-col items-end gap-1 max-w-[200px]">
                {hud.killFeed.map((entry) => (
                  <div
                    key={entry.id}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border shadow whitespace-nowrap ${
                      entry.isPlayer
                        ? 'bg-amber-950/90 border-amber-400/70 text-amber-200'
                        : 'bg-slate-950/85 border-slate-700 text-slate-300'
                    }`}>
                    {entry.killer} {entry.headshot ? '◎' : '▸'} {entry.victim}
                  </div>
                ))}
              </div>
            )}

            {/* Launch Countdown Badge (3-2-1-DROP) */}
            {showCountdown && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                <div className="px-6 py-2 rounded-xl bg-slate-950/75 border-2 border-teal-400 text-teal-300 text-3xl sm:text-4xl font-black tracking-widest shadow-2xl">
                  {countdownRef.current > 1.2
                    ? '3'
                    : countdownRef.current > 0.6
                      ? '2'
                      : countdownRef.current > 0.1
                        ? '1'
                        : 'DROP!'}
                </div>
              </div>
            )}

            {/* Desktop subtle control hint (hidden when touch controls active) */}
            {!showTouchControls && !isMobile && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-950/60 border border-slate-700/60 text-[10px] font-semibold text-slate-300 whitespace-nowrap">
                WASD Move · Shift Sprint · C Crouch · Space Jump · Click Fire · R Reload · 1-4 Swap
              </div>
            )}
          </div>
        )}

        {/* Two-Thumb Mobile Touch Controls (sibling overlay outside <Game />) */}
        {showTouchControls && isPlaying && !isGameMenuOpen && !isHowToPlayOpen && (
          <div className="absolute inset-0 z-30 pointer-events-none">
            <AimLookSurface touch={touchRef} />
            <FloatingStick
              touch={touchRef}
              radius={getConfig('stickRadiusPx')}
              axis="xy"
              className="left-8 w-[calc(50%-40px)] max-w-[200px] h-[45%] max-h-[200px] min-h-[120px]"
              style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}
            />
            <div
              className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
              style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
              <TapButton
                touch={touchRef}
                name="crouch"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-sky-200 bg-sky-700/75 text-white text-[10px] font-black shrink-0 flex items-center justify-center">
                {hud.crouching ? 'STAND' : 'CROUCH'}
              </TapButton>
              <TapButton
                touch={touchRef}
                name="jump"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-teal-200 bg-teal-600/75 text-white text-[10px] font-black shrink-0 flex items-center justify-center">
                JUMP
              </TapButton>
              <HoldButton
                touch={touchRef}
                name="fire"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-amber-200 bg-orange-600/80 text-white text-xs font-black shrink-0 flex flex-col items-center justify-center shadow-lg">
                <Crosshair size={20} />
                <span className="text-[9px] leading-none mt-0.5">
                  {curWeapon.isMelee ? 'SLASH' : 'FIRE'}
                </span>
              </HoldButton>
            </div>
          </div>
        )}
      </div>

      {/* Live 3D Game Lobby Overlay (when status === 'START' && !autoStartPending) */}
      {gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen && (
        <LobbyUI
          progress={progress}
          setProgress={setProgress}
          activeTab={lobbyTab}
          setActiveTab={setLobbyTab}
          onStartMatch={initGame}
          sfxMuted={sfxMuted}
          onToggleSfx={toggleSfx}
          musicMuted={musicMuted}
          onToggleMusic={toggleMusic}
          assistOn={assistOn}
          onToggleAssist={toggleAssist}
          onOpenHowToPlay={() => {
            gameAudio.playCrispClick();
            setIsHowToPlayOpen(true);
          }}
        />
      )}

      {/* Pause / Game Menu Modal (Resume full-width above 2-col grid, <= 4 rows) */}
      {isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-teal-400/60 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black tracking-wider text-teal-300 leading-tight">
              PAUSED
            </h2>
            <button
              type="button"
              autoFocus
              onClick={() => setIsGameMenuOpen(false)}
              className="w-full min-h-[48px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center justify-center gap-2">
              <Play size={18} fill="currentColor" />
              Resume
            </button>
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsGameMenuOpen(false);
                  startRun(gameStateRef.current.level, levelStartScoreRef.current);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                Try Level Again
              </button>
              <button
                type="button"
                onClick={returnToLobby}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                Quit to Lobby
              </button>
              <button
                type="button"
                onClick={toggleSfx}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={toggleMusic}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                Music: {musicMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={toggleAssist}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                Assist: {assistOn ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => setIsHowToPlayOpen(true)}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-teal-300 font-bold text-xs sm:text-sm">
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* How to Play Guide Modal (zIndex > Game Menu, opaque solid card) */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50} backdropClassName="bg-black/90">
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col gap-3 bg-slate-900 border-2 border-teal-400/70 rounded-xl p-5 shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-black text-teal-300 text-center">
              HOW TO PLAY
            </h2>
            <div className="text-xs sm:text-sm text-slate-200 flex flex-col gap-1.5">
              <p><strong className="text-amber-300">Move:</strong> WASD / Arrow Keys or Left Virtual Stick (360°).</p>
              <p><strong className="text-amber-300">Aim &amp; Fire:</strong> Move/Drag mouse or right half to aim. Left Click / F / Fire button to shoot.</p>
              <p><strong className="text-amber-300">Tactics:</strong> Shift sprint · C crouch · Space jump · R reload · 1-4 swap weapon · Med button heals.</p>
              <p><strong className="text-teal-300">Pulse Ring:</strong> Stay inside the shrinking teal barrier. Eliminate rivals and aim for headshots for 2× damage!</p>
              <p><strong className="text-sky-300">Lobby Progression:</strong> Spend earned Field Credits in Guns, Outfits, and Store to customize your fighter.</p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => setIsHowToPlayOpen(false)}
              className="w-full min-h-[48px] rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-sm tracking-wider">
              CLOSE
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* Victory / Defeat Screen */}
      {(gameState.status === 'VICTORY' || gameState.status === 'GAME_OVER') && (
        <MenuOverlay
          tone={gameState.status === 'VICTORY' ? 'victory' : 'danger'}
          zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-amber-400/70 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex items-center gap-2">
              {gameState.status === 'VICTORY' && <Trophy size={26} className="text-amber-400" />}
              <h1
                className={`text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black leading-tight ${
                  gameState.status === 'VICTORY' ? 'text-amber-300' : 'text-rose-400'
                }`}>
                {gameState.status === 'VICTORY' ? 'VICTORY #1' : `ELIMINATED #${lastSummary?.placement ?? 2}`}
              </h1>
            </div>

            {lastSummary && (
              <div className="w-full grid grid-cols-3 gap-1.5 text-center [@media(max-height:450px)]:text-[10px]">
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700">
                  <div className="text-[9px] text-slate-400">KILLS</div>
                  <div className="font-black text-white">{lastSummary.kills}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700">
                  <div className="text-[9px] text-slate-400">HEADSHOTS</div>
                  <div className="font-black text-yellow-300">{lastSummary.headshots}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700">
                  <div className="text-[9px] text-slate-400">SURVIVED</div>
                  <div className="font-black text-teal-300">{formatTime(lastSummary.survivalTime)}</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 col-span-2 flex items-center justify-center gap-1 text-amber-300 font-black text-xs">
                  <Zap size={13} /> +{lastSummary.creditsEarned} CREDITS
                </div>
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-300 font-black text-xs">
                  +{lastSummary.xpEarned} XP
                </div>
              </div>
            )}

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={gameState.status === 'VICTORY' ? resetGame : initGame}
                className="w-full min-h-[48px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-2">
                <RotateCw size={18} />
                {gameState.status === 'VICTORY' ? 'PLAY AGAIN' : 'TRY AGAIN'}
              </button>
              <button
                type="button"
                onClick={returnToLobby}
                className="w-full min-h-[48px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-sm sm:text-base">
                RETURN TO LOBBY
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}
