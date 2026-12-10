// Payload-First Security TDD verification matrix for Bot Arena Firestore Rules.
// Validates schema bounds, immutable gameId, and the one-time name customization invariant.

export interface DirtyPayloadCase {
  id: number;
  name: string;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  check: () => boolean;
}

const NAME_REGEX = /^[a-zA-Z0-9 _-]+$/;
const GAME_ID_REGEX = /^[0-9]{9}$/;

export function canAcceptProfileUpdate(
  existing: { uid: string; gameId: string; playerName: string; nameCustomized: boolean },
  incoming: { uid: string; gameId: string; playerName: string; nameCustomized: boolean; extraKey?: boolean },
  actorUid: string
): boolean {
  if (!actorUid || actorUid !== existing.uid || incoming.uid !== existing.uid) return false;
  if (incoming.extraKey) return false;
  if (!GAME_ID_REGEX.test(incoming.gameId) || incoming.gameId !== existing.gameId) return false;
  if (incoming.playerName.length < 2 || incoming.playerName.length > 20 || !NAME_REGEX.test(incoming.playerName)) {
    return false;
  }
  if (existing.nameCustomized && (!incoming.nameCustomized || incoming.playerName !== existing.playerName)) {
    return false;
  }
  return true;
}

export const DIRTY_DOZEN_TESTS: DirtyPayloadCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile update denied',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false },
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false },
      ''
    ),
  },
  {
    id: 2,
    name: 'Cross-user write denied',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false },
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false },
      'u2'
    ),
  },
  {
    id: 3,
    name: 'Second name customization denied once locked',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Saurabh', nameCustomized: true },
      { uid: 'u1', gameId: '123456789', playerName: 'OtherName', nameCustomized: true },
      'u1'
    ),
  },
  {
    id: 4,
    name: 'Resetting nameCustomized flag denied',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Saurabh', nameCustomized: true },
      { uid: 'u1', gameId: '123456789', playerName: 'Saurabh', nameCustomized: false },
      'u1'
    ),
  },
  {
    id: 5,
    name: 'Mutating immutable 9-digit gameId denied',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Saurabh', nameCustomized: true },
      { uid: 'u1', gameId: '999999999', playerName: 'Saurabh', nameCustomized: true },
      'u1'
    ),
  },
  {
    id: 6,
    name: 'Shadow extra key denied',
    expected: 'PERMISSION_DENIED',
    check: () => !canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false },
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot1', nameCustomized: false, extraKey: true },
      'u1'
    ),
  },
  {
    id: 7,
    name: 'One-time name lock allowed when transitioning false -> true',
    expected: 'ALLOWED',
    check: () => canAcceptProfileUpdate(
      { uid: 'u1', gameId: '123456789', playerName: 'Pilot-101', nameCustomized: false },
      { uid: 'u1', gameId: '123456789', playerName: 'ApexKing', nameCustomized: true },
      'u1'
    ),
  },
];
