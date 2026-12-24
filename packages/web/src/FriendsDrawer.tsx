import { useEffect, useState } from 'react';
import type { AuthFeedback, SocialProvider, SocialSnapshot } from './social';

interface FriendsDrawerProps {
  provider: SocialProvider;
  snapshot: SocialSnapshot;
  activeRoomCode: string | null;
  defaultDisplayName?: string;
  initialNotice?: AuthFeedback | null;
  onClearInitialNotice?: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onInviteFriend: (recipientId: string, friendName: string) => Promise<string | void>;
  onAcceptInvite: (inviteId: string, roomCode: string) => Promise<void>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
}

/**
 * Effortless Passwordless Friends & Invites:
 * - Signed out: 1 input (`email`) -> 6-digit code -> auto-signs in! (No passwords, no tabs, no redirects!)
 * - First-time player: quick 1-step "Pick your Viking name"
 * - Signed in: sleek top-right floating drawer matching the in-game Log drawer
 */
export function FriendsDrawer({
  provider,
  snapshot,
  activeRoomCode,
  defaultDisplayName,
  initialNotice,
  onClearInitialNotice,
  onClose,
  onRefresh,
  onInviteFriend,
  onAcceptInvite,
  onDeclineInvite,
}: FriendsDrawerProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [vikingName, setVikingName] = useState(defaultDisplayName?.trim() || '');
  const [editingName, setEditingName] = useState(false);
  const [friendEmail, setFriendEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMsg, setStatusMsg] = useState<AuthFeedback | null>(initialNotice ?? null);

  useEffect(() => {
    if (initialNotice) {
      setStatusMsg(initialNotice);
      onClearInitialNotice?.();
    }
  }, [initialNotice]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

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

  const handleVerifyCode = (digits: string) => {
    if (busy || digits.length !== 6) return;
    void run(async () => {
      await provider.verifyEmailCode(email, digits);
      setCode('');
      setStep('email');
    });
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

  // First-time onboarding: one calm input to pick your Viking name
  if (snapshot.user && snapshot.user.needsNameSetup) {
    return (
      <div className="modal-backdrop" style={{ zIndex: 85 }} onClick={onClose}>
        <div className="friends-drawer" onClick={(e) => e.stopPropagation()}>
          <div className="friends-head">
            <h2>Welcome!</h2>
            <button className="friends-close-btn" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
          {statusMsg && <div className={`friends-notice ${statusMsg.kind}`}>{statusMsg.text}</div>}
          <form
            className="friends-auth-body"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || !vikingName.trim()) return;
              void run(async () => {
                await provider.updateDisplayName(vikingName);
              });
            }}
          >
            <p className="friends-hint">Pick the name your friends will see.</p>
            <input
              type="text"
              placeholder="Your Viking name"
              autoFocus
              maxLength={28}
              value={vikingName}
              onChange={(e) => setVikingName(e.target.value)}
            />
            <button type="submit" className="primary friends-submit" disabled={busy || !vikingName.trim()}>
              {busy ? 'Saving…' : 'Continue'}
            </button>
          </form>
        </div>
      </div>
    );
  }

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

        {statusMsg && <div className={`friends-notice ${statusMsg.kind}`}>{statusMsg.text}</div>}

        <div className="friends-body">
          {/* Compact Signed-in Profile Row */}
          {editingName ? (
            <form
              className="friends-add-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (busy || !vikingName.trim()) return;
                void run(async () => {
                  await provider.updateDisplayName(vikingName);
                  setEditingName(false);
                });
              }}
            >
              <input
                type="text"
                autoFocus
                maxLength={28}
                placeholder="Your name"
                value={vikingName}
                onChange={(e) => setVikingName(e.target.value)}
              />
              <button type="submit" className="primary" disabled={busy || !vikingName.trim()}>
                Save
              </button>
              <button
                type="button"
                className="friends-link-btn"
                onClick={() => setEditingName(false)}
              >
                ×
              </button>
            </form>
          ) : (
            <div className="friends-profile-row">
              <div className="friends-avatar small" style={{ background: snapshot.user.avatarColor }}>
                {snapshot.user.displayName.slice(0, 1).toUpperCase()}
              </div>
              <div className="friends-profile-meta">
                <button
                  type="button"
                  className="friends-name-edit-btn"
                  title="Rename"
                  onClick={() => {
                    setVikingName(snapshot.user!.displayName);
                    setEditingName(true);
                  }}
                >
                  {snapshot.user.displayName}
                </button>
                <span>{snapshot.user.email}</span>
              </div>
              <button className="friends-link-btn" onClick={() => run(() => provider.signOut())}>
                Sign Out
              </button>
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
                    <button className="primary" onClick={() => run(() => onAcceptInvite(inv.id, inv.roomCode))}>
                      Join
                    </button>
                    <button onClick={() => run(() => onDeclineInvite(inv.id))}>×</button>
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
              <button type="submit" className="primary" disabled={busy || !friendEmail.trim()}>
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
                      ×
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
                    <div className="friends-avatar small" style={{ background: fr.user.avatarColor }}>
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

  // Signed-out: effortless 2-step Passwordless 6-digit Email Code
  return (
    <div className="modal-backdrop" style={{ zIndex: 85 }} onClick={onClose}>
      <div className="friends-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="friends-head">
          <h2>Friends</h2>
          <button className="friends-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {statusMsg && <div className={`friends-notice ${statusMsg.kind}`}>{statusMsg.text}</div>}

        {step === 'email' ? (
          <form
            className="friends-auth-body"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || !email.trim()) return;
              void run(async () => {
                const res = await provider.requestEmailCode(email);
                setStep('code');
                setCode('');
                setCooldown(30);
                return res.message;
              });
            }}
          >
            <p className="friends-hint">
              Enter your email to get a 6-digit sign-in code. No password needed.
            </p>
            <input
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" className="primary friends-submit" disabled={busy || !email.trim()}>
              {busy ? 'Sending…' : 'Send Code'}
            </button>
          </form>
        ) : (
          <form
            className="friends-auth-body"
            onSubmit={(e) => {
              e.preventDefault();
              handleVerifyCode(code);
            }}
          >
            <p className="friends-hint">
              Type the 6-digit code sent to <strong>{email.trim().toLowerCase()}</strong>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              className="friends-otp-input"
              placeholder="000000"
              maxLength={6}
              value={code}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCode(digits);
                if (digits.length === 6) {
                  handleVerifyCode(digits);
                }
              }}
            />
            <button
              type="submit"
              className="primary friends-submit"
              disabled={busy || code.length !== 6}
            >
              {busy ? 'Verifying…' : 'Verify & Sign In'}
            </button>
            <div className="friends-otp-links">
              <button
                type="button"
                className="friends-text-link"
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setStatusMsg(null);
                }}
              >
                Change email
              </button>
              <button
                type="button"
                className="friends-text-link"
                disabled={busy || cooldown > 0}
                onClick={() => {
                  void run(async () => {
                    const res = await provider.requestEmailCode(email);
                    setCooldown(30);
                    return res.message;
                  });
                }}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
