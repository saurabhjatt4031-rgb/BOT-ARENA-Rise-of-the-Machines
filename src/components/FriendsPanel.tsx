import { useState } from 'react';
import {
  Check,
  Link2,
  LogIn,
  Send,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { ARENA_MAPS, GAME_MODES, getRankForMmr, ROBOT_CLASSES } from '../game/constants';
import { isValidGameIdFormat } from '../game/progression';
import { soundEngine } from '../game/sound';
import {
  FriendPresenceInfo,
  FriendRequestRecord,
  FriendshipRecord,
  MultiplayerRoomState,
} from '../game/types';
import { RankBadge } from './RankBadge';

interface FriendsPanelProps {
  isLinked: boolean;
  myGameId: string;
  friends: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  currentRoom: MultiplayerRoomState | null;
  friendsError: string | null;
  onLinkGoogle: () => void;
  onSendRequest: (gameId: string) => Promise<{ ok: boolean; message: string }>;
  onAcceptRequest: (req: FriendRequestRecord) => Promise<void>;
  onDeclineRequest: (requestId: string) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
  onRemoveFriend: (pairId: string, name: string) => Promise<void>;
  onInviteFriend: (gameId: string, name: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
}

export function FriendsPanel({
  isLinked,
  myGameId,
  friends,
  incomingRequests,
  outgoingRequests,
  presenceMap,
  currentRoom,
  friendsError,
  onLinkGoogle,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onCancelRequest,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
}: FriendsPanelProps) {
  const [friendIdInput, setFriendIdInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const canInviteToRoom = Boolean(
    currentRoom && !currentRoom.locked && currentRoom.status === 'lobby'
  );

  const handleAddFriend = async () => {
    soundEngine.playUiClick();
    setStatusMsg(null);
    const cleaned = friendIdInput.replace(/[^0-9]/g, '');
    if (!isValidGameIdFormat(cleaned)) {
      setStatusMsg({ ok: false, text: 'Enter a valid 9-digit Player ID.' });
      return;
    }
    setBusy(true);
    try {
      const res = await onSendRequest(cleaned);
      setStatusMsg({ ok: res.ok, text: res.message });
      if (res.ok) setFriendIdInput('');
    } finally {
      setBusy(false);
    }
  };

  if (!isLinked) {
    return (
      <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              Friends & Squad List
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Link your Google account to add friends by 9-digit Player ID, track online status, and send instant squad room invites.
            </p>
          </div>
          <button
            type="button"
            onClick={onLinkGoogle}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            Link Google Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-400" />
            Friends & Squad ({friends.length})
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Share your Player ID <span className="font-mono-num text-cyan-300">#{myGameId}</span> or add teammates by theirs.
          </p>
        </div>
      </div>

      {/* Add Friend Input */}
      <div className="space-y-2">
        <div className="flex gap-2.5">
          <input
            type="text"
            value={friendIdInput}
            maxLength={9}
            onChange={(e) => {
              setStatusMsg(null);
              setFriendIdInput(e.target.value.replace(/[^0-9]/g, ''));
            }}
            placeholder="Enter friend's 9-digit Player ID"
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2 font-mono-num text-sm text-white tracking-wider"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleAddFriend}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-500 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {busy ? 'Sending...' : 'Add Friend'}
          </button>
        </div>
        {statusMsg && (
          <div className={`text-xs font-medium ${statusMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
            {statusMsg.text}
          </div>
        )}
        {friendsError && <div className="text-xs text-red-400">{friendsError}</div>}
      </div>

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <div className="space-y-2.5 border-t border-slate-800 pt-4">
          <div className="text-xs font-bold text-amber-400">
            Incoming Friend Requests ({incomingRequests.length})
          </div>
          <div className="space-y-2">
            {incomingRequests.map((req) => {
              const rank = getRankForMmr(req.fromMmr);
              const cls = ROBOT_CLASSES[req.fromClass] ?? ROBOT_CLASSES.blaze;
              const isBusy = actionBusyId === req.requestId;
              return (
                <div
                  key={req.requestId}
                  className="bg-[#0B0E14] border border-amber-500/40 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RankBadge rankNumber={rank.rankNumber} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{req.fromName}</div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        ID #{req.fromGameId} · Lv {req.fromLevel} · {cls.name} · {req.fromRegion}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        soundEngine.playUiClick();
                        setActionBusyId(req.requestId);
                        try {
                          await onAcceptRequest(req);
                        } finally {
                          setActionBusyId(null);
                        }
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        soundEngine.playUiClick();
                        setActionBusyId(req.requestId);
                        try {
                          await onDeclineRequest(req.requestId);
                        } finally {
                          setActionBusyId(null);
                        }
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700 disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Outgoing Friend Requests */}
      {outgoingRequests.length > 0 && (
        <div className="space-y-2 border-t border-slate-800 pt-4">
          <div className="text-xs font-bold text-slate-300">
            Sent Requests ({outgoingRequests.length})
          </div>
          <div className="space-y-1.5">
            {outgoingRequests.map((req) => (
              <div
                key={req.requestId}
                className="bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{req.toName}</span>{' '}
                  <span className="font-mono-num text-slate-400">#{req.toGameId}</span>{' '}
                  <span className="text-amber-400/80">· Pending</span>
                </div>
                <button
                  type="button"
                  disabled={actionBusyId === req.requestId}
                  onClick={async () => {
                    soundEngine.playUiClick();
                    setActionBusyId(req.requestId);
                    try {
                      await onCancelRequest(req.requestId);
                    } finally {
                      setActionBusyId(null);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 shrink-0"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Friends List */}
      <div className="space-y-2.5 border-t border-slate-800 pt-4">
        <div className="text-xs font-bold text-slate-300 flex items-center justify-between">
          <span>Your Friends</span>
          <span className="text-[11px] font-normal text-slate-400">
            {
              friends.filter((f) => {
                const st = presenceMap[f.friend.gameId]?.status;
                return st && st !== 'offline';
              }).length
            }{' '}
            online
          </span>
        </div>

        {friends.length === 0 ? (
          <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 text-xs text-slate-400 text-center">
            No friends added yet. Enter a teammate&apos;s 9-digit Player ID above to squad up.
          </div>
        ) : (
          <div className="space-y-2">
            {friends.map((rec) => {
              const f = rec.friend;
              const presence = presenceMap[f.gameId];
              const status = presence?.status ?? 'offline';
              const rank = getRankForMmr(f.mmr);
              const cls = ROBOT_CLASSES[f.selectedClass] ?? ROBOT_CLASSES.blaze;
              const joinableLobby =
                status === 'in_lobby' &&
                presence?.roomCode &&
                presence.roomCode !== currentRoom?.code &&
                !presence.roomLocked;

              const statusColor =
                status === 'online'
                  ? 'text-emerald-400'
                  : status === 'in_lobby'
                  ? 'text-cyan-400'
                  : status === 'in_match'
                  ? 'text-amber-400'
                  : 'text-slate-500';

              const statusText =
                status === 'online'
                  ? 'Online'
                  : status === 'in_lobby'
                  ? `In Lobby (${presence?.mode ? GAME_MODES[presence.mode]?.name || presence.mode : 'Online'}${presence?.map ? ` · ${ARENA_MAPS[presence.map]?.name || ''}` : ''})`
                  : status === 'in_match'
                  ? 'In Match'
                  : 'Offline';

              return (
                <div
                  key={rec.pairId}
                  className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RankBadge rankNumber={rank.rankNumber} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{f.playerName}</span>
                        <span className="font-mono-num text-[11px] text-slate-400">#{f.gameId}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span className={`font-semibold ${statusColor}`}>● {statusText}</span>
                        <span>·</span>
                        <span>Lv {f.level}</span>
                        <span>·</span>
                        <span>{cls.name}</span>
                        <span>·</span>
                        <span>{f.region}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canInviteToRoom && status !== 'offline' && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onInviteFriend(f.gameId, f.playerName);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400"
                      >
                        <Send className="w-3 h-3" />
                        Invite
                      </button>
                    )}

                    {joinableLobby && presence?.roomCode && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onJoinFriendRoom(presence.roomCode!);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-500"
                      >
                        <LogIn className="w-3 h-3" />
                        Join Lobby
                      </button>
                    )}

                    {confirmRemoveId !== rec.pairId ? (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(rec.pairId)}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-red-400 hover:bg-slate-700"
                        title="Remove friend"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={actionBusyId === rec.pairId}
                          onClick={async () => {
                            soundEngine.playUiClick();
                            setActionBusyId(rec.pairId);
                            try {
                              await onRemoveFriend(rec.pairId, f.playerName);
                              setConfirmRemoveId(null);
                            } finally {
                              setActionBusyId(null);
                            }
                          }}
                          className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-bold hover:bg-red-500"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[11px]"
                        >
                          Keep
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {friends.length > 0 && (
        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
          Friends sync to your Google account and can be invited directly inside Online lobbies.
        </div>
      )}
    </div>
  );
}
