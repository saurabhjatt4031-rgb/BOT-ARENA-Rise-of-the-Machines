import { useState } from 'react';
import {
  Check,
  Copy,
  Search,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/sound';
import {
  FriendPresenceInfo,
  FriendRequestRecord,
  FriendshipRecord,
  MultiplayerRoomState,
} from '../game/types';
import { FriendsPanel } from './FriendsPanel';

interface FriendsDrawerModalProps {
  isLinked: boolean;
  myGameId: string;
  friends: FriendshipRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  presenceMap: Record<string, FriendPresenceInfo>;
  currentRoom: MultiplayerRoomState | null;
  friendsError: string | null;
  blockedNames: string[];
  onToggleBlockName: (name: string) => void;
  onLinkGoogle: () => void;
  onSendRequest: (gameId: string) => Promise<{ ok: boolean; message: string }>;
  onAcceptRequest: (req: FriendRequestRecord) => Promise<void>;
  onDeclineRequest: (requestId: string) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
  onRemoveFriend: (pairId: string, name: string) => Promise<void>;
  onInviteFriend: (gameId: string, name: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
  onClose: () => void;
}

export function FriendsDrawerModal({
  isLinked,
  myGameId,
  friends,
  incomingRequests,
  outgoingRequests,
  presenceMap,
  currentRoom,
  friendsError,
  blockedNames,
  onToggleBlockName,
  onLinkGoogle,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onCancelRequest,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
  onClose,
}: FriendsDrawerModalProps) {
  const [section, setSection] = useState<'all' | 'online' | 'add' | 'blocked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFriends = friends.filter((f) => {
    const st = presenceMap[f.friend.gameId]?.status ?? 'offline';
    if (section === 'online' && st === 'offline') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      f.friend.playerName.toLowerCase().includes(q) ||
      f.friend.gameId.includes(q)
    );
  });

  const copyMyId = () => {
    navigator.clipboard?.writeText(myGameId);
    soundEngine.playUiClick();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#070A12] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-4 sm:px-6 py-3 border-b border-slate-800 bg-[#0B0F1A] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-cyan-400" />
          <span className="font-display text-lg font-bold text-white">
            FRIENDS &amp; SQUAD SOCIAL
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={copyMyId}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#131822] border border-slate-700 text-xs font-mono-num text-cyan-300 hover:border-cyan-400"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>My ID: #{myGameId}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Close Friends"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* Left Navigation Column */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0B0E14] p-4 flex lg:flex-col justify-between gap-3">
          <div className="flex lg:flex-col gap-2 overflow-x-auto">
            {(
              [
                ['all', `Game Friends (${friends.length})`],
                ['online', 'Online Now'],
                ['add', `Add / Requests (${incomingRequests.length})`],
                ['blocked', `Muted List (${blockedNames.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSection(id);
                }}
                className={`px-4 py-2.5 rounded-lg text-left text-xs sm:text-sm font-display font-bold whitespace-nowrap transition-colors ${
                  section === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#111723] text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="hidden lg:block bg-[#111723] border border-slate-800 rounded-lg p-3.5 text-xs text-slate-400 space-y-1.5">
            <div className="font-bold text-slate-200 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-cyan-400" />
              Share Your Player ID
            </div>
            <div>Give teammates your 9-digit ID so they can send a live squad invite.</div>
          </div>
        </aside>

        {/* Right Friends Workspace */}
        <section className="lg:col-span-9 p-4 sm:p-6 overflow-y-auto space-y-4">
          {section !== 'blocked' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-300">
                {section === 'online'
                  ? 'Currently Online Friends'
                  : `Game Friends (${filteredFriends.length})`}
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search friend name or 9-digit ID..."
                  className="w-full bg-[#111723] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          )}

          {section === 'blocked' ? (
            <div className="bg-[#131822] border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="font-display text-lg font-bold text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Muted / Blocked Pilots ({blockedNames.length})
              </div>
              {blockedNames.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No pilots are muted. You can mute any player inside an Online lobby.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {blockedNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onToggleBlockName(name)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-slate-700 text-xs text-slate-200 hover:border-red-500/60"
                    >
                      {name} · Unmute
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <FriendsPanel
              isLinked={isLinked}
              myGameId={myGameId}
              friends={filteredFriends}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              presenceMap={presenceMap}
              currentRoom={currentRoom}
              friendsError={friendsError}
              onLinkGoogle={onLinkGoogle}
              onSendRequest={onSendRequest}
              onAcceptRequest={onAcceptRequest}
              onDeclineRequest={onDeclineRequest}
              onCancelRequest={onCancelRequest}
              onRemoveFriend={onRemoveFriend}
              onInviteFriend={onInviteFriend}
              onJoinFriendRoom={onJoinFriendRoom}
            />
          )}
        </section>
      </div>
    </div>
  );
}
