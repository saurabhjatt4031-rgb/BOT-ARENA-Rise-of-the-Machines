import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Gamepad2,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { GAME_MODE_LIST, getRankForMmr, ROBOT_CLASSES } from '../game/constants';
import {
  isValidGameIdFormat,
  sanitizeBio,
  sanitizeRegion,
  sanitizeSpecificId,
  xpForLevel,
} from '../game/progression';
import { lookupPublicProfileByGameId, PublicPlayerProfileCard } from '../game/profileSync';
import { soundEngine } from '../game/sound';
import {
  FriendPresenceInfo,
  FriendRequestRecord,
  FriendshipRecord,
  GameModeId,
  MultiplayerRoomState,
  PlayerProgression,
} from '../game/types';
import { FriendsPanel } from './FriendsPanel';
import { RankBadge } from './RankBadge';
import { RobotPreview3D } from './RobotPreview3D';

export interface PendingCloudMerge {
  uid: string;
  email: string | null;
  cloudProg: PlayerProgression;
}

interface PlayerProfilePanelProps {
  progression: PlayerProgression;
  authReady: boolean;
  isLinked: boolean;
  linkingBusy: boolean;
  syncBusy: boolean;
  syncError: string | null;
  pendingMerge: PendingCloudMerge | null;
  friends: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  currentRoom: MultiplayerRoomState | null;
  friendsError: string | null;
  onLinkGoogle: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onResolveMerge: (choice: 'cloud' | 'merge') => void;
  onLockNameOnce: (desiredName: string) => { ok: boolean; error?: string };
  onUpdateProfileFields: (patch: Partial<PlayerProgression>) => void;
  onSendFriendRequest: (gameId: string) => Promise<{ ok: boolean; message: string }>;
  onAcceptFriendRequest: (req: FriendRequestRecord) => Promise<void>;
  onDeclineFriendRequest: (requestId: string) => Promise<void>;
  onCancelFriendRequest: (requestId: string) => Promise<void>;
  onRemoveFriend: (pairId: string, name: string) => Promise<void>;
  onInviteFriend: (gameId: string, name: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
}

const REGIONS = ['India', 'Asia', 'Europe', 'North America', 'South America', 'Global'];

export function PlayerProfilePanel({
  progression,
  authReady,
  isLinked,
  linkingBusy,
  syncBusy,
  syncError,
  pendingMerge,
  friends,
  incomingRequests,
  outgoingRequests,
  presenceMap,
  currentRoom,
  friendsError,
  onLinkGoogle,
  onSignOut,
  onSyncNow,
  onResolveMerge,
  onLockNameOnce,
  onUpdateProfileFields,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onCancelFriendRequest,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
}: PlayerProfilePanelProps) {
  const [nameDraft, setNameDraft] = useState(progression.playerName);
  const [confirmNameLock, setConfirmNameLock] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const [bioDraft, setBioDraft] = useState(progression.profileBio);
  const [regionDraft, setRegionDraft] = useState(progression.profileRegion);
  const [favModeDraft, setFavModeDraft] = useState<GameModeId>(progression.favoriteMode);
  const [tdmIdDraft, setTdmIdDraft] = useState(progression.specificGameIds.tdmId);
  const [royaleIdDraft, setRoyaleIdDraft] = useState(progression.specificGameIds.royaleId);
  const [competitiveIdDraft, setCompetitiveIdDraft] = useState(
    progression.specificGameIds.competitiveId
  );
  const [externalIdDraft, setExternalIdDraft] = useState(progression.specificGameIds.externalId);
  const [squadTagDraft, setSquadTagDraft] = useState(progression.specificGameIds.squadTag);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [searchId, setSearchId] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [foundProfile, setFoundProfile] = useState<PublicPlayerProfileCard | null>(null);
  const [addFriendFeedback, setAddFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [addFriendBusy, setAddFriendBusy] = useState(false);

  useEffect(() => {
    setNameDraft(progression.playerName);
    setBioDraft(progression.profileBio);
    setRegionDraft(progression.profileRegion);
    setFavModeDraft(progression.favoriteMode);
    setTdmIdDraft(progression.specificGameIds.tdmId);
    setRoyaleIdDraft(progression.specificGameIds.royaleId);
    setCompetitiveIdDraft(progression.specificGameIds.competitiveId);
    setExternalIdDraft(progression.specificGameIds.externalId);
    setSquadTagDraft(progression.specificGameIds.squadTag);
  }, [progression]);

  const rank = getRankForMmr(progression.mmr);
  const currentClass = ROBOT_CLASSES[progression.selectedClass] ?? ROBOT_CLASSES.blaze;
  const nextLevelXp = xpForLevel(progression.level);
  const xpPct = Math.min(100, Math.round((progression.xp / Math.max(1, nextLevelXp)) * 100));
  const winRate =
    progression.totalMatches > 0
      ? Math.round((progression.totalWins / progression.totalMatches) * 100)
      : 0;

  const copyValue = (key: string, val: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    soundEngine.playUiClick();
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleConfirmNameLock = () => {
    soundEngine.playUiClick();
    const res = onLockNameOnce(nameDraft);
    if (!res.ok) {
      setNameError(res.error || 'Could not save player name.');
      return;
    }
    setNameError(null);
    setConfirmNameLock(false);
  };

  const handleSaveDetails = () => {
    soundEngine.playUiClick();
    onUpdateProfileFields({
      profileBio: sanitizeBio(bioDraft),
      profileRegion: sanitizeRegion(regionDraft),
      favoriteMode: favModeDraft,
      specificGameIds: {
        tdmId: sanitizeSpecificId(tdmIdDraft) || `TDM-${progression.gameId.slice(-4)}`,
        royaleId: sanitizeSpecificId(royaleIdDraft) || `SKY-${progression.gameId.slice(-4)}`,
        competitiveId: sanitizeSpecificId(competitiveIdDraft),
        externalId: sanitizeSpecificId(externalIdDraft),
        squadTag: sanitizeSpecificId(squadTagDraft) || 'BOT',
      },
    });
  };

  const handleLookupPlayer = async () => {
    soundEngine.playUiClick();
    setSearchError(null);
    setAddFriendFeedback(null);
    setFoundProfile(null);
    const cleaned = searchId.replace(/[^0-9]/g, '');
    if (!isValidGameIdFormat(cleaned)) {
      setSearchError('Enter a valid 9-digit Player ID.');
      return;
    }
    if (!isLinked) {
      setSearchError('Link your Google account first to look up online Player IDs.');
      return;
    }
    setSearchBusy(true);
    try {
      const card = await lookupPublicProfileByGameId(cleaned);
      if (!card) {
        setSearchError(`No synced profile found for Player ID #${cleaned}.`);
      } else {
        setFoundProfile(card);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to look up Player ID.');
    } finally {
      setSearchBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Merge Resolver when signing into an existing cloud profile on a device with guest matches */}
      {pendingMerge && (
        <div className="bg-[#131822] border border-amber-500/70 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Existing Cloud Profile Found
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Account <span className="text-amber-300 font-semibold">{pendingMerge.email || pendingMerge.uid}</span> already has saved progress (Player ID #{pendingMerge.cloudProg.gameId} · {pendingMerge.cloudProg.playerName} · Level {pendingMerge.cloudProg.level}).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onResolveMerge('cloud')}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              Load Cloud Profile
            </button>
            <button
              type="button"
              onClick={() => onResolveMerge('merge')}
              className="px-4 py-2 rounded-lg bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-500 whitespace-nowrap shrink-0"
            >
              Merge Local + Cloud Progress
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Identity Card, One-Time Name Customization, Account Linking */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#131822] border border-slate-800 rounded-xl overflow-hidden">
            <div className="h-52 bg-[#0B101B] relative border-b border-slate-800">
              <RobotPreview3D
                classId={progression.selectedClass}
                customization={
                  progression.customization[progression.selectedClass] ??
                  progression.customization.blaze
                }
                expression="happy"
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-white truncate">
                      {progression.playerName}
                    </h2>
                    {progression.nameCustomized && (
                      <span title="Name locked (1-time customization used)">
                        <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                    <span>{progression.profileRegion}</span>
                    <span aria-hidden="true">·</span>
                    <span>{currentClass.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">[{progression.specificGameIds.squadTag || 'BOT'}]</span>
                  </div>
                </div>
                <RankBadge rankNumber={rank.rankNumber} size="md" />
              </div>

              {/* Permanent Player ID */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">Player ID</div>
                  <div className="font-mono-num text-base font-bold text-cyan-300 tracking-wider">
                    {progression.gameId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue('gameId', progression.gameId)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'gameId' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy ID
                    </>
                  )}
                </button>
              </div>

              {/* Level & XP Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="font-semibold">
                    Level <span className="font-mono-num text-white">{progression.level}</span> ·{' '}
                    <span style={{ color: rank.color }}>{rank.tier}</span>
                  </span>
                  <span className="font-mono-num text-slate-400">
                    {progression.xp} / {nextLevelXp} XP
                  </span>
                </div>
                <div className="h-2 bg-[#0B0E14] border border-slate-800 rounded-full overflow-hidden">
                  <div style={{ width: `${xpPct}%` }} className="h-full bg-amber-500 transition-all" />
                </div>
              </div>

              {/* One-Time Callsign Customization Rule */}
              <div className="border-t border-slate-800 pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Profile Callsign</span>
                  <span className="text-[11px] text-slate-400">
                    {progression.nameCustomized ? 'Locked permanently' : '1 change remaining'}
                  </span>
                </div>

                {progression.nameCustomized ? (
                  <div className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-300">
                    <span className="font-semibold text-white">{progression.playerName}</span>
                    <span className="inline-flex items-center gap-1 text-amber-400">
                      <Lock className="w-3.5 h-3.5" />
                      Locked
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={nameDraft}
                      maxLength={20}
                      onChange={(e) => {
                        setNameError(null);
                        setConfirmNameLock(false);
                        setNameDraft(e.target.value.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 20));
                      }}
                      placeholder="Enter permanent name (2-20 chars)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                    />
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">
                      You can customize your player name only once on this profile. Once saved, it cannot be changed again.
                    </p>
                    {nameError && <div className="text-xs text-red-400">{nameError}</div>}
                    {!confirmNameLock ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setConfirmNameLock(true);
                        }}
                        className="w-full py-2 px-4 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 whitespace-nowrap"
                      >
                        Set Permanent Name (1 Time Only)
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleConfirmNameLock}
                          className="py-2 px-3 rounded-lg bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-500 whitespace-nowrap"
                        >
                          Confirm & Lock
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmNameLock(false)}
                          className="py-2 px-3 rounded-lg bg-slate-800 text-slate-300 font-semibold text-xs hover:bg-slate-700 whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Account Linking & Cloud Progress Card */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-cyan-400" />
                  Account Linking & Cloud Save
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Connect your profile to Google to keep your Player ID, rank, coins, and unlocked gear across devices.
                </p>
              </div>
            </div>

            {!authReady ? (
              <div className="text-xs text-slate-400">Checking account status...</div>
            ) : isLinked ? (
              <div className="space-y-3">
                <div className="bg-[#0B0E14] border border-emerald-500/40 rounded-lg p-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                      <UserCheck className="w-3.5 h-3.5" />
                      Account Linked (Google)
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      ID #{progression.gameId}
                    </span>
                  </div>
                  {progression.linkedAccountEmail && (
                    <div className="text-slate-300 truncate">{progression.linkedAccountEmail}</div>
                  )}
                  {progression.lastCloudSyncAt && (
                    <div className="text-[11px] text-slate-500">
                      Last synced: {new Date(progression.lastCloudSyncAt).toLocaleString()}
                    </div>
                  )}
                </div>

                {syncError && <div className="text-xs text-red-400">{syncError}</div>}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={onSyncNow}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-500 disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                    {syncBusy ? 'Syncing...' : 'Sync Progress'}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs hover:bg-slate-700 whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Unlink / Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 text-xs text-slate-300">
                  Playing as <strong className="text-white">Guest Profile</strong>. Link a Google account to bind Player ID <span className="font-mono-num text-cyan-300">{progression.gameId}</span> to the cloud or restore existing progress.
                </div>
                {syncError && <div className="text-xs text-red-400">{syncError}</div>}
                <button
                  type="button"
                  disabled={linkingBusy}
                  onClick={onLinkGoogle}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
                >
                  <Cloud className="w-4 h-4" />
                  {linkingBusy ? 'Connecting Account...' : 'Link Google Account'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Specific Game IDs, Career Stats, and Player ID Lookup */}
        <div className="lg:col-span-7 space-y-5">
          {/* Specific Game IDs & Profile Details */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-amber-400" />
                  Specific Game IDs & Profile Card
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Manage your mode-specific IDs, squad tag, and linked external game IDs.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveDetails}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                Save Profile & IDs
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">TDM Squad ID</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tdmIdDraft}
                    maxLength={32}
                    onChange={(e) => setTdmIdDraft(sanitizeSpecificId(e.target.value))}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => copyValue('tdmId', tdmIdDraft)}
                    className="px-2.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                    title="Copy TDM Squad ID"
                  >
                    {copiedKey === 'tdmId' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Sky Drop Royale ID</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={royaleIdDraft}
                    maxLength={32}
                    onChange={(e) => setRoyaleIdDraft(sanitizeSpecificId(e.target.value))}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => copyValue('royaleId', royaleIdDraft)}
                    className="px-2.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                    title="Copy Sky Drop Royale ID"
                  >
                    {copiedKey === 'royaleId' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Linked Competitive UID</label>
                <input
                  type="text"
                  value={competitiveIdDraft}
                  maxLength={32}
                  placeholder="Optional competitive UID"
                  onChange={(e) => setCompetitiveIdDraft(sanitizeSpecificId(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Linked External Game ID</label>
                <input
                  type="text"
                  value={externalIdDraft}
                  maxLength={32}
                  placeholder="Optional external game ID"
                  onChange={(e) => setExternalIdDraft(sanitizeSpecificId(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Squad / Clan Tag</label>
                <input
                  type="text"
                  value={squadTagDraft}
                  maxLength={12}
                  onChange={(e) => setSquadTagDraft(sanitizeSpecificId(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono-num text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Region</label>
                <select
                  value={regionDraft}
                  onChange={(e) => setRegionDraft(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Favorite Battle Mode</label>
                <select
                  value={favModeDraft}
                  onChange={(e) => setFavModeDraft(e.target.value as GameModeId)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {GAME_MODE_LIST.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Profile Bio ({bioDraft.length}/140)
                </label>
                <input
                  type="text"
                  value={bioDraft}
                  maxLength={140}
                  onChange={(e) => setBioDraft(e.target.value.slice(0, 140))}
                  placeholder="Short battle motto or squad info"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* Career Combat Stats */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Career Combat Record
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3">
                <div className="text-[11px] text-slate-400 font-sans">Matches</div>
                <div className="text-lg font-bold text-white">{progression.totalMatches}</div>
              </div>
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3">
                <div className="text-[11px] text-slate-400 font-sans">Wins ({winRate}%)</div>
                <div className="text-lg font-bold text-emerald-400">{progression.totalWins}</div>
              </div>
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3">
                <div className="text-[11px] text-slate-400 font-sans">Eliminations</div>
                <div className="text-lg font-bold text-amber-400">{progression.totalKills}</div>
              </div>
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3">
                <div className="text-[11px] text-slate-400 font-sans">Rank Points</div>
                <div className="text-lg font-bold text-cyan-400">{progression.mmr}</div>
              </div>
            </div>
          </div>

          {/* Find Player by 9-Digit Player ID */}
          <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400" />
                Find Player Profile by ID
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Search any synced player using their 9-digit Player ID to inspect their rank and specific game IDs.
              </p>
            </div>

            <div className="flex gap-2.5">
              <input
                type="text"
                value={searchId}
                maxLength={9}
                onChange={(e) => setSearchId(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Enter 9-digit Player ID"
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2 font-mono-num text-sm text-white tracking-wider"
              />
              <button
                type="button"
                disabled={searchBusy}
                onClick={handleLookupPlayer}
                className="px-5 py-2 rounded-lg bg-slate-100 text-slate-950 font-bold text-xs hover:bg-white disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {searchBusy ? 'Searching...' : 'Search ID'}
              </button>
            </div>

            {searchError && <div className="text-xs text-red-400">{searchError}</div>}

            {foundProfile && (
              <div className="bg-[#0B0E14] border border-cyan-500/40 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-display text-base font-bold text-white flex items-center gap-2">
                      <span>{foundProfile.playerName}</span>
                      {foundProfile.nameCustomized && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      ID #{foundProfile.gameId} · {foundProfile.region} · Level {foundProfile.level} ·{' '}
                      {getRankForMmr(foundProfile.mmr).tier}
                    </div>
                  </div>
                  <RankBadge rankNumber={getRankForMmr(foundProfile.mmr).rankNumber} size="sm" />
                </div>

                {foundProfile.bio && (
                  <p className="text-xs text-slate-300">{foundProfile.bio}</p>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs font-mono-num border-t border-slate-800 pt-2.5">
                  <div>
                    <span className="text-slate-400 font-sans block text-[11px]">Matches</span>
                    <span className="font-bold text-white">{foundProfile.totalMatches}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-sans block text-[11px]">Wins</span>
                    <span className="font-bold text-emerald-400">{foundProfile.totalWins}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-sans block text-[11px]">Elims</span>
                    <span className="font-bold text-amber-400">{foundProfile.totalKills}</span>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-2.5 text-xs text-slate-300 space-y-1">
                  <div>
                    TDM ID: <span className="font-mono-num text-white">{foundProfile.specificGameIds.tdmId}</span> · Royale ID:{' '}
                    <span className="font-mono-num text-white">{foundProfile.specificGameIds.royaleId}</span> · Tag:{' '}
                    <span className="font-mono-num text-cyan-300">[{foundProfile.specificGameIds.squadTag}]</span>
                  </div>
                  {(foundProfile.specificGameIds.competitiveId || foundProfile.specificGameIds.externalId) && (
                    <div>
                      {foundProfile.specificGameIds.competitiveId && (
                        <span>
                          Competitive UID: <span className="font-mono-num text-white">{foundProfile.specificGameIds.competitiveId}</span>{' '}
                        </span>
                      )}
                      {foundProfile.specificGameIds.externalId && (
                        <span>
                          · External ID: <span className="font-mono-num text-white">{foundProfile.specificGameIds.externalId}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {foundProfile.gameId !== progression.gameId && (() => {
                  const alreadyFriend = friends.some((f) => f.friend.gameId === foundProfile.gameId);
                  const alreadySent = outgoingRequests.some((r) => r.toGameId === foundProfile.gameId);
                  const incomingFromThem = incomingRequests.find((r) => r.fromGameId === foundProfile.gameId);
                  return (
                    <div className="border-t border-slate-800 pt-3 flex flex-wrap items-center justify-between gap-2">
                      {alreadyFriend ? (
                        <span className="text-xs font-semibold text-emerald-400">
                          Already on your Friends List
                        </span>
                      ) : alreadySent ? (
                        <span className="text-xs font-semibold text-amber-400">
                          Friend Request Pending
                        </span>
                      ) : incomingFromThem ? (
                        <button
                          type="button"
                          onClick={() => onAcceptFriendRequest(incomingFromThem)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500"
                        >
                          Accept Incoming Friend Request
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={addFriendBusy}
                          onClick={async () => {
                            soundEngine.playUiClick();
                            setAddFriendBusy(true);
                            try {
                              const res = await onSendFriendRequest(foundProfile.gameId);
                              setAddFriendFeedback({ ok: res.ok, text: res.message });
                            } finally {
                              setAddFriendBusy(false);
                            }
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-bold hover:bg-cyan-500 disabled:opacity-60"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {addFriendBusy ? 'Sending...' : 'Add Friend'}
                        </button>
                      )}
                      {addFriendFeedback && (
                        <span
                          className={`text-xs ${
                            addFriendFeedback.ok ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {addFriendFeedback.text}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <FriendsPanel
            isLinked={isLinked}
            myGameId={progression.gameId}
            friends={friends}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            presenceMap={presenceMap}
            currentRoom={currentRoom}
            friendsError={friendsError}
            onLinkGoogle={onLinkGoogle}
            onSendRequest={onSendFriendRequest}
            onAcceptRequest={onAcceptFriendRequest}
            onDeclineRequest={onDeclineFriendRequest}
            onCancelRequest={onCancelFriendRequest}
            onRemoveFriend={onRemoveFriend}
            onInviteFriend={onInviteFriend}
            onJoinFriendRoom={onJoinFriendRoom}
          />
        </div>
      </div>
    </div>
  );
}
