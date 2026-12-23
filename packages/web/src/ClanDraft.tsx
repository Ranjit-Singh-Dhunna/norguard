import { useState } from 'react';
import type { ClanId } from '@norguard/shared';
import { CARDS, CLANS, CLAN_LIST, CLAN_UPGRADE_CARDS } from '@norguard/engine';
import { NordicCard } from './NordicCard';

export interface OnlineDraftState {
  totalCards: number;
  picks: Record<number, { playerId: string; name: string; clanId: ClanId }>;
  currentPlayerId: string | null;
  youId: string;
  currentPlayerName: string;
  nextPlayerName: string | null;
  onPick: (deckIndex: number) => void;
  onNext: () => void;
}

interface ClanDraftProps {
  playerNames: string[];
  onComplete: (assignments: Array<{ name: string; clanId: ClanId }>) => void;
  onCancel: () => void;
  online?: OnlineDraftState;
}

export function ClanDraft({ playerNames, onComplete, onCancel, online }: ClanDraftProps) {
  const [shuffledDeck] = useState<ClanId[]>(() => {
    const ids = CLAN_LIST.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = ids[i]!;
      ids[i] = ids[j]!;
      ids[j] = tmp;
    }
    return ids;
  });

  const [picks, setPicks] = useState<Record<number, number>>({}); // deckIdx -> playerIdx
  const [currentIdx, setCurrentIdx] = useState(0);
  const [revealedClanLocal, setRevealedClanLocal] = useState<ClanId | null>(null);

  const onlineCurrentPick = online
    ? Object.values(online.picks).find((p) => p.playerId === online.currentPlayerId) ?? null
    : null;
  const revealedClan = online ? (onlineCurrentPick?.clanId ?? null) : revealedClanLocal;
  const activeName = online ? online.currentPlayerName : playerNames[currentIdx] ?? 'Player';
  const canInteract = online ? online.currentPlayerId === online.youId : true;
  const nextLabel = online
    ? online.nextPlayerName
      ? `Next: ${online.nextPlayerName} →`
      : 'Enter Northgard →'
    : currentIdx + 1 >= playerNames.length
      ? 'Enter Northgard →'
      : `Next: ${playerNames[currentIdx + 1]} →`;

  const handlePick = (deckIdx: number) => {
    if (online) {
      if (!canInteract || online.picks[deckIdx] || onlineCurrentPick) return;
      online.onPick(deckIdx);
      return;
    }
    if (picks[deckIdx] !== undefined || revealedClanLocal !== null) return;
    const clanId = shuffledDeck[deckIdx]!;
    setPicks((prev) => ({ ...prev, [deckIdx]: currentIdx }));
    setRevealedClanLocal(clanId);
  };

  const handleNext = () => {
    if (online) {
      if (!canInteract) return;
      online.onNext();
      return;
    }
    setRevealedClanLocal(null);
    if (currentIdx + 1 >= playerNames.length) {
      const assignments = playerNames.map((name, pIdx) => {
        const deckIdx = Number(Object.entries(picks).find(([, v]) => v === pIdx)?.[0] ?? 0);
        return { name, clanId: shuffledDeck[deckIdx]! };
      });
      onComplete(assignments);
    } else {
      setCurrentIdx((i) => i + 1);
    }
  };

  const cardCount = online ? online.totalCards : shuffledDeck.length;

  return (
    <div className="lobby-screen">
      <div className="lobby-card" style={{ width: 'min(1120px, 96vw)' }}>
        {!revealedClan && (
          <div className="lobby-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1>Mystery Clan Draft</h1>
              <p>
                <b>{activeName}</b>,{' '}
                {canInteract
                  ? 'pick 1 face-down Norse Clan card to reveal your destiny & clan ability!'
                  : 'is choosing a face-down Norse Clan card…'}
              </p>
            </div>
            <button onClick={onCancel}>Back</button>
          </div>
        )}

        {!revealedClan ? (
          <div className="clan-draft-grid">
            {Array.from({ length: cardCount }, (_, idx) => {
              const onlinePick = online?.picks[idx];
              const isFlipped = online ? Boolean(onlinePick) : picks[idx] !== undefined;
              const ownerName = online ? onlinePick?.name : picks[idx] !== undefined ? playerNames[picks[idx]!] : undefined;
              return (
                <button
                  key={idx}
                  className={`clan-flip-card ${isFlipped ? 'flipped' : ''}`}
                  disabled={isFlipped || !canInteract}
                  onClick={() => handlePick(idx)}
                >
                  <div className="clan-flip-inner">
                    <div className="clan-flip-back">
                      <div className="rune-sigil">ᛟ</div>
                      <div className="back-label">CLAN</div>
                      <div className="back-sub">{canInteract ? 'Click to reveal' : 'Waiting…'}</div>
                    </div>
                    <div className="clan-flip-front" style={{ background: '#1e1b16' }}>
                      {ownerName && (
                        <div className="clan-owner-tag">{ownerName}</div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="reveal-bar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ color: '#9c6206', fontSize: 20, fontFamily: "'Space Grotesk', sans-serif" }}>
                  {activeName} chose {CLANS[revealedClan].name}
                </strong>
                <div style={{ fontSize: 13.5, color: '#243846', fontWeight: 600, marginTop: 4 }}>
                  {CLANS[revealedClan].powerSummary}
                </div>
              </div>
              {canInteract ? (
                <button className="primary" style={{ padding: '9px 18px' }} onClick={handleNext}>
                  {nextLabel}
                </button>
              ) : (
                <span style={{ fontSize: 13, color: '#1c6e80', fontWeight: 700, fontStyle: 'italic' }}>
                  Waiting for {activeName}…
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 22, justifyContent: 'center', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ fontSize: 11, color: '#9c6206', textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 800 }}>
                  Starting Clan Card
                </div>
                {CARDS[`clan_${revealedClan}`] && (
                  <NordicCard card={CARDS[`clan_${revealedClan}`]!} variant="market" disabled />
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ fontSize: 11, color: '#1c6e80', textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 800 }}>
                  2 Unlockable Clan Upgrades (3 Stone each)
                </div>
                <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
                  {CLAN_UPGRADE_CARDS[revealedClan].map((cid) => {
                    const card = CARDS[cid];
                    if (!card) return null;
                    return <NordicCard key={cid} card={card} variant="market" disabled />;
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
