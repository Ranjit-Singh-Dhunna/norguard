import type { FriendEntry, GameInvite, SocialProvider, SocialSnapshot, UserProfile } from './types';

interface LocalFriendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
}

interface LocalDb {
  accounts: UserProfile[];
  friendships: LocalFriendship[];
  invites: GameInvite[];
}

const DB_KEY = 'norguard_local_social_db_v2';
const SESSION_KEY = 'norguard_local_social_user_v2';
const CHANNEL_NAME = 'norguard_local_social_bc_v2';
const AVATAR_PALETTE = ['#1c6e80', '#2a7a4f', '#b8770e', '#9c3642', '#4c5b8c', '#6b5344'];

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length]!;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/**
 * Local preview fallback (used ONLY when VITE_SUPABASE_URL is not configured).
 * Syncs across browser tabs via BroadcastChannel + localStorage with mock OTP 123456.
 */
export function createLocalSocialProvider(): SocialProvider {
  const listeners = new Set<() => void>();
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  const notify = (broadcast = true) => {
    listeners.forEach((fn) => fn());
    if (broadcast) bc?.postMessage({ type: 'SYNC' });
  };

  if (bc) bc.onmessage = () => notify(false);

  const readDb = (): LocalDb => {
    try {
      const raw = window.localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw) as LocalDb;
    } catch {
      // ignore
    }
    return { accounts: [], friendships: [], invites: [] };
  };

  const writeDb = (db: LocalDb) => {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  };

  const readUid = (): string | null => window.sessionStorage.getItem(SESSION_KEY);

  const getSnapshot = async (): Promise<SocialSnapshot> => {
    const db = readDb();
    const uid = readUid();
    const me = uid ? db.accounts.find((a) => a.id === uid) ?? null : null;
    if (!me) {
      return {
        mode: 'local',
        user: null,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        incomingInvites: [],
        outgoingInvites: [],
      };
    }
    const friends: FriendEntry[] = [];
    const incomingRequests: FriendEntry[] = [];
    const outgoingRequests: FriendEntry[] = [];
    for (const f of db.friendships) {
      if (f.requesterId !== me.id && f.addresseeId !== me.id) continue;
      const isOutgoing = f.requesterId === me.id;
      const peer = db.accounts.find((a) => a.id === (isOutgoing ? f.addresseeId : f.requesterId));
      if (!peer) continue;
      const entry: FriendEntry = {
        friendshipId: f.id,
        user: peer,
        status: f.status,
        direction: isOutgoing ? 'outgoing' : 'incoming',
      };
      if (f.status === 'accepted') friends.push(entry);
      else if (isOutgoing) outgoingRequests.push(entry);
      else incomingRequests.push(entry);
    }
    return {
      mode: 'local',
      user: me,
      friends,
      incomingRequests,
      outgoingRequests,
      incomingInvites: db.invites.filter((i) => i.recipientId === me.id && i.status === 'pending'),
      outgoingInvites: db.invites.filter((i) => i.senderId === me.id && i.status === 'pending'),
    };
  };

  return {
    mode: 'local',
    getSnapshot,
    consumeAuthFeedback() {
      return null;
    },
    async sendSignInLink(email) {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
      const db = readDb();
      let acc = db.accounts.find((a) => a.email === cleanEmail);
      if (!acc) {
        acc = {
          id: makeId(),
          email: cleanEmail,
          displayName: cleanEmail.split('@')[0]!,
          avatarColor: pickColor(cleanEmail),
          needsNameSetup: true,
        };
        db.accounts.push(acc);
        writeDb(db);
      }
      window.sessionStorage.setItem(SESSION_KEY, acc.id);
      notify();
      return { message: 'Signed in!' };
    },
    async updateDisplayName(name) {
      const cleanName = name.trim().slice(0, 28);
      if (!cleanName) throw new Error('Enter a Viking name.');
      const db = readDb();
      const acc = db.accounts.find((a) => a.id === readUid());
      if (!acc) throw new Error('Sign in first.');
      acc.displayName = cleanName;
      acc.needsNameSetup = false;
      writeDb(db);
      notify();
    },
    async signOut() {
      window.sessionStorage.removeItem(SESSION_KEY);
      notify();
    },
    async addFriendByEmail(query) {
      const db = readDb();
      const me = db.accounts.find((a) => a.id === readUid());
      if (!me) throw new Error('Sign in first.');
      const raw = query.trim();
      if (!raw) throw new Error('Enter a friend’s name or email.');
      let target: UserProfile | undefined;
      if (raw.includes('@')) {
        const cleanEmail = raw.toLowerCase();
        if (cleanEmail === me.email) throw new Error('You cannot add yourself.');
        target = db.accounts.find((a) => a.email === cleanEmail);
        if (!target) throw new Error('No player found with that email yet. Ask them to sign in once!');
      } else {
        const matches = db.accounts.filter(
          (a) => a.id !== me.id && a.displayName.toLowerCase() === raw.toLowerCase(),
        );
        if (matches.length === 0) throw new Error('No player found with that name. Try their email instead.');
        if (matches.length > 1) throw new Error('Multiple players share that name — enter their email instead.');
        target = matches[0];
      }
      if (!target) throw new Error('Player not found.');
      const existing = db.friendships.find(
        (f) =>
          (f.requesterId === me.id && f.addresseeId === target.id) ||
          (f.requesterId === target.id && f.addresseeId === me.id),
      );
      if (existing) {
        if (existing.status === 'accepted') throw new Error(`You and ${target.displayName} are already friends!`);
        if (existing.requesterId === me.id) throw new Error('Friend request already sent (pending).');
        existing.status = 'accepted';
        writeDb(db);
        notify();
        return { message: `Accepted ${target.displayName}'s request — you're now friends!` };
      }
      db.friendships.push({
        id: makeId(),
        requesterId: me.id,
        addresseeId: target.id,
        status: 'pending',
      });
      writeDb(db);
      notify();
      return { message: `Friend request sent to ${target.displayName}!` };
    },
    async respondFriendRequest(friendshipId, accept) {
      const db = readDb();
      const idx = db.friendships.findIndex((f) => f.id === friendshipId);
      if (idx < 0) return;
      if (accept) db.friendships[idx]!.status = 'accepted';
      else db.friendships.splice(idx, 1);
      writeDb(db);
      notify();
    },
    async removeFriend(friendshipId) {
      const db = readDb();
      db.friendships = db.friendships.filter((f) => f.id !== friendshipId);
      writeDb(db);
      notify();
    },
    async sendGameInvite(recipientId, roomCode) {
      const db = readDb();
      const me = db.accounts.find((a) => a.id === readUid());
      if (!me) throw new Error('Sign in first.');
      const code = roomCode.trim().toUpperCase();
      if (db.invites.some((i) => i.senderId === me.id && i.recipientId === recipientId && i.roomCode === code && i.status === 'pending')) {
        notify();
        return;
      }
      db.invites.unshift({
        id: makeId(),
        roomCode: code,
        senderId: me.id,
        senderName: me.displayName,
        recipientId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      writeDb(db);
      notify();
    },
    async respondGameInvite(inviteId, status) {
      const db = readDb();
      const inv = db.invites.find((i) => i.id === inviteId);
      if (inv) inv.status = status;
      writeDb(db);
      notify();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
  };
}
