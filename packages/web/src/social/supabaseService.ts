import type {
  AuthFeedback,
  FriendEntry,
  GameInvite,
  SocialProvider,
  SocialSnapshot,
  UserProfile,
} from './types';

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

function getAppRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function extractApiError(data: Record<string, unknown>, fallback: string): string {
  const raw = data.error_description || data.msg || data.message || data.error;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : fallback;
}

/**
 * Zero-dependency, production-grade Supabase Auth + PostgREST client.
 * Scales seamlessly on Supabase's free tier (50,000 MAUs, Postgres + RLS).
 */
export function createSupabaseSocialProvider(supabaseUrl: string, anonKey: string): SocialProvider {
  const baseUrl = supabaseUrl.trim().replace(/\/+$/, '');
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  let pollTimer: number | null = null;
  let authFeedback: AuthFeedback | null = null;
  let cachedProfileName: string | null = null;

  const ensureConfigValid = () => {
    if (anonKey.trim().startsWith('sb_secret_')) {
      throw new Error('Unsafe key configured: use the Supabase Publishable key (sb_publishable_...), never a secret key.');
    }
    if (baseUrl.includes('supabase.com/dashboard')) {
      throw new Error('Invalid Supabase URL: use https://<project-ref>.supabase.co, not the dashboard URL.');
    }
  };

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
      if (!s) {
        window.localStorage.removeItem(SESSION_KEY);
        cachedProfileName = null;
      } else {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      }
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

  const cleanUrlKeepRoom = () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.hash = '';
    for (const k of ['token_hash', 'type', 'code', 'error', 'error_code', 'error_description']) {
      url.searchParams.delete(k);
    }
    const qs = url.searchParams.toString();
    window.history.replaceState({}, document.title, `${url.pathname}${qs ? `?${qs}` : ''}`);
  };

  /**
   * Handles email confirmation / magic link returns across all Supabase flows:
   * 1. Implicit hash (#access_token=...&refresh_token=...&type=signup|magiclink)
   * 2. Error hash/query (#error=...&error_description=...)
   * 3. Token hash verification (?token_hash=...&type=signup|email|magiclink)
   */
  const parseAuthRedirect = async (): Promise<void> => {
    if (typeof window === 'undefined') return;

    const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashStr);
    const queryParams = new URLSearchParams(window.location.search);

    const errDesc = hashParams.get('error_description') || queryParams.get('error_description');
    const errCode = hashParams.get('error') || queryParams.get('error');
    if (errDesc || errCode) {
      authFeedback = {
        kind: 'err',
        text: decodeURIComponent((errDesc || errCode || 'Email link failed.').replace(/\+/g, ' ')),
      };
      cleanUrlKeepRoom();
      notify();
      return;
    }

    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');
    const expiresIn = Number(hashParams.get('expires_in') ?? '3600');
    const linkType = hashParams.get('type') || queryParams.get('type') || '';

    if (accessToken && refreshToken) {
      try {
        const res = await fetch(`${baseUrl}/auth/v1/user`, {
          headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          const user = (await res.json()) as StoredSession['user'];
          if (user?.id) {
            saveAuthResponse({
              access_token: accessToken,
              refresh_token: refreshToken,
              expires_in: expiresIn,
              user,
            });
            authFeedback = {
              kind: 'ok',
              text:
                linkType === 'signup'
                  ? 'Email confirmed! You are signed in.'
                  : linkType === 'recovery'
                    ? 'Signed in! You can set a new password below.'
                    : 'Signed in!',
            };
          }
        } else {
          authFeedback = { kind: 'err', text: 'Email link expired or invalid. Please sign in or request a new link.' };
        }
      } catch {
        authFeedback = { kind: 'err', text: 'Could not complete email sign-in. Please try again.' };
      }
      cleanUrlKeepRoom();
      notify();
      return;
    }

    const pkceCode = queryParams.get('code');
    if (pkceCode) {
      authFeedback = {
        kind: 'err',
        text: 'This email link used PKCE flow. Please use Sign In or request a new Email Login Link.',
      };
      cleanUrlKeepRoom();
      notify();
      return;
    }

    const tokenHash = queryParams.get('token_hash');
    if (tokenHash && linkType) {
      try {
        const res = await fetch(`${baseUrl}/auth/v1/verify`, {
          method: 'POST',
          headers: { apikey: anonKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token_hash: tokenHash, type: linkType }),
        });
        const data = await readJsonSafe(res);
        if (res.ok && saveAuthResponse(data as Parameters<typeof saveAuthResponse>[0])) {
          authFeedback = {
            kind: 'ok',
            text: linkType === 'signup' ? 'Email confirmed! You are signed in.' : 'Signed in!',
          };
        } else {
          authFeedback = {
            kind: 'err',
            text: extractApiError(data, 'Email link expired or invalid. Please request a new one.'),
          };
        }
      } catch {
        authFeedback = { kind: 'err', text: 'Could not verify email link. Please try again.' };
      }
      cleanUrlKeepRoom();
      notify();
    }
  };

  const pendingRedirectPromise: Promise<void> = parseAuthRedirect();

  const getValidSession = async (): Promise<StoredSession | null> => {
    await pendingRedirectPromise;
    const s = readSession();
    if (!s) return null;
    if (s.expires_at > Math.floor(Date.now() / 1000)) return s;
    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!res.ok) {
      writeSession(null);
      return null;
    }
    const refreshed = await readJsonSafe(res);
    return saveAuthResponse(refreshed as Parameters<typeof saveAuthResponse>[0]);
  };

  const restFetch = async <T>(
    path: string,
    opts: RequestInit & { token: string },
  ): Promise<T> => {
    ensureConfigValid();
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
      const err = await readJsonSafe(res);
      let msg = extractApiError(err, `Request failed (${res.status})`);
      if (msg.includes('public.profiles') && (msg.includes('does not exist') || msg.includes('schema cache'))) {
        msg = 'Database setup incomplete: run supabase/schema.sql in Supabase SQL Editor.';
      } else if (res.status === 409 || msg.includes('idx_friendships_pair_unique') || msg.includes('duplicate key')) {
        msg = 'Friend request or friendship already exists.';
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
      return {
        mode: 'supabase',
        user: null,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        incomingInvites: [],
        outgoingInvites: [],
      };
    }
    const token = session.access_token;
    const uid = session.user.id;

    // Fetch own profile (auto-create if trigger missed or was added after signup)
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
    cachedProfileName = me.displayName;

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

    // Fetch active incoming & outgoing game invites
    const nowIso = new Date().toISOString();
    const mapInvite = (r: {
      id: string;
      room_code: string;
      sender_id: string;
      sender_name: string;
      recipient_id: string;
      status: 'pending' | 'accepted' | 'declined';
      created_at: string;
    }): GameInvite => ({
      id: r.id,
      roomCode: r.room_code,
      senderId: r.sender_id,
      senderName: r.sender_name,
      recipientId: r.recipient_id,
      status: r.status,
      createdAt: r.created_at,
    });

    const [inRows, outRows] = await Promise.all([
      restFetch<Array<Parameters<typeof mapInvite>[0]>>(
        `game_invites?recipient_id=eq.${uid}&status=eq.pending&expires_at=gt.${encodeURIComponent(nowIso)}&order=created_at.desc&select=id,room_code,sender_id,sender_name,recipient_id,status,created_at`,
        { method: 'GET', token },
      ),
      restFetch<Array<Parameters<typeof mapInvite>[0]>>(
        `game_invites?sender_id=eq.${uid}&status=eq.pending&expires_at=gt.${encodeURIComponent(nowIso)}&order=created_at.desc&select=id,room_code,sender_id,sender_name,recipient_id,status,created_at`,
        { method: 'GET', token },
      ),
    ]);

    return {
      mode: 'supabase',
      user: me,
      friends,
      incomingRequests,
      outgoingRequests,
      incomingInvites: inRows.map(mapInvite),
      outgoingInvites: outRows.map(mapInvite),
    };
  };

  const signUpWithEmail = async (email: string, password: string, displayName: string) => {
    ensureConfigValid();
    const cleanEmail = email.trim().toLowerCase();
    const redirectTo = getAppRedirectUrl();
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(`${baseUrl}/auth/v1/signup${qs}`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        password,
        email_redirect_to: redirectTo,
        data: { display_name: displayName.trim() || cleanEmail.split('@')[0] },
      }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) throw new Error(extractApiError(data, 'Sign up failed.'));

    // Supabase returns 200 with identities: [] if the email is already registered (anti-enumeration)
    const userObj = data.user as { identities?: unknown[] } | undefined;
    if (userObj && Array.isArray(userObj.identities) && userObj.identities.length === 0) {
      throw new Error('An account with this email already exists. Try Sign In or Magic Link.');
    }

    const session = saveAuthResponse(data as Parameters<typeof saveAuthResponse>[0]);
    notify();
    if (!session) {
      return {
        needsEmailConfirm: true,
        message: 'Account created! Click the link in your email to verify and sign straight in.',
      };
    }
    return {};
  };

  const signInWithEmail = async (email: string, password: string) => {
    ensureConfigValid();
    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) {
      const code = typeof data.error_code === 'string' ? data.error_code : '';
      const msg = extractApiError(data, 'Invalid email or password.');
      if (code === 'email_not_confirmed' || msg.toLowerCase().includes('email not confirmed')) {
        throw new Error('Email not confirmed yet. Tap Resend Confirmation Email or use Send Email Login Link.');
      }
      if (code === 'invalid_credentials' || msg.toLowerCase().includes('invalid login credentials')) {
        throw new Error('Wrong email or password. If you joined via Email Login Link, use Send Email Login Link or Reset / Set Password.');
      }
      throw new Error(msg);
    }
    saveAuthResponse(data as Parameters<typeof saveAuthResponse>[0]);
    notify();
  };

  const sendPasswordReset = async (email: string) => {
    ensureConfigValid();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Enter your email address first.');
    const redirectTo = getAppRedirectUrl();
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(`${baseUrl}/auth/v1/recover${qs}`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(extractApiError(data, 'Could not send password reset email.'));
    }
    return { message: 'Password reset link sent! Open it from your email to set a new password.' };
  };

  const updatePassword = async (newPassword: string) => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first using your email link.');
    if (newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
    const res = await fetch(`${baseUrl}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: newPassword }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(extractApiError(data, 'Could not update password.'));
    }
    return { message: 'Password updated! You can sign in with it anytime.' };
  };

  const sendMagicLink = async (email: string) => {
    ensureConfigValid();
    const redirectTo = getAppRedirectUrl();
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(`${baseUrl}/auth/v1/otp${qs}`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        create_user: true,
        email_redirect_to: redirectTo,
      }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(extractApiError(data, 'Could not send login link.'));
    }
    return { message: 'Login link sent! Open your inbox to sign in.' };
  };

  const resendConfirmation = async (email: string) => {
    ensureConfigValid();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) throw new Error('Enter your email address first.');
    const redirectTo = getAppRedirectUrl();
    const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(`${baseUrl}/auth/v1/resend${qs}`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'signup',
        email: cleanEmail,
        options: { emailRedirectTo: redirectTo },
      }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) {
      throw new Error(extractApiError(data, 'Could not resend confirmation email.'));
    }
    return { message: 'Confirmation email resent! Check your inbox and spam folder.' };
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

  const addFriendByEmail = async (email: string): Promise<{ message: string }> => {
    const session = await getValidSession();
    if (!session) throw new Error('Sign in first.');
    const targetEmail = email.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) throw new Error('Enter a valid email address.');
    if (targetEmail === (session.user.email ?? '').toLowerCase()) {
      throw new Error('You cannot add yourself.');
    }

    const found = await restFetch<Array<{ id: string; display_name: string }>>(
      `profiles?email=eq.${encodeURIComponent(targetEmail)}&select=id,display_name`,
      { method: 'GET', token: session.access_token },
    );
    if (!found[0]) {
      throw new Error('No player found with that email yet. Ask them to sign up once!');
    }
    const peerId = found[0].id;
    const uid = session.user.id;

    // Check if any relationship already exists in either direction
    const existing = await restFetch<Array<{
      id: string;
      requester_id: string;
      status: 'pending' | 'accepted' | 'blocked';
    }>>(
      `friendships?or=(and(requester_id.eq.${uid},addressee_id.eq.${peerId}),and(requester_id.eq.${peerId},addressee_id.eq.${uid}))&select=id,requester_id,status`,
      { method: 'GET', token: session.access_token },
    );
    if (existing[0]) {
      if (existing[0].status === 'accepted') {
        throw new Error(`You and ${found[0].display_name} are already friends!`);
      }
      if (existing[0].requester_id === uid) {
        throw new Error('Friend request already sent (pending).');
      }
      // They already sent us a request — accept it automatically!
      await restFetch(`friendships?id=eq.${encodeURIComponent(existing[0].id)}`, {
        method: 'PATCH',
        token: session.access_token,
        body: JSON.stringify({ status: 'accepted', updated_at: new Date().toISOString() }),
      });
      notify();
      return { message: `Accepted ${found[0].display_name}'s request — you're now friends!` };
    }

    await restFetch('friendships', {
      method: 'POST',
      token: session.access_token,
      body: JSON.stringify({
        requester_id: uid,
        addressee_id: peerId,
        status: 'pending',
      }),
    });
    notify();
    return { message: `Friend request sent to ${found[0].display_name}!` };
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
    const code = roomCode.trim().toUpperCase();
    const nowIso = new Date().toISOString();

    // Avoid duplicate pending invites for the same room & friend
    const existing = await restFetch<Array<{ id: string }>>(
      `game_invites?sender_id=eq.${session.user.id}&recipient_id=eq.${recipientId}&room_code=eq.${encodeURIComponent(code)}&status=eq.pending&expires_at=gt.${encodeURIComponent(nowIso)}&select=id`,
      { method: 'GET', token: session.access_token },
    );
    if (existing[0]) {
      notify();
      return;
    }

    const senderName =
      cachedProfileName ||
      session.user.user_metadata?.display_name ||
      session.user.email?.split('@')[0] ||
      'Friend';

    await restFetch('game_invites', {
      method: 'POST',
      token: session.access_token,
      body: JSON.stringify({
        room_code: code,
        sender_id: session.user.id,
        recipient_id: recipientId,
        sender_name: senderName,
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

  const consumeAuthFeedback = () => {
    const fb = authFeedback;
    authFeedback = null;
    return fb;
  };

  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    // Gentle 8-second polling (zero extra bundle size, free-tier friendly)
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
    consumeAuthFeedback,
    signUpWithEmail,
    signInWithEmail,
    sendMagicLink,
    resendConfirmation,
    sendPasswordReset,
    updatePassword,
    signOut,
    addFriendByEmail,
    respondFriendRequest,
    removeFriend,
    sendGameInvite,
    respondGameInvite,
    subscribe,
  };
}
