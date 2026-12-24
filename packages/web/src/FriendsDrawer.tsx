import { useEffect, useState } from 'react';
import type { AuthFeedback, SocialProvider, SocialSnapshot } from './social';

interface FriendsDrawerProps {
  provider: SocialProvider;
  snapshot: SocialSnapshot;
  activeRoomCode: string | null;
  initialNotice?: AuthFeedback | null;
  onClearInitialNotice?: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onInviteFriend: (recipientId: string, friendName: string) => Promise<string | void>;
  onAcceptInvite: (inviteId: string, roomCode: string) => Promise<void>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
}

export function FriendsDrawer({
  provider,
  snapshot,
  activeRoomCode,
  initialNotice,
  onClearInitialNotice,
  onClose,
  onRefresh,
  onInviteFriend,
  onAcceptInvite,
  onDeclineInvite,
}: FriendsDrawerProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [friendEmail, setFriendEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsConfirmEmail, setNeedsConfirmEmail] = useState(false);
  const [showResetLink, setShowResetLink] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMsg, setStatusMsg] = useState<AuthFeedback | null>(initialNotice ?? null);

  useEffect(() => {
    if (initialNotice) {
      setStatusMsg(initialNotice);
      if (initialNotice.text.toLowerCase().includes('set a new password')) {
        setShowChangePw(true);
      }
      onClearInitialNotice?.();
    }
  }, [initialNotice]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const okMsg = await fn();
      await onRefresh();
      if (okMsg) setStatusMsg({ kind: 'ok', text: okMsg });
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Something went wrong.';
      const low = text.toLowerCase();
      if (low.includes('not confirmed')) {
        setNeedsConfirmEmail(true);
      }
      if (low.includes('wrong email or password') || low.includes('invalid')) {
        setShowResetLink(true);
      }
      setStatusMsg({ kind: 'err', text });
    } finally {
      setBusy(false);
    }
  };

  const copyInviteLink = async (roomCode: string) => {
    const link = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  // Signed in: floating top-right panel matching the in-game Log drawer
  if (snapshot.user) {
    const pendingInviteIds = new Set(
      snapshot.outgoingInvites
        .filter((inv) => !activeRoomCode || inv.roomCode === activeRoomCode)
        .map((inv) => inv.recipientId),
    );

    return (
      <div className="friends-floating-drawer">
        <div className="friends-head">
          <h2>Friends</h2>
          <button className="friends-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {statusMsg && (
          <div className={`friends-notice ${statusMsg.kind}`}>
            {statusMsg.text}
          </div>
        )}

        <div className="friends-body">
          {/* Compact Signed-in Profile Row */}
          <div className="friends-profile-row">
            <div
              className="friends-avatar small"
              style={{ background: snapshot.user.avatarColor }}
            >
              {snapshot.user.displayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="friends-profile-meta">
              <strong>{snapshot.user.displayName}</strong>
              <span>{snapshot.user.email}</span>
            </div>
            <button
              className="friends-link-btn"
              onClick={() => run(() => provider.signOut())}
            >
              Sign Out
            </button>
          </div>

          {/* Set / Reset Password when arriving via recovery email link */}
          {showChangePw && (
            <div className="friends-section">
              <div className="friends-sec-title">Set New Password</div>
              <form
                className="friends-add-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy || newPassword.length < 6) return;
                  void run(async () => {
                    const res = await provider.updatePassword(newPassword);
                    setNewPassword('');
                    setShowChangePw(false);
                    return res.message;
                  });
                }}
              >
                <input
                  type="password"
                  placeholder="New password (min 6)"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button type="submit" className="primary" disabled={busy || newPassword.length < 6}>
                  Save
                </button>
              </form>
            </div>
          )}

          {/* Incoming Game Invites */}
          {snapshot.incomingInvites.length > 0 && (
            <div className="friends-section">
              <div className="friends-sec-title">Game Invites</div>
              {snapshot.incomingInvites.map((inv) => (
                <div key={inv.id} className="friends-item invite">
                  <div className="friends-item-info">
                    <strong>{inv.senderName}</strong>
                    <span>Room {inv.roomCode}</span>
                  </div>
                  <div className="friends-item-actions">
                    <button
                      className="primary"
                      onClick={() => run(() => onAcceptInvite(inv.id, inv.roomCode))}
                    >
                      Join
                    </button>
                    <button onClick={() => run(() => onDeclineInvite(inv.id))}>
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Friend by Email */}
          <div className="friends-section">
            <div className="friends-sec-title">Add Friend</div>
            <form
              className="friends-add-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (busy || !friendEmail.trim()) return;
                void run(async () => {
                  const res = await provider.addFriendByEmail(friendEmail);
                  setFriendEmail('');
                  return res.message;
                });
              }}
            >
              <input
                type="email"
                placeholder="Friend's email"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
              />
              <button
                type="submit"
                className="primary"
                disabled={busy || !friendEmail.trim()}
              >
                Add
              </button>
            </form>
          </div>

          {/* Incoming Friend Requests */}
          {snapshot.incomingRequests.length > 0 && (
            <div className="friends-section">
              <div className="friends-sec-title">Friend Requests</div>
              {snapshot.incomingRequests.map((req) => (
                <div key={req.friendshipId} className="friends-item">
                  <div className="friends-item-info">
                    <strong>{req.user.displayName}</strong>
                    <span>{req.user.email}</span>
                  </div>
                  <div className="friends-item-actions">
                    <button
                      className="primary"
                      onClick={() => run(() => provider.respondFriendRequest(req.friendshipId, true))}
                    >
                      Accept
                    </button>
                    <button onClick={() => run(() => provider.respondFriendRequest(req.friendshipId, false))}>
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="friends-section">
            <div className="friends-sec-title">
              <span>Your Friends ({snapshot.friends.length})</span>
              {activeRoomCode && (
                <button
                  type="button"
                  className="friends-copy-link-btn"
                  onClick={() => void copyInviteLink(activeRoomCode)}
                  title={`Copy shareable invite link for Room ${activeRoomCode}`}
                >
                  {copiedLink ? '✓ Link Copied' : `Room ${activeRoomCode} · Link`}
                </button>
              )}
            </div>
            {snapshot.friends.length === 0 ? (
              <div className="friends-empty">No friends added yet.</div>
            ) : (
              snapshot.friends.map((fr) => {
                const alreadyInvited = Boolean(activeRoomCode && pendingInviteIds.has(fr.user.id));
                return (
                  <div key={fr.friendshipId} className="friends-item">
                    <div
                      className="friends-avatar small"
                      style={{ background: fr.user.avatarColor }}
                    >
                      {fr.user.displayName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="friends-item-info">
                      <strong>{fr.user.displayName}</strong>
                      <span>{fr.user.email}</span>
                    </div>
                    <div className="friends-item-actions">
                      {alreadyInvited ? (
                        <span className="friends-invited-pill">Invited</span>
                      ) : (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const msg = await onInviteFriend(fr.user.id, fr.user.displayName);
                              return msg || `Invited ${fr.user.displayName}!`;
                            })
                          }
                        >
                          Invite
                        </button>
                      )}
                      <button
                        title="Remove friend"
                        onClick={() => run(() => provider.removeFriend(fr.friendshipId))}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {snapshot.outgoingRequests.length > 0 && (
            <div className="friends-section">
              <div className="friends-sec-title">Sent Requests</div>
              {snapshot.outgoingRequests.map((req) => (
                <div key={req.friendshipId} className="friends-item muted">
                  <div className="friends-item-info">
                    <strong>{req.user.displayName}</strong>
                    <span>Pending</span>
                  </div>
                  <button
                    className="friends-link-btn"
                    onClick={() => run(() => provider.removeFriend(req.friendshipId))}
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Signed-out: clean centered Email Login modal
  return (
    <div className="modal-backdrop" style={{ zIndex: 85 }} onClick={onClose}>
      <div className="friends-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="friends-head">
          <h2>Friends</h2>
          <button className="friends-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {statusMsg && (
          <div className={`friends-notice ${statusMsg.kind}`}>
            {statusMsg.text}
          </div>
        )}

        <form
          className="friends-auth-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || !email.trim() || password.length < 6) return;
            void run(async () => {
              if (authTab === 'signup') {
                const res = await provider.signUpWithEmail(email, password, displayName);
                if (res.needsEmailConfirm) setNeedsConfirmEmail(true);
                return res.message ?? 'Account created!';
              }
              await provider.signInWithEmail(email, password);
            });
          }}
        >
          <p className="friends-hint">
            Sign in with email to add friends and send instant game invites.
          </p>

          <div className="friends-tabs">
            <button
              type="button"
              className={authTab === 'signin' ? 'active' : ''}
              onClick={() => { setAuthTab('signin'); setStatusMsg(null); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={authTab === 'signup' ? 'active' : ''}
              onClick={() => { setAuthTab('signup'); setStatusMsg(null); }}
            >
              Create Account
            </button>
          </div>

          {authTab === 'signup' && (
            <input
              type="text"
              placeholder="Display Name"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
          <input
            type="email"
            placeholder="Email address"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            placeholder="Password (min 6 chars)"
            autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button
            type="submit"
            className="primary friends-submit"
            disabled={busy || !email.trim() || password.length < 6}
          >
            {busy ? 'Please wait…' : authTab === 'signup' ? 'Create Account' : 'Sign In'}
          </button>

          {snapshot.mode === 'supabase' && needsConfirmEmail && (
            <button
              type="button"
              className="friends-magic-btn"
              disabled={busy || !email.trim()}
              onClick={() =>
                run(async () => {
                  const res = await provider.resendConfirmation(email);
                  return res.message;
                })
              }
            >
              Resend Confirmation Email
            </button>
          )}

          {snapshot.mode === 'supabase' && (
            <button
              type="button"
              className="friends-magic-btn"
              disabled={busy || !email.trim()}
              onClick={() =>
                run(async () => {
                  const res = await provider.sendMagicLink(email);
                  return res.message;
                })
              }
            >
              Send Email Login Link
            </button>
          )}

          {snapshot.mode === 'supabase' && (authTab === 'signin' || showResetLink) && (
            <button
              type="button"
              className="friends-magic-btn"
              disabled={busy || !email.trim()}
              onClick={() =>
                run(async () => {
                  const res = await provider.sendPasswordReset(email);
                  return res.message;
                })
              }
            >
              Reset / Set Password
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
