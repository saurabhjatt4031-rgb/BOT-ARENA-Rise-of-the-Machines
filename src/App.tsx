import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Award, Bell, Check, ChevronDown, ChevronUp, Flame, Gift, Link2, Lock, Maximize2, Play, RotateCw, ShieldCheck, Sparkles, Trophy, UserCheck, Wrench, X } from 'lucide-react';
import { ArenaGameView } from './components/ArenaGameView';
import { ControlsEditorPanel } from './components/ControlsEditorPanel';
import { GaragePanel } from './components/GaragePanel';
import { MultiplayerPanel } from './components/MultiplayerPanel';
import { PendingCloudMerge, PlayerProfilePanel } from './components/PlayerProfilePanel';
import { PostMatchModal } from './components/PostMatchModal';
import { RankBadge } from './components/RankBadge';
import { RobotPreview3D } from './components/RobotPreview3D';
import { auth } from './firebase';
import {
  ARENA_MAP_LIST,
  ARENA_MAPS,
  GAME_MODE_LIST,
  GAME_MODES,
  getRankForMmr,
  RANK_THRESHOLDS,
  ROBOT_CLASS_LIST,
  ROBOT_CLASSES,
  SEASON_PASS_TIERS,
} from './game/constants';
import { multiplayerClient } from './game/multiplayerClient';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  fetchCloudProfile,
  removeFriendship,
  sendFriendRequestByGameId,
  signInWithGoogleProfile,
  signOutGoogleProfile,
  subscribeToFriendsAndRequests,
  syncProfileToCloud,
} from './game/profileSync';
import {
  applyMatchRewards,
  claimDailySupplyCrate,
  claimSeasonPassTier,
  getOnlineDisplayName,
  getTodayKey,
  loadProgression,
  lockPermanentPlayerName,
  mergeLocalAndCloudProgression,
  resetLocalProgression,
  sanitizeCallsign,
  saveProgression,
  xpForLevel,
} from './game/progression';
import { soundEngine } from './game/sound';
import { ArenaGameEngine, MatchLaunchConfig } from './game/three/ArenaGameEngine';
import {
  AIDifficulty,
  FriendPresenceInfo,
  FriendRequestRecord,
  FriendshipRecord,
  GameModeId,
  IncomingRoomInvite,
  LobbyChatMessage,
  MapId,
  MatchResult,
  MultiplayerRoomState,
  PlayerProgression,
  PublicLobbyListing,
} from './game/types';

type NavTab = 'play' | 'profile' | 'multiplayer' | 'garage' | 'arenas' | 'missions' | 'settings';

const STARTER_MODE_IDS: GameModeId[] = ['4v4', 'royale', '2v2', '1v1'];

export default function App() {
  const [prog, setProg] = useState<PlayerProgression>(() => loadProgression());
  const [activeTab, setActiveTab] = useState<NavTab>('play');

  // Match setup state
  const [selectedMode, setSelectedMode] = useState<GameModeId>('4v4');
  const [selectedMap, setSelectedMap] = useState<MapId>('cyber_lab');
  const [brCount, setBrCount] = useState<50 | 100>(100);
  const [difficulty, setDifficulty] = useState<AIDifficulty>('normal');
  const [arenaRegionFilter, setArenaRegionFilter] = useState<
    'All' | 'Battle Royale' | 'India' | 'Miniature' | 'Sci-Fi'
  >('All');
  const [showAllModes, setShowAllModes] = useState(false);
  const [showMatchOptions, setShowMatchOptions] = useState(false);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [confirmResetSave, setConfirmResetSave] = useState(false);

  // Active match & post-match state
  const [activeMatch, setActiveMatch] = useState<MatchLaunchConfig | null>(null);
  const [postResult, setPostResult] = useState<MatchResult | null>(null);
  const engineRef = useRef<ArenaGameEngine | null>(null);

  // Cloud profile & account linking state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingMerge, setPendingMerge] = useState<PendingCloudMerge | null>(null);
  const progRef = useRef(prog);
  progRef.current = prog;
  const syncTimerRef = useRef<number | null>(null);

  // Real WebSocket multiplayer state
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPing, setMpPing] = useState<number | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [publicLobbies, setPublicLobbies] = useState<PublicLobbyListing[]>([]);
  const [lobbyChat, setLobbyChat] = useState<LobbyChatMessage[]>([]);
  const prevRoomCodeRef = useRef<string | null>(null);

  // Friends & real-time invites state
  const [friends, setFriends] = useState<FriendshipRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [presenceMap, setPresenceMap] = useState<Record<string, FriendPresenceInfo>>({});
  const [pendingInvites, setPendingInvites] = useState<IncomingRoomInvite[]>([]);

  // Horizontal landscape detection from app launch for Android & Tablet
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  const touchActive =
    prog.controls.mode === 'touch' ||
    (prog.controls.mode === 'auto' && (prog.showTouchControls || detectedTouch));
  const portraitBlocked =
    touchActive && prog.controls.requireLandscapeOnMobile && isPortrait;

  useEffect(() => {
    soundEngine.setVolume(prog.soundVolume, prog.muted);
  }, [prog.soundVolume, prog.muted]);

  // Firebase Auth listener: connect & sync cloud profile on sign-in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setSyncError(null);
      if (!user) {
        setPendingMerge(null);
        return;
      }

      setSyncBusy(true);
      try {
        const localNow = progRef.current;
        const cloudProg = await fetchCloudProfile(user.uid, localNow);
        if (cloudProg) {
          const hadLocalGuestProgress =
            localNow.linkedAccountUid !== user.uid &&
            (localNow.totalMatches > 0 || localNow.nameCustomized);
          if (hadLocalGuestProgress) {
            setPendingMerge({
              uid: user.uid,
              email: user.email ?? null,
              cloudProg,
            });
          } else {
            const loaded: PlayerProgression = {
              ...cloudProg,
              controls: localNow.controls,
              showTouchControls: localNow.showTouchControls,
            };
            setProg(loaded);
            saveProgression(loaded);
          }
        } else {
          const synced = await syncProfileToCloud(user, localNow);
          setProg(synced);
          saveProgression(synced);
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to sync profile.');
      } finally {
        setSyncBusy(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const syncOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const onTouch = () => {
      setDetectedTouch(true);
      if (prog.controls.requireLandscapeOnMobile) {
        const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
        ori?.lock?.('landscape').catch(() => {});
      }
    };

    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    window.addEventListener('touchstart', onTouch, { passive: true });

    if (touchActive && prog.controls.requireLandscapeOnMobile) {
      const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      ori?.lock?.('landscape').catch(() => {});
    }

    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
      window.removeEventListener('touchstart', onTouch);
    };
  }, [touchActive, prog.controls.requireLandscapeOnMobile]);

  const enterHorizontalFullscreen = async () => {
    soundEngine.playUiClick();
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // ignore if fullscreen blocked
    }
    try {
      const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      await ori?.lock?.('landscape');
    } catch {
      // fallback: user turns phone horizontally
    }
    setIsPortrait(window.innerHeight > window.innerWidth);
  };

  // Real-time Firestore Friends & Friend Requests subscription
  useEffect(() => {
    if (!authUser) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setFriendsError(null);
      return;
    }
    return subscribeToFriendsAndRequests(authUser.uid, {
      onIncoming: setIncomingRequests,
      onOutgoing: setOutgoingRequests,
      onFriends: setFriends,
      onError: setFriendsError,
    });
  }, [authUser]);

  // Identify online presence on WebSocket when signed in or using Online/Profile
  useEffect(() => {
    if (!authUser && activeTab !== 'multiplayer' && activeTab !== 'profile') return;
    void multiplayerClient.identifyPresence({
      gameId: prog.gameId,
      playerName: getOnlineDisplayName(prog),
      mmr: prog.mmr,
      level: prog.level,
      region: prog.profileRegion,
    });
  }, [
    authUser,
    activeTab,
    prog.gameId,
    prog.playerName,
    prog.mmr,
    prog.level,
    prog.profileRegion,
    prog.privacy?.anonymousOnlineName,
  ]);

  // Refresh live friend online/in-lobby/in-match statuses
  useEffect(() => {
    if (friends.length === 0) {
      setPresenceMap({});
      return;
    }
    const ids = friends.map((f) => f.friend.gameId);
    void multiplayerClient.queryFriendsPresence(ids);
    const timer = window.setInterval(() => {
      void multiplayerClient.queryFriendsPresence(ids);
    }, 8000);
    return () => clearInterval(timer);
  }, [friends, mpConnected]);

  useEffect(() => {
    multiplayerClient.setHandlers({
      onConnectionChange: (c) => setMpConnected(c),
      onPing: (ms) => setMpPing(ms),
      onError: (msg) => setMpError(msg),
      onPublicLobbies: (rooms) => setPublicLobbies(rooms),
      onLobbyChat: (message) => setLobbyChat((prev) => [...prev.slice(-49), message]),
      onFriendPresence: (statuses) => {
        const next: Record<string, FriendPresenceInfo> = {};
        for (const s of statuses) {
          next[s.gameId] = s;
        }
        setPresenceMap(next);
      },
      onFriendInvite: (invite) => {
        soundEngine.playPickup();
        setPendingInvites((prev) =>
          [invite, ...prev.filter((item) => item.roomCode !== invite.roomCode)].slice(0, 3)
        );
      },
      onInviteAck: (_gid, delivered) => {
        showToast(
          delivered
            ? 'Room invite sent to your friend!'
            : 'Friend is not currently online in Bot Arena.'
        );
      },
      onKicked: (msg) => {
        setMpError(msg);
        showToast(msg);
      },
      onRoomUpdate: (room, pid) => {
        setMpError(null);
        const nextCode = room?.code ?? null;
        if (nextCode !== prevRoomCodeRef.current) {
          prevRoomCodeRef.current = nextCode;
          setLobbyChat([]);
        }
        setMpRoom(room);
        setMpPlayerId(pid);
      },
      onMatchStart: (room) => {
        const me = room.players.find((p) => p.id === mpPlayerId) || room.players[0];
        const blocked = new Set(prog.privacy?.blockedNames ?? []);
        const streamer = prog.privacy?.streamerMode ?? false;
        const safeRemotePlayers = room.players.map((p, idx) => {
          if (p.id === me?.id) return p;
          if (blocked.has(p.name)) return { ...p, name: '[Muted Pilot]' };
          if (streamer) return { ...p, name: `Pilot #${idx + 1}` };
          return p;
        });
        setActiveMatch({
          mode: room.mode,
          map: room.map,
          brCount: room.brCount ?? 100,
          playerClass: me ? me.robotClass : prog.selectedClass,
          playerName: getOnlineDisplayName(prog),
          customization: me?.customization || prog.customization[prog.selectedClass],
          difficulty: room.botDifficulty,
          destructibleParts: room.destructibleParts,
          quality: prog.graphicsQuality,
          controls: prog.controls,
          isMultiplayer: true,
          fillWithBots: room.fillWithBots,
          remotePlayers: safeRemotePlayers,
          localPlayerId: me?.id,
          localTeam: me?.team || 'blue',
        });
      },
      onRemoteState: (pid, state) => {
        engineRef.current?.applyRemotePlayerState(pid, state);
      },
      onRemoteFire: (pid, payload) => {
        engineRef.current?.applyRemoteFire(pid, payload);
      },
      onRemoteSkill: (pid, classId) => {
        engineRef.current?.applyRemoteSkill(pid, classId);
      },
    });
  }, [mpPlayerId, prog]);

  const showToast = (msg: string) => {
    setRewardToast(msg);
    setTimeout(() => setRewardToast(null), 3200);
  };

  const scheduleCloudSync = (candidate: PlayerProgression) => {
    if (!authUser || pendingMerge) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(async () => {
      syncTimerRef.current = null;
      try {
        const synced = await syncProfileToCloud(authUser, candidate);
        setProg(synced);
        saveProgression(synced);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Auto-sync failed.');
      }
    }, 1500);
  };

  const updateProgression = (next: PlayerProgression) => {
    setProg(next);
    saveProgression(next);
    scheduleCloudSync(next);
  };

  const handleLinkGoogle = async () => {
    soundEngine.playUiClick();
    setSyncError(null);
    setLinkingBusy(true);
    try {
      await signInWithGoogleProfile();
      showToast('Google account connected — syncing Player Profile...');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSignOutCloud = async () => {
    soundEngine.playUiClick();
    setSyncError(null);
    try {
      await signOutGoogleProfile();
      const unlinked: PlayerProgression = {
        ...prog,
        linkedAccountUid: null,
        linkedAccountEmail: null,
        linkedProviders: [],
      };
      setProg(unlinked);
      saveProgression(unlinked);
      showToast('Signed out of cloud account (local progress kept).');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const handleSyncNow = async () => {
    if (!authUser) return;
    soundEngine.playUiClick();
    setSyncError(null);
    setSyncBusy(true);
    try {
      const synced = await syncProfileToCloud(authUser, prog);
      setProg(synced);
      saveProgression(synced);
      showToast('Profile & progress synced to cloud.');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleResolveMerge = async (choice: 'cloud' | 'merge') => {
    if (!pendingMerge || !authUser) return;
    soundEngine.playUiClick();
    setSyncBusy(true);
    setSyncError(null);
    try {
      const target =
        choice === 'cloud'
          ? {
              ...pendingMerge.cloudProg,
              controls: prog.controls,
              showTouchControls: prog.showTouchControls,
            }
          : mergeLocalAndCloudProgression(prog, pendingMerge.cloudProg);
      const synced = await syncProfileToCloud(authUser, target);
      setProg(synced);
      saveProgression(synced);
      setPendingMerge(null);
      showToast(
        choice === 'cloud'
          ? `Loaded Cloud Profile (#${synced.gameId}).`
          : `Merged progress onto Cloud Profile (#${synced.gameId}).`
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not connect cloud progress.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleLockNameOnce = (desiredName: string): { ok: boolean; error?: string } => {
    const res = lockPermanentPlayerName(prog, desiredName);
    if (!res.lockedNow) {
      return { ok: false, error: res.error };
    }
    setProg(res.next);
    if (authUser && !pendingMerge) {
      void syncProfileToCloud(authUser, res.next)
        .then((synced) => {
          setProg(synced);
          saveProgression(synced);
        })
        .catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'Could not save locked name to cloud.');
        });
    }
    showToast(`Permanent callsign set to "${res.next.playerName}"`);
    return { ok: true };
  };

  const toggleBlockName = (rawName: string) => {
    const name = sanitizeCallsign(rawName);
    const list = prog.privacy?.blockedNames ?? [];
    const exists = list.includes(name);
    const nextList = exists ? list.filter((n) => n !== name) : [...list.slice(-49), name];
    updateProgression({
      ...prog,
      privacy: {
        ...prog.privacy,
        blockedNames: nextList,
      },
    });
    showToast(exists ? `Unmuted ${name}` : `Muted & masked ${name}`);
  };

  const handleSendFriendRequest = async (
    targetGameId: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser) {
      return { ok: false, message: 'Link your Google account first to add friends.' };
    }
    try {
      const card = await sendFriendRequestByGameId(authUser, prog, targetGameId);
      showToast(`Friend request sent to ${card.playerName}!`);
      return {
        ok: true,
        message: `Friend request sent to ${card.playerName} (#${card.gameId}).`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to send friend request.',
      };
    }
  };

  const handleAcceptFriendRequest = async (req: FriendRequestRecord) => {
    if (!authUser) return;
    await acceptFriendRequest(authUser, prog, req);
    showToast(`${req.fromName} added to your Friends List!`);
  };

  const handleDeclineFriendRequest = async (requestId: string) => {
    await declineFriendRequest(requestId);
    showToast('Friend request declined.');
  };

  const handleCancelFriendRequest = async (requestId: string) => {
    await cancelFriendRequest(requestId);
    showToast('Friend request cancelled.');
  };

  const handleRemoveFriend = async (pairId: string, name: string) => {
    await removeFriendship(pairId);
    showToast(`Removed ${name} from friends.`);
  };

  const handleInviteFriend = (gameId: string) => {
    void multiplayerClient.sendFriendInvite(gameId);
  };

  const handleJoinRoomByCode = (roomCode: string) => {
    setActiveTab('multiplayer');
    setPendingInvites((prev) => prev.filter((inv) => inv.roomCode !== roomCode));
    void multiplayerClient.joinRoom({
      code: roomCode,
      playerName: getOnlineDisplayName(prog),
      gameId: prog.gameId,
      mmr: prog.mmr,
      level: prog.level,
      robotClass: prog.selectedClass,
      customization: prog.customization[prog.selectedClass],
    });
  };

  const launchSoloMatch = (modeOverride?: GameModeId, mapOverride?: MapId) => {
    soundEngine.playUiClick();
    const mode = modeOverride || selectedMode;
    const map = mapOverride || selectedMap;
    setPostResult(null);
    setActiveMatch({
      mode,
      map,
      brCount,
      playerClass: prog.selectedClass,
      playerName: prog.playerName,
      customization: prog.customization[prog.selectedClass] ?? prog.customization.blaze,
      difficulty,
      destructibleParts: prog.destructiblePartsEnabled,
      quality: prog.graphicsQuality,
      controls: prog.controls,
      isMultiplayer: false,
    });
  };

  const handleMatchEnd = (result: MatchResult, abilitiesUsed: number) => {
    const updated = applyMatchRewards(prog, result, abilitiesUsed);
    setProg(updated);
    setPostResult(result);
    scheduleCloudSync(updated);
  };

  const handleClaimDailyCrate = () => {
    const res = claimDailySupplyCrate(prog);
    if (res.coinsAwarded <= 0) return;
    soundEngine.playPickup();
    setProg(res.next);
    scheduleCloudSync(res.next);
    showToast(`Daily Supply Crate opened: +${res.coinsAwarded} Coins, +${res.xpAwarded} XP`);
  };

  const handleClaimPassTier = (tierNum: number) => {
    soundEngine.playPickup();
    const next = claimSeasonPassTier(prog, tierNum);
    setProg(next);
    scheduleCloudSync(next);
    const tierDef = SEASON_PASS_TIERS.find((t) => t.tier === tierNum);
    if (tierDef) showToast(`Battle Pass Tier ${tierNum} claimed: ${tierDef.label}`);
  };

  const claimMission = (id: string) => {
    const m = prog.missions.find((item) => item.id === id);
    if (!m || m.claimed || m.progress < m.target) return;
    soundEngine.playPickup();
    let nextXp = prog.xp + m.rewardXp;
    let nextLevel = prog.level;
    let nextCoins = prog.coins + m.rewardCoins;
    while (nextXp >= xpForLevel(nextLevel)) {
      nextXp -= xpForLevel(nextLevel);
      nextLevel += 1;
      nextCoins += 120;
    }
    updateProgression({
      ...prog,
      xp: nextXp,
      level: nextLevel,
      coins: nextCoins,
      seasonXp: prog.seasonXp + m.rewardXp,
      missions: prog.missions.map((item) =>
        item.id === id ? { ...item, claimed: true } : item
      ),
    });
    showToast(`Mission reward claimed: +${m.rewardCoins} Coins, +${m.rewardXp} XP`);
  };

  const rank = getRankForMmr(prog.mmr);
  const currentClassCfg = ROBOT_CLASSES[prog.selectedClass] ?? ROBOT_CLASSES.blaze;
  const currentMapCfg = ARENA_MAPS[selectedMap];
  const dailyAvailable = prog.lastDailyClaimDate !== getTodayKey();
  const claimablePassCount = SEASON_PASS_TIERS.filter(
    (t) => prog.seasonXp >= t.xpRequired && !prog.claimedPassTiers.includes(t.tier)
  ).length;
  const claimableMissionsCount = prog.missions.filter(
    (m) => !m.claimed && m.progress >= m.target
  ).length;
  const totalRewardsReady =
    (dailyAvailable ? 1 : 0) + claimablePassCount + claimableMissionsCount;

  // Enforce Horizontal (Landscape) Mode from the very start on Android & Tablet
  if (portraitBlocked) {
    return (
      <div className="min-h-screen w-full bg-[#0B0E14] text-slate-100 flex items-center justify-center p-6 text-center">
        <div className="max-w-sm bg-[#131822] border border-amber-500/60 rounded-2xl p-6 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-400">
            <RotateCw className="w-8 h-8 animate-spin" style={{ animationDuration: '4s' }} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              Rotate Screen Horizontally
            </h1>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              BOT ARENA uses a horizontal (landscape) interface from start to finish on Android and Tablet. Turn your device sideways or tap below.
            </p>
          </div>
          <button
            type="button"
            onClick={enterHorizontalFullscreen}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 flex items-center justify-center gap-2"
          >
            <Maximize2 className="w-4 h-4" />
            Switch to Horizontal Fullscreen
          </button>
        </div>
      </div>
    );
  }

  // Fullscreen 3D Gameplay Mode
  if (activeMatch) {
    return (
      <>
        <ArenaGameView
          launchConfig={activeMatch}
          showTouchControls={prog.showTouchControls}
          controls={prog.controls}
          onUpdateControls={(nextControls) =>
            updateProgression({
              ...prog,
              controls: nextControls,
              showTouchControls:
                nextControls.mode === 'touch'
                  ? true
                  : nextControls.mode === 'desktop'
                  ? false
                  : prog.showTouchControls,
            })
          }
          muted={prog.muted}
          onToggleMute={() => updateProgression({ ...prog, muted: !prog.muted })}
          onMatchEnd={handleMatchEnd}
          onExitMatch={() => {
            setActiveMatch(null);
            setPostResult(null);
          }}
          engineRefOut={engineRef}
          onLocalStateSend={
            activeMatch.isMultiplayer ? (s) => multiplayerClient.sendMatchState(s) : undefined
          }
          onLocalFireSend={
            activeMatch.isMultiplayer ? (f) => multiplayerClient.sendMatchFire(f) : undefined
          }
          onLocalSkillSend={
            activeMatch.isMultiplayer ? (c) => multiplayerClient.sendMatchSkill(c) : undefined
          }
        />
        {postResult && (
          <PostMatchModal
            result={postResult}
            currentMmr={prog.mmr}
            onRematch={() => {
              const cfg = { ...activeMatch };
              setActiveMatch(null);
              setPostResult(null);
              setTimeout(() => setActiveMatch(cfg), 20);
            }}
            onReturnMenu={() => {
              setActiveMatch(null);
              setPostResult(null);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      {/* Top Bar Contract: Horizontal across all landscape screens */}
      <header className="border-b border-slate-800/80 bg-[#0B0E14]/95 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-8">
          <button
            onClick={() => setActiveTab('play')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            BOT ARENA
          </button>

          <nav className="hidden sm:flex items-center gap-3 md:gap-6 text-xs md:text-sm font-medium text-slate-400 overflow-x-auto">
            {(
              [
                ['play', 'Play'],
                ['profile', incomingRequests.length > 0 ? `Profile (${incomingRequests.length})` : 'Profile'],
                ['multiplayer', 'Online'],
                ['garage', 'Customize'],
                ['arenas', 'Arenas'],
                ['missions', totalRewardsReady > 0 ? `Rewards (${totalRewardsReady})` : 'Rewards'],
              ] as [NavTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab(id);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  activeTab === id
                    ? 'text-white border-b-2 border-amber-500'
                    : 'hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {touchActive && (
              <button
                onClick={enterHorizontalFullscreen}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 text-xs font-semibold hover:border-cyan-500/60"
                title="Lock Fullscreen Horizontal Mode"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Fullscreen</span>
              </button>
            )}
            <button
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('settings');
              }}
              className={`hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
              title="Controls, Audio & Privacy Settings"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Settings
            </button>
            <button
              onClick={() => launchSoloMatch()}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play Now
            </button>
          </div>
        </div>
      </header>

      {/* Ultra-Narrow Fallback Navigation Strip */}
      <div className="sm:hidden border-b border-slate-800 px-4 py-2 flex gap-2 overflow-x-auto">
        {(
          [
            ['play', 'Play'],
            ['profile', incomingRequests.length > 0 ? `Profile (${incomingRequests.length})` : 'Profile'],
            ['multiplayer', 'Online'],
            ['garage', 'Customize'],
            ['arenas', 'Arenas'],
            ['missions', totalRewardsReady > 0 ? `Rewards (${totalRewardsReady})` : 'Rewards'],
            ['settings', 'Settings'],
          ] as [NavTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
              activeTab === id ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-3 sm:py-5 space-y-4 sm:space-y-5">
        {/* Clean Player Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('profile');
              }}
              className="inline-flex items-center gap-1.5 text-slate-100 font-semibold hover:text-amber-400 transition-colors"
              title="Open Player Profile & Game IDs"
            >
              <span>{prog.playerName}</span>
              {prog.nameCustomized && <Lock className="w-3 h-3 text-amber-400" />}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('profile');
              }}
              className="font-mono-num text-cyan-300 hover:text-cyan-200 transition-colors"
              title="View Player ID & Specific Game IDs"
            >
              ID: {prog.gameId}
            </button>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">Level {prog.level}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: rank.color }}>
              <RankBadge rankNumber={rank.rankNumber} size="sm" />
              <span>
                #{rank.rankNumber} {rank.tier}
              </span>
              <span className="font-mono-num text-[11px] text-slate-400">
                ({prog.mmr} pts)
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-amber-400 font-semibold">{prog.coins} Coins</span>
          </div>
          <div className="flex items-center gap-3">
            <span>
              Selected Robot: <strong className="text-white">{currentClassCfg.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('profile');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                authUser
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-500/60'
              }`}
            >
              {authUser ? <UserCheck className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {authUser ? 'Account Linked' : 'Link Account'}
            </button>
          </div>
        </div>

        {rewardToast && (
          <div className="bg-emerald-500/15 border border-emerald-500/50 text-emerald-200 px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{rewardToast}</span>
          </div>
        )}

        {pendingInvites.length > 0 && (
          <div className="space-y-2">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="bg-[#131822] border border-cyan-500/60 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-white">
                  <Bell className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>
                    <strong className="text-cyan-300">{invite.fromName}</strong> invited you to{' '}
                    <strong>{GAME_MODES[invite.mode]?.name || invite.mode}</strong> on{' '}
                    <strong>{ARENA_MAPS[invite.map]?.name || invite.map}</strong>!
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      handleJoinRoomByCode(invite.roomCode);
                    }}
                    className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept & Join
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingInvites((prev) => prev.filter((item) => item.id !== invite.id))
                    }
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                    title="Dismiss invite"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* HOME / PLAY SCREEN — Horizontal Side-by-Side Layout */}
        {activeTab === 'play' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 lg:gap-8 items-stretch">
            {/* Step 1: Pick Your Robot */}
            <div className="sm:col-span-6 bg-[#131822] border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 sm:px-5 pt-3 pb-2.5 border-b border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-amber-400 font-semibold">
                    Step 1 · Your Robot
                  </div>
                  <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-bold text-white">
                    {currentClassCfg.name}{' '}
                    <span className="text-xs sm:text-sm font-normal text-slate-400">
                      — {currentClassCfg.role}
                    </span>
                  </h2>
                </div>
                <button
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveTab('garage');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-400 transition-colors shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Customize
                </button>
              </div>

              {/* 4 Playable Characters Selector Row */}
              <div className="px-3 sm:px-4 py-2 border-b border-slate-800 bg-[#0F141E] grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ROBOT_CLASS_LIST.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      soundEngine.playUiClick();
                      updateProgression({ ...prog, selectedClass: r.id });
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors ${
                      prog.selectedClass === r.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-[200px] sm:min-h-[235px] lg:min-h-[340px] bg-[#0B101B]">
                <RobotPreview3D
                  classId={prog.selectedClass}
                  customization={prog.customization[prog.selectedClass] ?? prog.customization.blaze}
                  expression="auto"
                />
              </div>

              {/* Simple Plain-English Character & Skill Summary */}
              <div className="px-5 py-4 border-t border-slate-800 bg-[#0F141E] space-y-2">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <div className="text-[11px] text-slate-400">Health</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400">
                      {currentClassCfg.maxHp + currentClassCfg.maxShield}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Speed</div>
                    <div className="text-sm font-bold text-cyan-400">
                      {currentClassCfg.moveSpeed >= 13
                        ? 'Fast'
                        : currentClassCfg.moveSpeed >= 11
                        ? 'Medium'
                        : 'Heavy'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Active Skill</div>
                    <div className="text-xs font-bold text-amber-400 truncate">
                      {currentClassCfg.abilityName} ({currentClassCfg.abilityDuration}s · {currentClassCfg.abilityCooldown}s CD)
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-400 text-center pt-1">
                  {currentClassCfg.description}
                </p>
              </div>
            </div>

            {/* Step 2: Pick Mode, Arena & Play */}
            <div className="sm:col-span-6 flex flex-col justify-between gap-4 lg:gap-6">
              <div className="space-y-5">
                <div>
                  <h1 className="font-display text-3xl font-bold text-white tracking-tight text-balance">
                    BOT ARENA
                  </h1>
                  <p className="text-sm text-slate-400 mt-1">
                    Pick a robot, choose a battle mode and arena, and jump right in.
                  </p>
                </div>

                {/* Single slim Daily Reward banner only when a crate or reward is ready */}
                {(dailyAvailable || totalRewardsReady > 0) && (
                  <div className="bg-[#131822] border border-amber-500/40 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {dailyAvailable ? 'Daily Free Crate Ready' : `${totalRewardsReady} Reward Ready to Claim`}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {dailyAvailable
                            ? `Claim bonus Coins (${prog.loginStreak} day streak)`
                            : 'Open Rewards to collect unlocked coins and items'}
                        </div>
                      </div>
                    </div>
                    {dailyAvailable ? (
                      <button
                        onClick={handleClaimDailyCrate}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-bold shrink-0"
                      >
                        Open Crate
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveTab('missions');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold shrink-0"
                      >
                        View Rewards
                      </button>
                    )}
                  </div>
                )}

                {/* Step 2: Mode Selector (4 popular modes first, expandable for all 9) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-white">
                      Step 2 · Choose Game Mode
                    </h2>
                    <button
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowAllModes((v) => !v);
                      }}
                      className="flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                    >
                      {showAllModes || !STARTER_MODE_IDS.includes(selectedMode)
                        ? 'Show Fewer Modes'
                        : 'See All Modes'}
                      {showAllModes || !STARTER_MODE_IDS.includes(selectedMode) ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {GAME_MODE_LIST.filter(
                      (m) =>
                        showAllModes ||
                        !STARTER_MODE_IDS.includes(selectedMode) ||
                        STARTER_MODE_IDS.includes(m.id)
                    ).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedMode(m.id);
                          if (m.id === 'royale') {
                            setSelectedMap('sky_island');
                          }
                        }}
                        className={`text-left p-3 rounded-xl border transition-colors ${
                          selectedMode === m.id
                            ? 'bg-amber-500/15 border-amber-500 text-white'
                            : 'bg-[#131822] border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="font-display font-bold text-sm truncate">{m.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                          {m.shortDesc}
                        </div>
                      </button>
                    ))}
                  </div>

                  {selectedMode === 'royale' && (
                    <div className="bg-[#131822] border border-cyan-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-cyan-300">Sky Drop Robot Count</div>
                        <div className="text-[11px] text-slate-400">
                          Choose 50 or 100 sky-dropping robots · Last standing wins
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {([50, 100] as const).map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setBrCount(count);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                              brCount === count
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {count} Robots
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 3: Choose Arena */}
                <div className="bg-[#131822] border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-white">Step 3 · Choose Arena</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {currentMapCfg.region} · {currentMapCfg.subtitle}
                      </div>
                    </div>
                    <span
                      className="text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800"
                      style={{ color: currentMapCfg.accentColor }}
                    >
                      {currentMapCfg.hazardLabel}
                    </span>
                  </div>

                  <select
                    value={selectedMap}
                    onChange={(e) => setSelectedMap(e.target.value as MapId)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white"
                  >
                    {ARENA_MAP_LIST.map((mp) => (
                      <option key={mp.id} value={mp.id}>
                        {mp.region}: {mp.name} — {mp.subtitle}
                      </option>
                    ))}
                  </select>

                  {/* Optional Beginner-Safe Collapsible Match Options */}
                  <div className="pt-1 border-t border-slate-800/80">
                    <button
                      onClick={() => setShowMatchOptions((v) => !v)}
                      className="flex items-center justify-between w-full text-xs text-slate-400 hover:text-slate-200 py-1"
                    >
                      <span>
                        Match Options (Bots: <strong className="text-slate-200 capitalize">{difficulty}</strong> · Breakable Parts:{' '}
                        <strong className="text-slate-200">
                          {prog.destructiblePartsEnabled ? 'On' : 'Off'}
                        </strong>
                        )
                      </span>
                      {showMatchOptions ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showMatchOptions && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Bot Difficulty
                          </label>
                          <select
                            value={difficulty}
                            onChange={(e) => setDifficulty(e.target.value as AIDifficulty)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                          >
                            <option value="easy">Easy (Beginner)</option>
                            <option value="normal">Normal (Balanced)</option>
                            <option value="hard">Hard</option>
                            <option value="expert">Expert</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Breakable Robot Parts
                          </label>
                          <button
                            onClick={() =>
                              updateProgression({
                                ...prog,
                                destructiblePartsEnabled: !prog.destructiblePartsEnabled,
                              })
                            }
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-left text-white hover:border-slate-500"
                          >
                            {prog.destructiblePartsEnabled ? 'On (Arms & Boosters can break)' : 'Off (Simple Mode)'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Clear Primary CTA + Simple Secondary Buttons */}
              <div className="space-y-2.5">
                <button
                  onClick={() => launchSoloMatch()}
                  className="w-full flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-base hover:bg-amber-400 transition-colors"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Start Match ({GAME_MODES[selectedMode].name})
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => launchSoloMatch('training')}
                    className="py-3 px-4 rounded-xl bg-[#131822] border border-slate-700 text-slate-200 font-semibold text-xs sm:text-sm hover:border-slate-500"
                  >
                    Practice Solo
                  </button>
                  <button
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActiveTab('multiplayer');
                    }}
                    className="py-3 px-4 rounded-xl bg-[#131822] border border-cyan-500/40 text-cyan-300 font-semibold text-xs sm:text-sm hover:border-cyan-400"
                  >
                    Play Online with Friends
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PLAYER PROFILE & ACCOUNT LINKING TAB */}
        {activeTab === 'profile' && (
          <PlayerProfilePanel
            progression={prog}
            authReady={authReady}
            isLinked={Boolean(authUser)}
            linkingBusy={linkingBusy}
            syncBusy={syncBusy}
            syncError={syncError}
            pendingMerge={pendingMerge}
            friends={friends}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            presenceMap={presenceMap}
            currentRoom={mpRoom}
            friendsError={friendsError}
            onLinkGoogle={handleLinkGoogle}
            onSignOut={handleSignOutCloud}
            onSyncNow={handleSyncNow}
            onResolveMerge={handleResolveMerge}
            onLockNameOnce={handleLockNameOnce}
            onUpdateProfileFields={(patch) => {
              const next = { ...prog, ...patch };
              updateProgression(next);
              showToast('Player profile & game IDs updated.');
            }}
            onSendFriendRequest={handleSendFriendRequest}
            onAcceptFriendRequest={handleAcceptFriendRequest}
            onDeclineFriendRequest={handleDeclineFriendRequest}
            onCancelFriendRequest={handleCancelFriendRequest}
            onRemoveFriend={handleRemoveFriend}
            onInviteFriend={handleInviteFriend}
            onJoinFriendRoom={handleJoinRoomByCode}
          />
        )}

        {/* MULTIPLAYER TAB */}
        {activeTab === 'multiplayer' && (
          <MultiplayerPanel
            progression={prog}
            room={mpRoom}
            localPlayerId={mpPlayerId}
            connected={mpConnected}
            pingMs={mpPing}
            errorMsg={mpError}
            publicLobbies={publicLobbies}
            lobbyChat={lobbyChat}
            friends={friends}
            presenceMap={presenceMap}
            isLinked={Boolean(authUser)}
            onToggleBlockName={toggleBlockName}
            onOpenPrivacySettings={() => {
              soundEngine.playUiClick();
              setActiveTab('settings');
            }}
            onOpenProfile={() => {
              soundEngine.playUiClick();
              setActiveTab('profile');
            }}
            onInviteFriend={handleInviteFriend}
          />
        )}

        {/* GARAGE TAB */}
        {activeTab === 'garage' && (
          <GaragePanel progression={prog} onUpdateProgression={updateProgression} />
        )}

        {/* ARENAS GALLERY TAB */}
        {activeTab === 'arenas' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Global & Indian 3D Battle Arenas
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Eleven distinct environments — including the massive 50/100-bot Skyfall Island, Agra Marble Courtyard, Jaipur Pink Palace, Varanasi Ghats, Cyber Lab, and Space Station.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['All', 'Battle Royale', 'India', 'Miniature', 'Sci-Fi'] as const).map((region) => (
                  <button
                    key={region}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setArenaRegionFilter(region);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      arenaRegionFilter === region
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#131822] border border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {region}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {ARENA_MAP_LIST.filter(
                (m) => arenaRegionFilter === 'All' || m.region === arenaRegionFilter
              ).map((map) => (
                <div
                  key={map.id}
                  className={`bg-[#131822] border rounded-xl overflow-hidden flex flex-col ${
                    selectedMap === map.id ? 'border-amber-500' : 'border-slate-800'
                  }`}
                >
                  <div
                    className="h-40 relative flex items-center justify-between px-6 border-b border-slate-800 overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${map.skyTopColor}, ${map.ambientSky})`,
                    }}
                  >
                    <div
                      className="w-24 h-24 rounded-full border-2 flex items-center justify-center shrink-0"
                      style={{ borderColor: map.accentColor, backgroundColor: map.floorColor }}
                    >
                      <div
                        className="w-10 h-10 rounded-full border"
                        style={{ borderColor: map.accentColor }}
                      />
                    </div>
                    <div className="text-right space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                        {map.region}
                      </div>
                      <div
                        className="text-xs font-bold uppercase tracking-wider"
                        style={{ color: map.accentColor }}
                      >
                        {map.subtitle}
                      </div>
                      <div className="text-xs font-semibold text-slate-300">
                        {map.hazardLabel}
                      </div>
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="font-display text-lg font-bold text-white">{map.name}</div>
                      <div className="text-xs text-cyan-400">
                        {map.subtitle}
                      </div>
                      <p className="text-xs text-slate-400 mt-2">{map.description}</p>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedMap(map.id);
                        const targetMode = map.id === 'sky_island' ? 'royale' : selectedMode;
                        if (map.id === 'sky_island') setSelectedMode('royale');
                        launchSoloMatch(targetMode, map.id);
                      }}
                      className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold transition-colors"
                    >
                      Play on {map.name}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* REWARDS, BATTLE PASS & RANKED TAB */}
        {activeTab === 'missions' && (
          <div className="space-y-6">
            {/* Top Row: Daily Supply Crate + 8-Tier Season Pass */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6">
              <div className="sm:col-span-5 lg:col-span-4 bg-[#131822] border border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                    <Gift className="w-5 h-5 text-amber-400" />
                    Daily Supply Crate
                  </div>
                  <p className="text-xs text-slate-400">
                    Open your hangar crate once per day for bonus Coins and Season XP. Consecutive claims increase your streak bonus.
                  </p>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-400">Active Streak</div>
                    <div className="font-mono-num text-xl font-bold text-amber-400 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-orange-400" />
                      {prog.loginStreak} {prog.loginStreak === 1 ? 'Day' : 'Days'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Next Crate</div>
                    <div className="font-mono-num text-sm font-bold text-white">
                      +{150 + Math.min(5, prog.loginStreak + 1) * 50}c
                    </div>
                  </div>
                </div>
                <button
                  disabled={!dailyAvailable}
                  onClick={handleClaimDailyCrate}
                  className={`w-full py-3 rounded-xl font-bold text-sm transition-colors ${
                    dailyAvailable
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'bg-slate-900 border border-slate-800 text-slate-500'
                  }`}
                >
                  {dailyAvailable ? 'Claim Daily Crate' : 'Already Claimed Today'}
                </button>
              </div>

              <div className="sm:col-span-7 lg:col-span-8 bg-[#131822] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                    <Award className="w-5 h-5 text-cyan-400" />
                    Season 1 Battle Pass: Rise of the Machines
                  </div>
                  <span className="font-mono-num text-xs font-bold text-cyan-400">
                    {prog.seasonXp} / 2,650 Season XP
                  </span>
                </div>
                <div className="h-2.5 bg-[#0B0E14] border border-slate-800 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.round((prog.seasonXp / 2650) * 100))}%` }}
                    className="h-full bg-cyan-500 transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {SEASON_PASS_TIERS.map((tier) => {
                    const unlocked = prog.seasonXp >= tier.xpRequired;
                    const claimed = prog.claimedPassTiers.includes(tier.tier);
                    return (
                      <div
                        key={tier.tier}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                          claimed
                            ? 'bg-emerald-500/10 border-emerald-500/40'
                            : unlocked
                            ? 'bg-amber-500/10 border-amber-500/60'
                            : 'bg-[#0B0E14] border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                            <span>Tier {tier.tier}</span>
                            <span>{tier.xpRequired} XP</span>
                          </div>
                          <div className="text-xs font-bold text-white mt-1">{tier.label}</div>
                        </div>
                        <button
                          disabled={!unlocked || claimed}
                          onClick={() => handleClaimPassTier(tier.tier)}
                          className={`w-full py-1.5 rounded-lg text-[11px] font-bold ${
                            claimed
                              ? 'bg-slate-800 text-emerald-300'
                              : unlocked
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-900 text-slate-500'
                          }`}
                        >
                          {claimed ? 'Claimed' : unlocked ? 'Claim Reward' : 'Locked'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Row: Missions & Rank / Achievements */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6">
              <div className="sm:col-span-6 lg:col-span-7 bg-[#131822] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-white">Daily Combat & Demolition Missions</h2>
                <div className="space-y-3">
                  {prog.missions.map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                    const canClaim = !m.claimed && m.progress >= m.target;
                    return (
                      <div
                        key={m.id}
                        className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex-1 space-y-2">
                          <div className="text-sm font-semibold text-white">{m.title}</div>
                          <div className="h-2 bg-slate-800 rounded overflow-hidden">
                            <div style={{ width: `${pct}%` }} className="h-full bg-amber-500" />
                          </div>
                          <div className="text-xs text-slate-400 font-mono-num">
                            {m.progress} / {m.target} · Reward: {m.rewardCoins} Coins + {m.rewardXp} XP
                          </div>
                        </div>
                        <button
                          disabled={!canClaim}
                          onClick={() => claimMission(m.id)}
                          className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap ${
                            m.claimed
                              ? 'bg-slate-800 text-slate-500'
                              : canClaim
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-900 border border-slate-700 text-slate-400'
                          }`}
                        >
                          {m.claimed ? 'Claimed' : canClaim ? 'Claim' : 'In Progress'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-6 lg:col-span-5 space-y-5">
                <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                      <Trophy className="w-5 h-5 text-amber-400" />
                      Rank Ladder & Stats
                    </div>
                    <span className="font-mono-num text-xs text-slate-400">
                      {prog.mmr} Points
                    </span>
                  </div>

                  <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-3.5">
                      <RankBadge rankNumber={rank.rankNumber} size="lg" />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-display text-lg font-bold truncate" style={{ color: rank.color }}>
                            #{rank.rankNumber} {rank.tier}
                          </div>
                          <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                            {rank.code}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Symbol: <span className="text-slate-200">{rank.insignia}</span>
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                          {rank.nextTier && rank.nextMmr !== null
                            ? `Next: #${rank.rankNumber + 1} ${rank.nextTier} at ${rank.nextMmr} pts`
                            : 'Highest Rank Achieved'}
                        </div>
                      </div>
                    </div>
                    {rank.nextMmr !== null && (
                      <div className="h-2 bg-slate-800 rounded overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                4,
                                Math.round(
                                  ((prog.mmr - rank.minMmr) /
                                    Math.max(1, rank.nextMmr - rank.minMmr)) *
                                    100
                                )
                              )
                            )}%`,
                            backgroundColor: rank.color,
                          }}
                          className="h-full transition-all"
                        />
                      </div>
                    )}
                  </div>

                  {/* All 17 Ranks Ladder with Rank Number, Symbol & Points */}
                  <div className="max-h-72 overflow-y-auto pr-1 space-y-1.5 text-xs">
                    {RANK_THRESHOLDS.map((item) => {
                      const isCurrent = item.rankNumber === rank.rankNumber;
                      const reached = prog.mmr >= item.minMmr;
                      return (
                        <div
                          key={item.rankNumber}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg border gap-3 ${
                            isCurrent
                              ? 'bg-amber-500/15 border-amber-500/70 text-white'
                              : reached
                              ? 'bg-[#0B0E14] border-slate-700/80 text-slate-200'
                              : 'bg-[#0B0E14]/60 border-slate-800/70 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <RankBadge rankNumber={item.rankNumber} size="md" dimmed={!reached} />
                            <div className="min-w-0">
                              <div className="font-semibold truncate flex items-center gap-1.5">
                                <span className="font-mono-num text-slate-400">#{item.rankNumber}</span>
                                <span style={{ color: reached ? item.color : undefined }}>
                                  {item.tier}
                                </span>
                                <span className="font-mono-num text-[10px] text-slate-500">
                                  [{item.code}]
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {item.insignia}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono-num text-xs font-bold shrink-0 text-right">
                            <div>{item.minMmr === 0 ? 'Start' : `${item.minMmr} pts`}</div>
                            {isCurrent && (
                              <div className="text-[10px] text-amber-400 font-semibold">Current</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 font-mono-num">
                    <div className="bg-[#0B0E14] rounded-lg p-3 border border-slate-800">
                      <div className="text-[11px] text-slate-400">Matches</div>
                      <div className="text-lg font-bold text-white">{prog.totalMatches}</div>
                    </div>
                    <div className="bg-[#0B0E14] rounded-lg p-3 border border-slate-800">
                      <div className="text-[11px] text-slate-400">Wins</div>
                      <div className="text-lg font-bold text-emerald-400">{prog.totalWins}</div>
                    </div>
                    <div className="bg-[#0B0E14] rounded-lg p-3 border border-slate-800">
                      <div className="text-[11px] text-slate-400">Elims</div>
                      <div className="text-lg font-bold text-amber-400">{prog.totalKills}</div>
                    </div>
                    <div className="bg-[#0B0E14] rounded-lg p-3 border border-slate-800">
                      <div className="text-[11px] text-slate-400">Shattered</div>
                      <div className="text-lg font-bold text-orange-400">
                        {prog.totalDestroyedObjects}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                    <ShieldCheck className="w-5 h-5 text-cyan-400" />
                    Achievements
                  </div>
                  <div className="space-y-2">
                    {prog.achievements.map((ach) => (
                      <div
                        key={ach.id}
                        className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
                          ach.unlocked
                            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                            : 'bg-[#0B0E14] border-slate-800 text-slate-400'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-white">{ach.title}</div>
                          <div>{ach.description}</div>
                        </div>
                        <span className="font-mono-num text-amber-400">+{ach.rewardCoins}c</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <ControlsEditorPanel
              controls={prog.controls}
              onChange={(nextControls) =>
                updateProgression({
                  ...prog,
                  controls: nextControls,
                  showTouchControls:
                    nextControls.mode === 'touch'
                      ? true
                      : nextControls.mode === 'desktop'
                      ? false
                      : prog.showTouchControls,
                })
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-5">
                <h2 className="font-display text-2xl font-bold text-white">Game Settings</h2>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs text-slate-400">Player Callsign</label>
                    <span className="text-[11px] text-slate-400">
                      {prog.nameCustomized ? 'Locked (1-time used)' : '1 customization left'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white">
                    <span className="font-semibold flex items-center gap-2 truncate">
                      {prog.playerName}
                      {prog.nameCustomized && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </span>
                    {!prog.nameCustomized && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveTab('profile');
                        }}
                        className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 whitespace-nowrap shrink-0"
                      >
                        Customize Once
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Graphics Quality</label>
                    <select
                      value={prog.graphicsQuality}
                      onChange={(e) =>
                        updateProgression({
                          ...prog,
                          graphicsQuality: e.target.value as 'low' | 'medium' | 'high',
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                    >
                      <option value="low">Low (Faster / Battery Saver)</option>
                      <option value="medium">Medium (Balanced)</option>
                      <option value="high">High (Best Visuals)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      Sound Volume ({Math.round(prog.soundVolume * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={prog.soundVolume}
                      onChange={(e) =>
                        updateProgression({ ...prog, soundVolume: Number(e.target.value) })
                      }
                      className="w-full accent-amber-500 mt-2"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                  <label className="flex items-center gap-3 text-sm text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prog.destructiblePartsEnabled}
                      onChange={(e) =>
                        updateProgression({ ...prog, destructiblePartsEnabled: e.target.checked })
                      }
                      className="rounded bg-slate-900 border-slate-700 text-amber-500"
                    />
                    Enable Breakable Robot Arms & Boosters
                  </label>
                </div>
              </div>

            {/* Privacy & Online Safety Controls */}
            <div className="bg-[#131822] border border-slate-800 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  Privacy & Online Safety
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Control what other players see online and manage your saved game data.
                </p>
              </div>

              <div className="flex flex-col gap-3.5">
                <label className="flex items-start gap-3 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prog.privacy.anonymousOnlineName}
                    onChange={(e) =>
                      updateProgression({
                        ...prog,
                        privacy: { ...prog.privacy, anonymousOnlineName: e.target.checked },
                      })
                    }
                    className="rounded bg-slate-900 border-slate-700 text-emerald-500 mt-0.5"
                  />
                  <span>
                    <span className="font-semibold text-white block">Use Anonymous Name Online</span>
                    <span className="text-xs text-slate-400">
                      Shows a random alias ({getOnlineDisplayName({ ...prog, privacy: { ...prog.privacy, anonymousOnlineName: true } })}) instead of your player name in online rooms.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prog.privacy.streamerMode}
                    onChange={(e) =>
                      updateProgression({
                        ...prog,
                        privacy: { ...prog.privacy, streamerMode: e.target.checked },
                      })
                    }
                    className="rounded bg-slate-900 border-slate-700 text-emerald-500 mt-0.5"
                  />
                  <span>
                    <span className="font-semibold text-white block">Hide Room Codes & Player Names</span>
                    <span className="text-xs text-slate-400">
                      Masks private room codes and hides other players' names on your screen.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prog.privacy.allowPublicMatchmaking}
                    onChange={(e) =>
                      updateProgression({
                        ...prog,
                        privacy: { ...prog.privacy, allowPublicMatchmaking: e.target.checked },
                      })
                    }
                    className="rounded bg-slate-900 border-slate-700 text-emerald-500 mt-0.5"
                  />
                  <span>
                    <span className="font-semibold text-white block">Allow Public Matchmaking</span>
                    <span className="text-xs text-slate-400">
                      Turn off if you only want to join private rooms by code with friends.
                    </span>
                  </span>
                </label>
              </div>

              {prog.privacy.blockedNames.length > 0 && (
                <div className="border-t border-slate-800 pt-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Muted / Blocked Pilots ({prog.privacy.blockedNames.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {prog.privacy.blockedNames.map((name) => (
                      <button
                        key={name}
                        onClick={() => toggleBlockName(name)}
                        className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:border-red-500/60"
                        title="Click to unmute"
                      >
                        {name} ×
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  {authUser
                    ? `Progress is linked to ${authUser.email || 'your Google account'} and cached locally.`
                    : 'Playing as a local Guest Profile. Link a Google account in Profile to connect and sync progress across devices.'}
                </div>
                {!confirmResetSave ? (
                  <button
                    onClick={() => setConfirmResetSave(true)}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 border border-red-500/40 text-xs font-semibold text-red-300 hover:bg-red-500/10"
                  >
                    Clear Local Save Data
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const fresh = resetLocalProgression();
                        setProg(fresh);
                        setConfirmResetSave(false);
                        showToast('Local save data cleared and reset.');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-500"
                    >
                      Confirm Wipe
                    </button>
                    <button
                      onClick={() => setConfirmResetSave(false)}
                      className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
