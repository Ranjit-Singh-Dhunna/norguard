import { useState } from 'react';
import type { SocialProvider, SocialSnapshot } from './social';

interface FriendsDrawerProps {
  provider: SocialProvider;
  snapshot: SocialSnapshot;
  activeRoomCode: string | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onInviteFriend: (recipientId: string, friendName: string) => Promise<void>;
  onAcceptInvite: (inviteId: string, roomCode: string) => Promise<void>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
}

export function FriendsDrawer({
  provider,
  snapshot,
  activeRoomCode,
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
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const okMsg = await fn();
      await onRefresh();
      if (okMsg) setStatusMsg({ kind: 'ok', text: okMsg });
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  // When signed in: sleek floating top-right panel (same style/position as Log drawer, no blocking backdrop!)
  if (snapshot.user) {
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
            <div className="friends-add-row">
              <input
                type="email"
                placeholder="Friend's email"
                value={friendEmail}
                onChange={(e) => setFriendEmail(e.target.value)}
              />
              <button
                className="primary"
                disabled={busy || !friendEmail.trim()}
                onClick={() =>
                  run(async () => {
                    await provider.addFriendByEmail(friendEmail);
                    setFriendEmail('');
                    return 'Friend request sent!';
                  })
                }
              >
                Add
              </button>
            </div>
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
              Your Friends ({snapshot.friends.length})
              {activeRoomCode && <span className="friends-room-pill">Room {activeRoomCode}</span>}
            </div>
            {snapshot.friends.length === 0 ? (
              <div className="friends-empty">No friends added yet.</div>
            ) : (
              snapshot.friends.map((fr) => (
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
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await onInviteFriend(fr.user.id, fr.user.displayName);
                          return `Invited ${fr.user.displayName}!`;
                        })
                      }
                    >
                      Invite
                    </button>
                    <button
                      title="Remove friend"
                      onClick={() => run(() => provider.removeFriend(fr.friendshipId))}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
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
                  <button onClick={() => run(() => provider.removeFriend(req.friendshipId))}>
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

        <div className="friends-auth-body">
          <p className="friends-hint">
            Sign in with email to add friends and send instant game invites.
          </p>

          <div className="friends-tabs">
            <button
              className={authTab === 'signin' ? 'active' : ''}
              onClick={() => { setAuthTab('signin'); setStatusMsg(null); }}
            >
              Sign In
            </button>
            <button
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
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button
            className="primary friends-submit"
            disabled={busy || !email.trim() || password.length < 6}
            onClick={() =>
              run(async () => {
                if (authTab === 'signup') {
                  const res = await provider.signUpWithEmail(email, password, displayName);
                  return res.message ?? 'Account created!';
                }
                await provider.signInWithEmail(email, password);
              })
            }
          >
            {busy ? 'Please wait…' : authTab === 'signup' ? 'Create Account' : 'Sign In'}
          </button>

          {snapshot.mode === 'supabase' && (
            <button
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
        </div>
      </div>
    </div>
  );
}
