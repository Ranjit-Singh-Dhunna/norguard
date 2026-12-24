import type { FriendEntry, GameInvite, SocialProvider, SocialSnapshot, UserProfile } from './types';

interface StoredSession {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix seconds
  user: { id: string; email?: string; user_metadata?: { display_name?: string } };
}

const SESSION_KEY = 'norguard_supabase_session';
const AVATAR_PALETTE = ['#1c6e80', '#2a7a4f', '#b8770e', '#9c3642', '#4c5b8c', '#6b5344'];

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length]!;
}

/**
 * Zero-dependency, production-grade Supabase Auth + PostgREST client.
 * Scales seamlessly on Supabase's free tier (50,000 MAUs, Postgres + RLS).
 */
export function createSupabaseSocialProvider(supabaseUrl: string, anonKey: string): SocialProvider {
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  let pollTimer: number | null = null;

  const readSession = (): StoredSession | null => {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredSession;
    } catch {
      return null;
    }
  };

  const writeSession = (s: StoredSession | null) => {
    try {
      if (!s) window.localStorage.removeItem(SESSION_KEY);
      else window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch {
      // ignore storage errors
    }
  };

  const saveAuthResponse = (data: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: StoredSession['user'];
  }): StoredSession | null => {
    if (!data.access_token || !data.refresh_token || !data.user) return null;
    const session: StoredSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600) - 30,
      user: data.user,
    };
    writeSession(session);
    return session;
  };

  const parseMagicLinkHash = () => {
    if (typeof window === 'undefined' || !window.location.hash.includes('access_token=')) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const expiresIn = Number(params.get('expires_in') ?? '3600');
    if (accessToken && refreshToken) {
      fetch(`${baseUrl}/auth/v1/user`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((user) => {
          if (user?.id) {
            saveAuthResponse({ access_token: accessToken, refresh_token: refreshToken, expires_in: expiresIn, user });
            window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
            notify();
          }
        })
        .catch(() => {});
    }
  };

  parseMagicLinkHash();

  const getValidSession = async (): Promise<StoredSession | null> => {
    const s = readSession();
    if (!s) return null;
    if (s.expires_at > Math.floor(Date.now() / 1000)) return s;
    // Silently refresh expired access token
    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!res.ok) {
      writeSession(null);
      return null;
    }
    const refreshed = await res.json();
    return saveAuthResponse(refreshed);
  };

  const restFetch = async <T>(
    path: string,
    opts: RequestInit & { token: string },
  ): Promise<T> => {
    const { token, headers, ...rest } = opts;
    const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
      ...rest,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        ...(headers ?? {}),
      },
    });
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        msg = err.message || err.error_description || err.msg || msg;
      } catch {
        // ignore parse errors
      }
      throw new Error(msg);
    }
    if (res.status === 204) return undefined as T;
    const txt = await res.text();
    return (txt ? JSON.parse(txt) : undefined) as T;
  };

  const mapProfile = (row: {
    id: string;
    email: string;
    display_name: string;
    avatar_color?: string;
  }): UserProfile => ({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarColor: row.avatar_color ?? pickColor(row.email),
  });

  const getSnapshot = async (): Promise<SocialSnapshot> => {
    const session = await getValidSession();
    if (!session) {
      return { mode: 'supabase', user: null, friends: [], incomingRequests: [], outgoingRequests: [], incomingInvites: [] };
    }
    const token = session.access_token;
    const uid = session.user.id;

    // Fetch own profile (ensure exists)
    const meRows = await restFetch<Array<{ id: string; email: string; display_name: string; avatar_color?: string }>>(
      `profiles?id=eq.${encodeURIComponent(uid)}&select=id,email,display_name,avatar_color`,
      { method: 'GET', token },
    );
    let me: UserProfile;
    if (meRows[0]) {
      me = mapProfile(meRows[0]);
    } else {
      const email = (session.user.email ?? '').toLowerCase();
      const displayName = session.user.user_metadata?.display_name || email.split('@')[0] || 'Player';
      const created = await restFetch<Array<{ id: string; email: string; display_name: string; avatar_color?: string }>>(
        'profiles',
        {
          method: 'POST',
          token,
          body: JSON.stringify({ id: uid, email, display_name: displayName, avatar_color: pickColor(email) }),
        },
      );
      me = mapProfile(created[0] ?? { id: uid, email, display_name: displayName });
    }

    // Fetch friendships involving me
    const fRows = await restFetch<Array<{
      id: string;
      requester_id: string;
      addressee_id: string;
      status: 'pending' | 'accepted' | 'blocked';
    }>>(
      `friendships?or=(requester_id.eq.${uid},addressee_id.eq.${uid})&status=neq.blocked&select=id,requester_id,addressee_id,status`,
      { method: 'GET', token },
    );

    const peerIds = [...new Set(fRows.map((r) => (r.requester_id === uid ? r.addressee_id : r.requester_id)))];
    const profileMap = new Map<string, UserProfile>();
    if (peerIds.length > 0) {
      const inList = peerIds.join(',');
      const pRows = await restFetch<Array<{ id: string; email: string; display_name: string; avatar_color?: string }>>(
        `profiles?id=in.(${inList})&select=id,email,display_name,avatar_color`,
        { method: 'GET', token },
      );
      pRows.forEach((row) => profileMap.set(row.id, mapProfile(row)));
    }

    const friends: FriendEntry[] = [];
    const incomingRequests: FriendEntry[] = [];
    const outgoingRequests: FriendEntry[] = [];
    for (const row of fRows) {
      const isOutgoing = row.requester_id === uid;
      const peerId = isOutgoing ? row.addressee_id : row.requester_id;
      const peer = profileMap.get(peerId);
      if (!peer) continue;
      const entry: FriendEntry = {
        friendshipId: row.id,
        user: peer,
        status: row.status === 'accepted' ? 'accepted' : 'pending',
        direction: isOutgoing ? 'outgoing' : 'incoming',
      };
      if (row.status === 'accepted') friends.push(entry);
      else if (isOutgoing) outgoingRequests.push(entry);
      else incomingRequests.push(entry);
    }

    // Fetch active incoming game invites
    const nowIso = new Date().toISOString();
    const invRows = await restFetch<Array<{
      id: string;
      room_code: string;
      sender_id: string;
      sender_name: string;
      recipient_id: string;
      status: 'pending' | 'accepted' | 'declined';
      created_at: string;
    }>>(
      `game_invites?recipient_id=eq.${uid}&status=eq.pending&expires_at=gt.${encodeURIComponent(nowIso)}&order=created_at.desc&select=id,room_code,sender_id,sender_name,recipient_id,status,created_at`,
      { method: 'GET', token },
    );

    const incomingInvites: GameInvite[] = invRows.map((r) => ({
      id: r.id,
      roomCode: r.room_code,
      senderId: r.sender_id,
      senderName: r.sender_name,
      recipientId: r.recipient_id,
      status: r.status,
      createdAt: r.created_at,
    }));

    return { mode: 'supabase', user: me, friends, incomingRequests, outgoingRequests, incomingInvites };
  };

  const signUpWithEmail = async (email: string, password: string, displayName: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const res = await fetch(`${baseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        password,
        data: { display_name: displayName.trim() || cleanEmail.split('@')[0] },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.msg || data.error_description || data.message || 'Sign up failed.');
    const session = saveAuthResponse(data);
    notify();
    if (!session) {
      return { message: 'Account created! Check your email to confirm, then sign in.' };
    }
    return {};
  };

  const signInWithEmail = async (email: string, password: string) => {
    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error_description || data.msg || 'Invalid email or password.');
    saveAuthResponse(data);
    notify();
  };

  const sendMagicLink = async (email: string) => {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const res = await fetch(`${baseUrl}/auth/v1/otp`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        create_user: true,
        email_redirect_to: redirectTo,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.msg || data.error_description || 'Could not send login link.');
    }
    return { message: 'Magic login link sent! Open your inbox to sign in.' };
  };

  const signOut = async () => {
    const s = readSession();
    if (s) {
      fetch(`${baseUrl}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${s.access_token}` },
      }).catch(() => {});
    }
    writeSession(null);
    notify();
  };

  const addFriendByEmail = async (email: string) => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    const targetEmail = email.trim().toLowerCase();
    if (!targetEmail) throw new Error('Enter your friend’s email.');
    if (targetEmail === (session.user.email ?? '').toLowerCase()) {
      throw new Error('You cannot add yourself.');
    }
    const found = await restFetch<Array<{ id: string }>>(
      `profiles?email=eq.${encodeURIComponent(targetEmail)}&select=id`,
      { method: 'GET', token: session.access_token },
    );
    if (!found[0]) {
      throw new Error('No player found with that email yet. Ask them to sign in once!');
    }
    await restFetch('friendships', {
      method: 'POST',
      token: session.access_token,
      body: JSON.stringify({
        requester_id: session.user.id,
        addressee_id: found[0].id,
        status: 'pending',
      }),
    });
    notify();
  };

  const respondFriendRequest = async (friendshipId: string, accept: boolean) => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    if (accept) {
      await restFetch(`friendships?id=eq.${encodeURIComponent(friendshipId)}`, {
        method: 'PATCH',
        token: session.access_token,
        body: JSON.stringify({ status: 'accepted', updated_at: new Date().toISOString() }),
      });
    } else {
      await restFetch(`friendships?id=eq.${encodeURIComponent(friendshipId)}`, {
        method: 'DELETE',
        token: session.access_token,
      });
    }
    notify();
  };

  const removeFriend = async (friendshipId: string) => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    await restFetch(`friendships?id=eq.${encodeURIComponent(friendshipId)}`, {
      method: 'DELETE',
      token: session.access_token,
    });
    notify();
  };

  const sendGameInvite = async (recipientId: string, roomCode: string) => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    const snap = await getSnapshot();
    await restFetch('game_invites', {
      method: 'POST',
      token: session.access_token,
      body: JSON.stringify({
        room_code: roomCode.trim().toUpperCase(),
        sender_id: session.user.id,
        recipient_id: recipientId,
        sender_name: snap.user?.displayName || session.user.email || 'Friend',
        status: 'pending',
      }),
    });
    notify();
  };

  const respondGameInvite = async (inviteId: string, status: 'accepted' | 'declined') => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    await restFetch(`game_invites?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      token: session.access_token,
      body: JSON.stringify({ status }),
    });
    notify();
  };

  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    // Gentle 8-second polling (zero extra bundle size, free-tier friendly!)
    if (pollTimer === null && typeof window !== 'undefined') {
      pollTimer = window.setInterval(() => {
        if (readSession() && document.visibilityState === 'visible') {
          notify();
        }
      }, 8000);
    }
    return () => {
      listeners.delete(onChange);
      if (listeners.size === 0 && pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };
  };

  return {
    mode: 'supabase',
    getSnapshot,
    signUpWithEmail,
    signInWithEmail,
    sendMagicLink,
    signOut,
    addFriendByEmail,
    respondFriendRequest,
    removeFriend,
    sendGameInvite,
    respondGameInvite,
    subscribe,
  };
}
