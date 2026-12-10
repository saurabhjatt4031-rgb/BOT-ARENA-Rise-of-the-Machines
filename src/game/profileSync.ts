import {
  GoogleAuthProvider,
  User,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  createDefaultSpecificGameIds,
  createInitialProgression,
  generatePlayerGameId,
  isValidGameIdFormat,
  sanitizeBio,
  sanitizeCallsign,
  sanitizeRegion,
  sanitizeSpecificId,
} from './progression';
import {
  FriendRequestRecord,
  FriendSnapshot,
  FriendshipRecord,
  PlayerProgression,
  RobotClassId,
  SpecificGameIds,
} from './types';

export interface PublicPlayerProfileCard {
  gameId: string;
  ownerUid: string;
  playerName: string;
  nameCustomized: boolean;
  bio: string;
  region: string;
  selectedClass: RobotClassId;
  level: number;
  mmr: number;
  totalWins: number;
  totalKills: number;
  totalMatches: number;
  specificGameIds: SpecificGameIds;
  updatedAt?: string;
}

function clampInt(val: unknown, min = 0, max = 2_000_000_000): number {
  const n = Math.round(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}

function formatTs(ts: unknown): string | undefined {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return undefined;
}

function buildSanitizedSpecificIds(gameId: string, raw?: Partial<SpecificGameIds>): SpecificGameIds {
  const def = createDefaultSpecificGameIds(gameId);
  return {
    tdmId: sanitizeSpecificId(raw?.tdmId ?? def.tdmId) || def.tdmId,
    royaleId: sanitizeSpecificId(raw?.royaleId ?? def.royaleId) || def.royaleId,
    competitiveId: sanitizeSpecificId(raw?.competitiveId ?? ''),
    externalId: sanitizeSpecificId(raw?.externalId ?? ''),
    squadTag: sanitizeSpecificId(raw?.squadTag ?? def.squadTag) || def.squadTag,
  };
}

function buildPrivatePayload(
  uid: string,
  email: string | null,
  providers: string[],
  prog: PlayerProgression,
  existingCreatedAt?: unknown
) {
  const gameId = isValidGameIdFormat(prog.gameId) ? prog.gameId : generatePlayerGameId();
  const specificGameIds = buildSanitizedSpecificIds(gameId, prog.specificGameIds);
  const safeProviders = providers
    .filter((p) => typeof p === 'string' && p.length > 0)
    .slice(0, 4);

  const payload: Record<string, unknown> = {
    uid,
    gameId,
    playerName: sanitizeCallsign(prog.playerName),
    nameCustomized: Boolean(prog.nameCustomized),
    bio: sanitizeBio(prog.profileBio),
    region: sanitizeRegion(prog.profileRegion),
    favoriteMode: String(prog.favoriteMode || '4v4')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || '4v4',
    specificGameIds,
    linkedProviders: safeProviders.length ? safeProviders : ['google.com'],
    stats: {
      level: clampInt(prog.level, 1, 9999),
      xp: clampInt(prog.xp, 0),
      coins: clampInt(prog.coins, 0),
      mmr: clampInt(prog.mmr, 0),
      seasonXp: clampInt(prog.seasonXp, 0),
      totalWins: clampInt(prog.totalWins, 0),
      totalKills: clampInt(prog.totalKills, 0),
      totalMatches: clampInt(prog.totalMatches, 0),
      totalDamage: clampInt(prog.totalDamage, 0),
      totalDestroyedObjects: clampInt(prog.totalDestroyedObjects, 0),
      loginStreak: clampInt(prog.loginStreak, 0),
    },
    progressionData: {
      selectedClass: prog.selectedClass,
      claimedPassTiers: prog.claimedPassTiers.slice(0, 32),
      lastDailyClaimDate: prog.lastDailyClaimDate
        ? String(prog.lastDailyClaimDate).slice(0, 16)
        : null,
      unlockedPaints: prog.unlockedPaints.slice(0, 32),
      unlockedWeaponSkins: prog.unlockedWeaponSkins.slice(0, 32),
      unlockedEmotes: prog.unlockedEmotes.slice(0, 32),
      missions: prog.missions.slice(0, 32),
      achievements: prog.achievements.slice(0, 32),
      customization: prog.customization,
      destructiblePartsEnabled: Boolean(prog.destructiblePartsEnabled),
      graphicsQuality: prog.graphicsQuality,
      soundVolume: Math.max(0, Math.min(1, Number(prog.soundVolume) || 0)),
      muted: Boolean(prog.muted),
      privacy: prog.privacy,
    },
    createdAt: existingCreatedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (email && email.trim().length > 0) {
    payload.email = email.trim().slice(0, 120);
  }

  return { gameId, specificGameIds, payload };
}

function buildPublicPayload(uid: string, gameId: string, prog: PlayerProgression) {
  return {
    gameId,
    ownerUid: uid,
    playerName: sanitizeCallsign(prog.playerName),
    nameCustomized: Boolean(prog.nameCustomized),
    bio: sanitizeBio(prog.profileBio),
    region: sanitizeRegion(prog.profileRegion),
    selectedClass: prog.selectedClass,
    level: clampInt(prog.level, 1, 9999),
    mmr: clampInt(prog.mmr, 0),
    totalWins: clampInt(prog.totalWins, 0),
    totalKills: clampInt(prog.totalKills, 0),
    totalMatches: clampInt(prog.totalMatches, 0),
    specificGameIds: buildSanitizedSpecificIds(gameId, prog.specificGameIds),
    updatedAt: serverTimestamp(),
  };
}

export async function signInWithGoogleProfile(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutGoogleProfile(): Promise<void> {
  await signOut(auth);
}

export async function fetchCloudProfile(
  uid: string,
  baseLocal: PlayerProgression
): Promise<PlayerProgression | null> {
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const stats = (data.stats || {}) as Record<string, unknown>;
    const pData = (data.progressionData || {}) as Record<string, unknown>;
    const fallback = createInitialProgression();
    const gameId = isValidGameIdFormat(String(data.gameId || ''))
      ? String(data.gameId)
      : fallback.gameId;

    return {
      ...baseLocal,
      gameId,
      playerName: sanitizeCallsign(String(data.playerName || baseLocal.playerName)),
      nameCustomized: Boolean(data.nameCustomized),
      nameCustomizedAt: formatTs(data.updatedAt) ?? baseLocal.nameCustomizedAt,
      profileBio: sanitizeBio(String(data.bio ?? baseLocal.profileBio)),
      profileRegion: sanitizeRegion(String(data.region ?? baseLocal.profileRegion)),
      favoriteMode: (data.favoriteMode as PlayerProgression['favoriteMode']) || baseLocal.favoriteMode,
      specificGameIds: buildSanitizedSpecificIds(
        gameId,
        (data.specificGameIds as Partial<SpecificGameIds>) || {}
      ),
      linkedAccountUid: uid,
      linkedAccountEmail: typeof data.email === 'string' ? data.email : auth.currentUser?.email ?? null,
      linkedProviders: Array.isArray(data.linkedProviders)
        ? (data.linkedProviders as string[]).slice(0, 4)
        : ['google.com'],
      lastCloudSyncAt: new Date().toISOString(),
      level: clampInt(stats.level ?? baseLocal.level, 1, 9999),
      xp: clampInt(stats.xp ?? baseLocal.xp, 0),
      coins: clampInt(stats.coins ?? baseLocal.coins, 0),
      mmr: clampInt(stats.mmr ?? baseLocal.mmr, 0),
      seasonXp: clampInt(stats.seasonXp ?? baseLocal.seasonXp, 0),
      totalWins: clampInt(stats.totalWins ?? baseLocal.totalWins, 0),
      totalKills: clampInt(stats.totalKills ?? baseLocal.totalKills, 0),
      totalMatches: clampInt(stats.totalMatches ?? baseLocal.totalMatches, 0),
      totalDamage: clampInt(stats.totalDamage ?? baseLocal.totalDamage, 0),
      totalDestroyedObjects: clampInt(
        stats.totalDestroyedObjects ?? baseLocal.totalDestroyedObjects,
        0
      ),
      loginStreak: clampInt(stats.loginStreak ?? baseLocal.loginStreak, 0),
      selectedClass: (pData.selectedClass as RobotClassId) || baseLocal.selectedClass,
      claimedPassTiers: Array.isArray(pData.claimedPassTiers)
        ? (pData.claimedPassTiers as number[])
        : baseLocal.claimedPassTiers,
      lastDailyClaimDate:
        typeof pData.lastDailyClaimDate === 'string' ? pData.lastDailyClaimDate : null,
      unlockedPaints: Array.isArray(pData.unlockedPaints)
        ? (pData.unlockedPaints as PlayerProgression['unlockedPaints'])
        : baseLocal.unlockedPaints,
      unlockedWeaponSkins: Array.isArray(pData.unlockedWeaponSkins)
        ? (pData.unlockedWeaponSkins as PlayerProgression['unlockedWeaponSkins'])
        : baseLocal.unlockedWeaponSkins,
      unlockedEmotes: Array.isArray(pData.unlockedEmotes)
        ? (pData.unlockedEmotes as PlayerProgression['unlockedEmotes'])
        : baseLocal.unlockedEmotes,
      missions: Array.isArray(pData.missions)
        ? (pData.missions as PlayerProgression['missions'])
        : baseLocal.missions,
      achievements: Array.isArray(pData.achievements)
        ? (pData.achievements as PlayerProgression['achievements'])
        : baseLocal.achievements,
      customization:
        (pData.customization as PlayerProgression['customization']) || baseLocal.customization,
      destructiblePartsEnabled:
        typeof pData.destructiblePartsEnabled === 'boolean'
          ? pData.destructiblePartsEnabled
          : baseLocal.destructiblePartsEnabled,
      graphicsQuality:
        (pData.graphicsQuality as PlayerProgression['graphicsQuality']) || baseLocal.graphicsQuality,
      soundVolume:
        typeof pData.soundVolume === 'number' ? pData.soundVolume : baseLocal.soundVolume,
      muted: typeof pData.muted === 'boolean' ? pData.muted : baseLocal.muted,
      privacy: (pData.privacy as PlayerProgression['privacy']) || baseLocal.privacy,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncProfileToCloud(
  user: User,
  prog: PlayerProgression
): Promise<PlayerProgression> {
  const uid = user.uid;
  const profileRef = doc(db, 'profiles', uid);
  const path = `profiles/${uid}`;

  let existingCreatedAt: unknown;
  let canonicalGameId = isValidGameIdFormat(prog.gameId)
    ? prog.gameId
    : generatePlayerGameId();
  let effectiveProg = { ...prog };

  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      existingCreatedAt = existingData.createdAt;
      if (isValidGameIdFormat(String(existingData.gameId || ''))) {
        canonicalGameId = String(existingData.gameId);
      }
      if (existingData.nameCustomized === true) {
        effectiveProg = {
          ...effectiveProg,
          playerName: sanitizeCallsign(String(existingData.playerName || effectiveProg.playerName)),
          nameCustomized: true,
        };
      }
    } else {
      // Ensure random 9-digit ID does not collide with another user's public card
      for (let attempt = 0; attempt < 4; attempt++) {
        const pubSnap = await getDoc(doc(db, 'publicProfiles', canonicalGameId));
        if (!pubSnap.exists() || pubSnap.data()?.ownerUid === uid) break;
        canonicalGameId = generatePlayerGameId();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  effectiveProg.gameId = canonicalGameId;
  const providers = user.providerData
    ?.map((p) => p.providerId)
    .filter((p): p is string => Boolean(p)) || ['google.com'];

  const { specificGameIds, payload } = buildPrivatePayload(
    uid,
    user.email ?? null,
    providers,
    effectiveProg,
    existingCreatedAt
  );
  const publicPayload = buildPublicPayload(uid, canonicalGameId, effectiveProg);
  const publicRef = doc(db, 'publicProfiles', canonicalGameId);

  try {
    const batch = writeBatch(db);
    batch.set(profileRef, payload);
    batch.set(publicRef, publicPayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    ...effectiveProg,
    gameId: canonicalGameId,
    specificGameIds,
    linkedAccountUid: uid,
    linkedAccountEmail: user.email ?? null,
    linkedProviders: providers,
    lastCloudSyncAt: new Date().toISOString(),
  };
}

export async function lookupPublicProfileByGameId(
  rawGameId: string
): Promise<PublicPlayerProfileCard | null> {
  const cleanId = String(rawGameId || '').replace(/[^0-9]/g, '');
  if (!isValidGameIdFormat(cleanId)) {
    throw new Error('Enter a valid 9-digit Player ID.');
  }
  const path = `publicProfiles/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', cleanId));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      gameId: String(d.gameId || cleanId),
      ownerUid: String(d.ownerUid || ''),
      playerName: sanitizeCallsign(String(d.playerName || 'Pilot')),
      nameCustomized: Boolean(d.nameCustomized),
      bio: sanitizeBio(String(d.bio || '')),
      region: sanitizeRegion(String(d.region || 'Global')),
      selectedClass: (d.selectedClass as RobotClassId) || 'blaze',
      level: clampInt(d.level ?? 1, 1),
      mmr: clampInt(d.mmr ?? 1000, 0),
      totalWins: clampInt(d.totalWins ?? 0, 0),
      totalKills: clampInt(d.totalKills ?? 0, 0),
      totalMatches: clampInt(d.totalMatches ?? 0, 0),
      specificGameIds: buildSanitizedSpecificIds(
        cleanId,
        (d.specificGameIds as Partial<SpecificGameIds>) || {}
      ),
      updatedAt: formatTs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function getCanonicalFriendPairId(uid1: string, uid2: string): {
  pairId: string;
  users: [string, string];
} {
  const sorted = [uid1, uid2].sort() as [string, string];
  return {
    pairId: `${sorted[0]}__${sorted[1]}`,
    users: sorted,
  };
}

function normalizeFriendClass(raw: unknown): RobotClassId {
  const v = String(raw || 'blaze');
  if (v === 'shadow' || v === 'titan' || v === 'blaze' || v === 'medic') return v;
  return 'blaze';
}

function buildOwnFriendSnapshot(uid: string, prog: PlayerProgression): FriendSnapshot {
  const gameId = isValidGameIdFormat(prog.gameId) ? prog.gameId : '100000000';
  return {
    uid,
    gameId,
    playerName: sanitizeCallsign(prog.playerName),
    level: clampInt(prog.level, 1, 9999),
    mmr: clampInt(prog.mmr, 0),
    selectedClass: normalizeFriendClass(prog.selectedClass),
    region: sanitizeRegion(prog.profileRegion),
  };
}

export async function sendFriendRequestByGameId(
  user: User,
  myProg: PlayerProgression,
  rawTargetGameId: string
): Promise<PublicPlayerProfileCard> {
  const cleanId = String(rawTargetGameId || '').replace(/[^0-9]/g, '');
  if (!isValidGameIdFormat(cleanId)) {
    throw new Error('Enter a valid 9-digit Player ID.');
  }
  if (cleanId === myProg.gameId) {
    throw new Error('You cannot add your own Player ID as a friend.');
  }

  const target = await lookupPublicProfileByGameId(cleanId);
  if (!target) {
    throw new Error(`No synced player profile found for ID #${cleanId}.`);
  }
  if (!target.ownerUid || target.ownerUid === user.uid) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  const { pairId } = getCanonicalFriendPairId(user.uid, target.ownerUid);
  const existingFriendship = await getDoc(doc(db, 'friendships', pairId));
  if (existingFriendship.exists()) {
    throw new Error(`${target.playerName} is already on your friends list.`);
  }

  const reverseReqId = `${target.ownerUid}__${user.uid}`;
  const reverseSnap = await getDoc(doc(db, 'friendRequests', reverseReqId));
  if (reverseSnap.exists() && reverseSnap.data()?.status === 'pending') {
    throw new Error(`${target.playerName} already sent you a friend request! Accept it under Incoming Requests.`);
  }

  const requestId = `${user.uid}__${target.ownerUid}`;
  const reqRef = doc(db, 'friendRequests', requestId);
  const existingReq = await getDoc(reqRef);
  if (existingReq.exists()) {
    const st = existingReq.data()?.status;
    if (st === 'pending') {
      throw new Error(`Friend request already sent to ${target.playerName}.`);
    }
    await deleteDoc(reqRef);
  }

  const payload = {
    requestId,
    fromUid: user.uid,
    fromGameId: myProg.gameId,
    fromName: sanitizeCallsign(myProg.playerName),
    fromLevel: clampInt(myProg.level, 1, 9999),
    fromMmr: clampInt(myProg.mmr, 0),
    fromClass: normalizeFriendClass(myProg.selectedClass),
    fromRegion: sanitizeRegion(myProg.profileRegion),
    toUid: target.ownerUid,
    toGameId: target.gameId,
    toName: sanitizeCallsign(target.playerName),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(reqRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendRequests/${requestId}`);
  }

  return target;
}

export async function acceptFriendRequest(
  user: User,
  myProg: PlayerProgression,
  req: FriendRequestRecord
): Promise<void> {
  const { pairId, users } = getCanonicalFriendPairId(req.fromUid, user.uid);
  const mySnap = buildOwnFriendSnapshot(user.uid, myProg);
  const friendSnap: FriendSnapshot = {
    uid: req.fromUid,
    gameId: req.fromGameId,
    playerName: sanitizeCallsign(req.fromName),
    level: clampInt(req.fromLevel, 1, 9999),
    mmr: clampInt(req.fromMmr, 0),
    selectedClass: normalizeFriendClass(req.fromClass),
    region: sanitizeRegion(req.fromRegion),
  };

  const userA = users[0] === user.uid ? mySnap : friendSnap;
  const userB = users[1] === user.uid ? mySnap : friendSnap;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friendRequests', req.requestId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'friendships', pairId), {
      pairId,
      users,
      userA,
      userB,
      requestId: req.requestId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToFriendsAndRequests(
  uid: string,
  callbacks: {
    onIncoming: (list: FriendRequestRecord[]) => void;
    onOutgoing: (list: FriendRequestRecord[]) => void;
    onFriends: (list: FriendshipRecord[]) => void;
    onError: (msg: string) => void;
  }
): () => void {
  const parseReq = (d: Record<string, unknown>): FriendRequestRecord => ({
    requestId: String(d.requestId || ''),
    fromUid: String(d.fromUid || ''),
    fromGameId: String(d.fromGameId || ''),
    fromName: sanitizeCallsign(String(d.fromName || 'Pilot')),
    fromLevel: clampInt(d.fromLevel ?? 1, 1, 9999),
    fromMmr: clampInt(d.fromMmr ?? 1000, 0),
    fromClass: normalizeFriendClass(d.fromClass),
    fromRegion: sanitizeRegion(String(d.fromRegion || 'Global')),
    toUid: String(d.toUid || ''),
    toGameId: String(d.toGameId || ''),
    toName: sanitizeCallsign(String(d.toName || 'Pilot')),
    status: (d.status as FriendRequestRecord['status']) || 'pending',
    createdAt: formatTs(d.createdAt),
    updatedAt: formatTs(d.updatedAt),
  });

  const qIncoming = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(30)
  );
  const qOutgoing = query(
    collection(db, 'friendRequests'),
    where('fromUid', '==', uid),
    where('status', '==', 'pending'),
    limit(30)
  );
  const qFriends = query(
    collection(db, 'friendships'),
    where('users', 'array-contains', uid),
    limit(50)
  );

  const reportError = (err: unknown, path: string) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      callbacks.onError(wrapped instanceof Error ? wrapped.message : 'Unable to load friends.');
    }
  };

  const unsubIncoming = onSnapshot(
    qIncoming,
    (snap) => {
      callbacks.onIncoming(
        snap.docs.map((docSnap) => parseReq(docSnap.data() as Record<string, unknown>))
      );
    },
    (err) => reportError(err, 'friendRequests/incoming')
  );

  const unsubOutgoing = onSnapshot(
    qOutgoing,
    (snap) => {
      callbacks.onOutgoing(
        snap.docs.map((docSnap) => parseReq(docSnap.data() as Record<string, unknown>))
      );
    },
    (err) => reportError(err, 'friendRequests/outgoing')
  );

  const unsubFriends = onSnapshot(
    qFriends,
    (snap) => {
      const list: FriendshipRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const users = (Array.isArray(d.users) ? d.users : ['', '']) as [string, string];
        const rawA = (d.userA || {}) as Record<string, unknown>;
        const rawB = (d.userB || {}) as Record<string, unknown>;
        const rawOther = users[0] === uid ? rawB : rawA;
        return {
          pairId: String(d.pairId || docSnap.id),
          users,
          friend: {
            uid: String(rawOther.uid || ''),
            gameId: String(rawOther.gameId || ''),
            playerName: sanitizeCallsign(String(rawOther.playerName || 'Pilot')),
            level: clampInt(rawOther.level ?? 1, 1, 9999),
            mmr: clampInt(rawOther.mmr ?? 1000, 0),
            selectedClass: normalizeFriendClass(rawOther.selectedClass),
            region: sanitizeRegion(String(rawOther.region || 'Global')),
          },
          requestId: String(d.requestId || ''),
          createdAt: formatTs(d.createdAt),
          updatedAt: formatTs(d.updatedAt),
        };
      });
      callbacks.onFriends(list);
    },
    (err) => reportError(err, 'friendships')
  );

  return () => {
    unsubIncoming();
    unsubOutgoing();
    unsubFriends();
  };
}
