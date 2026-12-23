import type { ActiveBattle, CombatDieChoice, PendingPrompt, ProjectedGameState } from '@norguard/shared';
import { CLANS, CREATURES } from '@norguard/engine';
import { DiceRoller3D } from './DiceRoller3D';
import { AxeIcon, FoodIcon, ShieldIcon, SkullIcon, SwordsIcon } from './Icons';

interface BattleOverlayProps {
  battle: ActiveBattle;
  state: ProjectedGameState;
  prompt: PendingPrompt | null;
  combatFood: number;
  setCombatFood: (v: number) => void;
  onCommitFood: (food: number) => void;
  onChooseDie: (choice: CombatDieChoice) => void;
  onRetreat: (territoryId: string) => void;
  onDismiss: () => void;
}

export function BattleOverlay({
  battle,
  state,
  prompt,
  combatFood,
  setCombatFood,
  onCommitFood,
  onChooseDie,
  onRetreat,
  onDismiss,
}: BattleOverlayProps) {
  const att = state.players.find((p) => p.id === battle.attackerId)!;
  const attClan = CLANS[att.clanId];
  const isCreature = battle.defenderId === 'creature';
  const defPlayer = isCreature ? null : state.players.find((p) => p.id === battle.defenderId)!;
  const defClan = defPlayer ? CLANS[defPlayer.clanId] : null;
  const cr = isCreature ? state.creatures.find((c) => c.id === battle.creatureId) : null;
  const cdef = cr ? CREATURES[cr.kind] : null;
  const defName = isCreature ? (cdef?.name ?? 'Creature') : (defPlayer?.name ?? 'Defender');
  const defColor = defClan?.color ?? '#ef4444';

  const isResolved = battle.stage === 'resolved' || prompt?.type === 'BATTLE_RESULT';
  const isMyPrompt = prompt?.playerId === state.youId;
  const iAmAttacker = battle.attackerId === state.youId;
  const iAmDefender = battle.defenderId === state.youId;
  const didIWin =
    isResolved &&
    ((battle.winner === 'attacker' && iAmAttacker) ||
      (battle.winner === 'defender' && iAmDefender));
  const didILose =
    isResolved &&
    ((battle.winner === 'attacker' && iAmDefender) ||
      ((battle.winner === 'defender' || battle.winner === 'creature') && iAmAttacker));

  // Deterministic celebratory spark positions for win burst (no jitter on re-render!)
  const winSparks = [
    { x: -120, y: -54, d: '0ms', c: '#f59e0b' },
    { x: -72, y: -72, d: '60ms', c: '#fde047' },
    { x: -24, y: -80, d: '30ms', c: '#fbbf24' },
    { x: 28, y: -78, d: '80ms', c: '#34d399' },
    { x: 76, y: -66, d: '45ms', c: '#fde047' },
    { x: 118, y: -48, d: '90ms', c: '#f59e0b' },
    { x: -98, y: -14, d: '110ms', c: '#38bdf8' },
    { x: 102, y: -10, d: '70ms', c: '#fbbf24' },
  ];

  // Live power totals (even before dice resolve, show real-time tug-of-war!)
  const liveAtkPower =
    battle.attackerTotal ??
    battle.attackerUnits +
      battle.attackerFoodSpent +
      battle.attackerBonus +
      (battle.attackerDieChoice?.axes ?? 0);
  const liveDefPower =
    battle.defenderTotal ??
    (isCreature
      ? battle.defenderBonus + (battle.defenderDieChoice?.axes ?? 0)
      : battle.defenderUnits +
        battle.defenderFoodSpent +
        battle.defenderBonus +
        (battle.defenderDieChoice?.axes ?? 0));
  const totalPool = Math.max(1, liveAtkPower + liveDefPower);
  const atkSharePct = Math.max(16, Math.min(84, (liveAtkPower / totalPool) * 100));

  const winnerLabel =
    battle.winner === 'attacker'
      ? `${att.name} Victorious`
      : `${defName} Holds the Ground${battle.attackerTotal === battle.defenderTotal ? ' · Tie → Defender' : ''}`;

  return (
    <div
      className={`ng-battle-arena ${isResolved ? 'resolved' : ''} ${didIWin ? 'outcome-win' : ''} ${didILose ? 'outcome-lose' : ''}`}
    >
      {/* Celebratory radiant golden spark burst on victory! */}
      {isResolved && !didILose && (
        <div className="ng-win-sparks" aria-hidden="true">
          {winSparks.map((sp, i) => (
            <span
              key={i}
              style={{
                '--sx': `${sp.x}px`,
                '--sy': `${sp.y}px`,
                '--sd': sp.d,
                background: sp.c,
              } as React.CSSProperties}
            />
          ))}
        </div>
      )}

      {/* Outcome Banner Ribbon */}
      {isResolved && (
        <div className={`ng-outcome-ribbon ${didIWin ? 'win' : didILose ? 'lose' : 'neutral'}`}>
          {didIWin ? 'VICTORY' : didILose ? 'DEFEAT' : `${winnerLabel}`}
        </div>
      )}
      {/* Header strip */}
      <div className="ng-battle-head">
        <div className="ng-battle-eyebrow">
          <SwordsIcon size={14} color="#fb7185" />
          <span>CLASH</span>
        </div>
        <strong className="ng-battle-location">
          {state.territories[battle.territoryId]?.name ?? 'Battlefield'}
        </strong>
        <span className="ng-battle-tie-pill">Ties → DEF</span>
      </div>

      {/* Live Tug-of-War Power Bar */}
      <div className="ng-power-bar-wrap">
        <div className="ng-power-bar-nums">
          <span className="atk" style={{ color: attClan.accent }}>{liveAtkPower}</span>
          <span className="label">LIVE POWER</span>
          <span className="def" style={{ color: isCreature ? '#fca5a5' : (defClan?.accent ?? '#fca5a5') }}>{liveDefPower}</span>
        </div>
        <div className="ng-power-bar">
          <div
            className="ng-power-fill atk"
            style={{ width: `${atkSharePct}%`, background: attClan.color }}
          />
          <div
            className="ng-power-fill def"
            style={{ width: `${100 - atkSharePct}%`, background: defColor }}
          />
          <span className="ng-power-notch" style={{ left: `${atkSharePct}%` }} />
        </div>
      </div>

      {/* Versus Split Cards */}
      <div className="ng-battle-grid">
        {/* ATTACKER */}
        <div
          className={`ng-combatant ${battle.winner === 'attacker' ? 'winner animate-win' : battle.winner ? 'loser animate-lose' : ''}`}
          style={{ '--combatant-color': attClan.color } as React.CSSProperties}
        >
          <div className="ng-combatant-head">
            <span className="ng-combatant-pip" style={{ background: attClan.color }} />
            <span className="ng-combatant-name">{att.name}</span>
            <span className="ng-role-tag atk">ATK</span>
          </div>

          <DiceRoller3D
            faceId={battle.attackerDieFace?.id ?? 'die_0'}
            rollKey={`${battle.id}-atk-${battle.attackerDieFace?.id ?? 'pending'}`}
            label={
              battle.attackerDieFace
                ? battle.attackerDieChoice
                  ? battle.attackerDieFace.label
                  : 'Choose face!'
                : 'Awaiting roll'
            }
            size={62}
          />

          <div className="ng-stat-chips">
            <span className="ng-stat-chip">
              <SwordsIcon size={12} />
              <b>{battle.attackerUnits}</b>
            </span>
            {battle.attackerFoodSpent > 0 && (
              <span className="ng-stat-chip food">
                <FoodIcon size={12} />
                <b>+{battle.attackerFoodSpent}</b>
              </span>
            )}
            {battle.attackerBonus > 0 && (
              <span className="ng-stat-chip bonus">
                <b>+{battle.attackerBonus}</b>
              </span>
            )}
            {battle.attackerDieChoice && (
              <span className="ng-stat-chip axe">
                <AxeIcon size={12} color="#fde047" />
                <b>+{battle.attackerDieChoice.axes}</b>
              </span>
            )}
            {(battle.attackerDieChoice?.skulls ?? 0) > 0 && (
              <span className="ng-stat-chip skull">
                <SkullIcon size={12} />
                <b>{battle.attackerDieChoice!.skulls}</b>
              </span>
            )}
            {battle.attackerUnitsLost ? (
              <span className="ng-stat-chip loss">
                <SkullIcon size={12} />
                <b>−{battle.attackerUnitsLost}</b>
              </span>
            ) : null}
          </div>

          <div className="ng-combatant-total">
            <small>TOTAL</small>
            <b>{liveAtkPower}</b>
          </div>
        </div>

        {/* Center VS Medallion */}
        <div className={`ng-vs-orb ${isResolved ? 'burst' : ''}`}>
          <SwordsIcon size={20} color="#fff7d6" />
          <span>{isResolved ? 'END' : 'VS'}</span>
        </div>

        {/* DEFENDER */}
        <div
          className={`ng-combatant ${battle.winner === 'defender' || battle.winner === 'creature' ? 'winner animate-win' : battle.winner ? 'loser animate-lose' : ''}`}
          style={{ '--combatant-color': defColor } as React.CSSProperties}
        >
          <div className="ng-combatant-head">
            <span className="ng-combatant-pip" style={{ background: defColor }} />
            <span className="ng-combatant-name">{defName}</span>
            <span className="ng-role-tag def">DEF</span>
          </div>

          <DiceRoller3D
            faceId={battle.defenderDieFace?.id ?? 'die_0'}
            rollKey={`${battle.id}-def-${battle.defenderDieFace?.id ?? 'pending'}`}
            label={
              battle.defenderDieFace
                ? battle.defenderDieFace.label
                : battle.attackerDieFace
                  ? 'Rolling…'
                  : 'Waiting'
            }
            size={62}
          />

          <div className="ng-stat-chips">
            {isCreature ? (
              <span className="ng-stat-chip">
                <ShieldIcon size={12} color="#fca5a5" />
                <b>{battle.defenderBonus}</b>
              </span>
            ) : (
              <span className="ng-stat-chip">
                <SwordsIcon size={12} />
                <b>{battle.defenderUnits}</b>
              </span>
            )}
            {!isCreature && battle.defenderFoodSpent > 0 && (
              <span className="ng-stat-chip food">
                <FoodIcon size={12} />
                <b>+{battle.defenderFoodSpent}</b>
              </span>
            )}
            {!isCreature && battle.defenderBonus > 0 && (
              <span className="ng-stat-chip bonus">
                <ShieldIcon size={12} color="#38bdf8" />
                <b>+{battle.defenderBonus}</b>
              </span>
            )}
            {battle.defenderDieChoice && (
              <span className="ng-stat-chip axe">
                <AxeIcon size={12} color="#fde047" />
                <b>+{battle.defenderDieChoice.axes}</b>
              </span>
            )}
            {(battle.defenderDieChoice?.skulls ?? 0) > 0 && (
              <span className="ng-stat-chip skull">
                <SkullIcon size={12} />
                <b>{battle.defenderDieChoice!.skulls}</b>
              </span>
            )}
            {battle.defenderUnitsLost ? (
              <span className="ng-stat-chip loss">
                <SkullIcon size={12} />
                <b>−{battle.defenderUnitsLost}</b>
              </span>
            ) : null}
          </div>

          <div className="ng-combatant-total">
            <small>TOTAL</small>
            <b>{liveDefPower}</b>
          </div>
        </div>
      </div>

      {/* Contextual controls */}
      {prompt?.type === 'COMBAT_FOOD' && isMyPrompt && (
        <div className="ng-battle-controls">
          <div className="ng-battle-prompt">
            <b>{prompt.role === 'attacker' ? att.name : defName}</b> — spend Food for <b>+1 Power</b> each (max {prompt.maxFood})
          </div>
          <div className="ng-food-slider-row">
            <input
              type="range"
              className="ng-range"
              min={0}
              max={prompt.maxFood}
              value={combatFood}
              onChange={(e) => setCombatFood(Number(e.target.value))}
            />
            <span className="ng-food-value">
              <FoodIcon size={15} />
              <b>+{combatFood}</b>
            </span>
            <button className="primary ng-cta" onClick={() => onCommitFood(combatFood)}>
              Commit
            </button>
          </div>
        </div>
      )}

      {prompt?.type === 'CHOOSE_DIE_FACE' && isMyPrompt && (
        <div className="ng-battle-controls">
          <div className="ng-battle-prompt">
            Hybrid Die rolled <b>{prompt.face.label}</b> — choose your effect:
          </div>
          <div className="ng-choice-row">
            <button className="primary ng-cta" onClick={() => onChooseDie({ axes: 1, skulls: 0 })}>
              <AxeIcon size={15} color="#15202b" /> +1 Axe (+1 Power)
            </button>
            <button className="ng-danger-btn" onClick={() => onChooseDie({ axes: 0, skulls: 1 })}>
              <SkullIcon size={15} /> +1 Skull (−1 Enemy)
            </button>
          </div>
        </div>
      )}

      {prompt?.type === 'CHOOSE_RETREAT' && isMyPrompt && (
        <div className="ng-battle-controls">
          <div className="ng-battle-prompt">
            Retreat <b>{prompt.survivingUnits}</b> surviving warrior{prompt.survivingUnits === 1 ? '' : 's'}:
          </div>
          <div className="ng-choice-row" style={{ flexWrap: 'wrap' }}>
            {prompt.validTerritoryIds.map((tid) => (
              <button key={tid} onClick={() => onRetreat(tid)}>
                → {state.territories[tid]?.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {isResolved && (
        <div className="ng-winner-bar">
          <strong>{winnerLabel}</strong>
          <button className="primary ng-cta" onClick={onDismiss}>
            Continue
          </button>
        </div>
      )}
    </div>
  );
}
