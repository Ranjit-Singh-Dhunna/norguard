import type { FriendEntry, GameInvite, SocialProvider, SocialSnapshot, UserProfile } from './types';

interface LocalAccount extends UserProfile {
  passwordHash: string;
}

interface LocalFriendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
}

interface LocalDb {
  accounts: LocalAccount[];
  friendships: LocalFriendship[];
  invites: GameInvite[];
}

const DB_KEY = 'norguard_local_social_db_v1';
const SESSION_KEY = 'norguard_local_social_user_v1';
const CHANNEL_NAME = 'norguard_local_social_bc';
const AVATAR_PALETTE = ['#1c6e80', '#2a7a4f', '#b8770e', '#9c3642', '#4c5b8c', '#6b5344'];

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length]!;
}

function simpleHash(pw: string): string {
  let h = 2166136261;
  for (let i = 0; i < pw.length; i++) {
    h ^= pw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `loc_${(h >>> 0).toString(16)}`;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/**
 * Local preview fallback (used ONLY when VITE_SUPABASE_URL is not configured yet).
 * Syncs across browser tabs via BroadcastChannel + localStorage.
 */
export function createLocalSocialProvider(): SocialProvider {
  const listeners = new Set<() => void>();
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  const notify = (broadcast = true) => {
    listeners.forEach((fn) => fn());
    if (broadcast) bc?.postMessage({ type: 'SYNC' });
  };

  if (bc) {
    bc.onmessage = () => notify(false);
  }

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

  const readUid = (): string | null => {
    // sessionStorage is per-tab so 2 tabs can log in as 2 different friends
    return window.sessionStorage.getItem(SESSION_KEY);
  };

  const toProfile = (a: LocalAccount): UserProfile => ({
    id: a.id,
    email: a.email,
    displayName: a.displayName,
    avatarColor: a.avatarColor,
  });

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
        user: toProfile(peer),
        status: f.status,
        direction: isOutgoing ? 'outgoing' : 'incoming',
      };
      if (f.status === 'accepted') friends.push(entry);
      else if (isOutgoing) outgoingRequests.push(entry);
      else incomingRequests.push(entry);
    }
    const incomingInvites = db.invites.filter((i) => i.recipientId === me.id && i.status === 'pending');
    const outgoingInvites = db.invites.filter((i) => i.senderId === me.id && i.status === 'pending');
    return {
      mode: 'local',
      user: toProfile(me),
      friends,
      incomingRequests,
      outgoingRequests,
      incomingInvites,
      outgoingInvites,
    };
  };

  return {
    mode: 'local',
    getSnapshot,
    consumeAuthFeedback() {
      return null;
    },
    async signUpWithEmail(email, password, displayName) {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
      if (password.length < 6) throw new Error('Password must be at least 6 characters.');
      const db = readDb();
      if (db.accounts.some((a) => a.email === cleanEmail)) {
        throw new Error('An account with that email already exists. Switch to Sign In.');
      }
      const account: LocalAccount = {
        id: makeId(),
        email: cleanEmail,
        displayName: displayName.trim() || cleanEmail.split('@')[0]!,
        avatarColor: pickColor(cleanEmail),
        passwordHash: simpleHash(password),
      };
      db.accounts.push(account);
      writeDb(db);
      window.sessionStorage.setItem(SESSION_KEY, account.id);
      notify();
      return {};
    },
    async signInWithEmail(email, password) {
      const cleanEmail = email.trim().toLowerCase();
      const db = readDb();
      const acc = db.accounts.find((a) => a.email === cleanEmail);
      if (!acc || acc.passwordHash !== simpleHash(password)) {
        throw new Error('Invalid email or password.');
      }
      window.sessionStorage.setItem(SESSION_KEY, acc.id);
      notify();
    },
    async sendMagicLink() {
      return { message: 'Email login links require Supabase configuration.' };
    },
    async resendConfirmation() {
      return { message: 'Local preview accounts do not require email confirmation.' };
    },
    async sendPasswordReset() {
      return { message: 'Password resets require Supabase configuration.' };
    },
    async updatePassword(newPassword) {
      const db = readDb();
      const uid = readUid();
      const acc = db.accounts.find((a) => a.id === uid);
      if (!acc) throw new Error('Sign in first.');
      if (newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
      acc.passwordHash = simpleHash(newPassword);
      writeDb(db);
      return { message: 'Password updated!' };
    },
    async signOut() {
      window.sessionStorage.removeItem(SESSION_KEY);
      notify();
    },
    async addFriendByEmail(email) {
      const db = readDb();
      const uid = readUid();
      const me = db.accounts.find((a) => a.id === uid);
      if (!me) throw new Error('Sign in first.');
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Enter a valid email address.');
      if (cleanEmail === me.email) throw new Error('You cannot add yourself.');
      const target = db.accounts.find((a) => a.email === cleanEmail);
      if (!target) {
        throw new Error('No account found with that email yet. Ask them to sign up once!');
      }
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
      const uid = readUid();
      const me = db.accounts.find((a) => a.id === uid);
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
