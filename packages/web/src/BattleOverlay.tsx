import { useState } from 'react';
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
  combatUnits: number;
  setCombatUnits: (v: number) => void;
  onCommitFood: (food: number, units: number) => void;
  onChooseDie: (choice: CombatDieChoice) => void;
  onRetreat: (territoryId: string, count: number) => void;
  onDismiss: () => void;
}

export function BattleOverlay({
  battle,
  state,
  prompt,
  combatFood,
  setCombatFood,
  combatUnits,
  setCombatUnits,
  onCommitFood,
  onChooseDie,
  onRetreat,
  onDismiss,
}: BattleOverlayProps) {
  const [retreatCount, setRetreatCount] = useState<number | null>(null);
  const att = state.players.find((p) => p.id === battle.attackerId)!;
  const attClan = CLANS[att.clanId];
  const isCreature = battle.defenderId === 'creature';
  const defPlayer = isCreature ? null : state.players.find((p) => p.id === battle.defenderId)!;
  const defClan = defPlayer ? CLANS[defPlayer.clanId] : null;
  const cr = isCreature ? state.creatures.find((c) => c.id === battle.creatureId) : null;
  const creatureKind = battle.creatureKind ?? cr?.kind;
  const cdef = creatureKind ? CREATURES[creatureKind] : null;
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

  // Preview uncommitted Food spend live until player clicks Commit!
  const isFoodPrompt = prompt?.type === 'COMBAT_FOOD' && isMyPrompt;
  const isEditingAtk = isFoodPrompt && prompt.role === 'attacker';
  const isEditingDef = isFoodPrompt && prompt.role === 'defender';
  const previewAttackerUnits = isEditingAtk
    ? Math.max(battle.attackerUnits, Math.min(prompt.maxUnits ?? battle.attackerUnits, combatUnits))
    : battle.attackerUnits;
  const attackerFoodLimit = isEditingAtk ? Math.min(prompt.maxFood, previewAttackerUnits + battle.attackerWarchief) : prompt?.type === 'COMBAT_FOOD' ? prompt.maxFood : 0;
  const updateArmyCount = (next: number) => {
    setCombatUnits(next);
    setCombatFood(Math.min(combatFood, next + battle.attackerWarchief));
  };
  const previewAtkFood = isEditingAtk ? combatFood : battle.attackerFoodSpent;
  const previewDefFood = isEditingDef ? combatFood : battle.defenderFoodSpent;
  const atkChiefBonus = (battle.attackerWarchief ?? 0) * 2;
  const defChiefBonus = (battle.defenderWarchief ?? 0) * 2;

  const atkBasePower =
    previewAttackerUnits +
    atkChiefBonus +
    battle.attackerBonus +
    (battle.attackerDieChoice?.axes ?? 0);
  const defBasePower = isCreature
    ? battle.defenderBonus + (battle.defenderDieChoice?.axes ?? 0)
    : battle.defenderUnits +
      defChiefBonus +
      battle.defenderBonus +
      (battle.defenderDieChoice?.axes ?? 0);

  // Live power totals (even before dice resolve, show real-time tug-of-war!)
  const liveAtkPower = battle.attackerTotal ?? (atkBasePower + previewAtkFood);
  const liveDefPower = battle.defenderTotal ?? (isCreature ? defBasePower : defBasePower + previewDefFood);

  const clampFoodFromTotal = (rawTotal: number, basePower: number, maxFood: number) =>
    Math.max(0, Math.min(maxFood, Math.round(rawTotal) - basePower));
  const totalPool = Math.max(1, liveAtkPower + liveDefPower);
  const atkSharePct = Math.max(16, Math.min(84, (liveAtkPower / totalPool) * 100));

  const winnerLabel =
    battle.winner === 'attacker'
      ? isCreature ? `${defName} slain by ${att.name}` : `${att.name} Victorious`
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

      {/* Clean inline battle header with outcome badge (never overlaps top toolbar!) */}
      <div className="ng-battle-head">
        <div className="ng-battle-eyebrow">
          <SwordsIcon size={13} color={isResolved ? (didIWin ? '#8a5a08' : didILose ? '#991b1b' : '#25525e') : '#991b1b'} />
          <span>{isResolved ? (didIWin ? 'VICTORY' : didILose ? 'DEFEAT' : 'RESULT') : 'CLASH'}</span>
        </div>
        <strong className="ng-battle-location">
          {state.territories[battle.territoryId]?.name ?? 'Battlefield'}
        </strong>
        <span className="ng-battle-tie-pill">
          {isResolved ? winnerLabel : 'Ties → DEF'}
        </span>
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
            <span className="ng-role-tag atk">{battle.creatureAttacks ? 'DEF' : 'ATK'}</span>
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
            {battle.attackerUnits > 0 && (
              <span className="ng-stat-chip">
                <SwordsIcon size={12} />
                <b>{battle.attackerUnits}</b>
              </span>
            )}
            {(battle.attackerWarchief ?? 0) > 0 && (
              <span className="ng-stat-chip bonus" title="Kaija (Warchief: 2 STR)">
                <b>Kaija +2</b>
              </span>
            )}
            {previewAtkFood > 0 && (
              <span className="ng-stat-chip food">
                <FoodIcon size={12} />
                <b>+{previewAtkFood}</b>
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
            {(battle.attackerSkullsDealt ?? battle.attackerDieChoice?.skulls ?? 0) > 0 && (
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

          {isEditingAtk ? (
            <div className="ng-combatant-total editable" title={`Edit total strength (${atkBasePower}–${atkBasePower + prompt.maxFood}, 1 Food per +1)`}>
              <button
                type="button"
                className="ng-total-step-btn"
                disabled={combatFood <= 0}
                onClick={() => setCombatFood(Math.max(0, combatFood - 1))}
                aria-label="Decrease army strength"
              >
                −
              </button>
              <div className="ng-total-edit-inner">
                <small>TOTAL</small>
                <input
                  type="number"
                  className="ng-total-input"
                  min={atkBasePower}
                  max={atkBasePower + prompt.maxFood}
                  value={liveAtkPower}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) {
                      setCombatFood(clampFoodFromTotal(n, atkBasePower, prompt.maxFood));
                    }
                  }}
                  aria-label="Army total strength"
                />
              </div>
              <button
                type="button"
                className="ng-total-step-btn"
                disabled={combatFood >= prompt.maxFood}
                onClick={() => setCombatFood(Math.min(prompt.maxFood, combatFood + 1))}
                aria-label="Increase army strength"
              >
                +
              </button>
            </div>
          ) : (
            <div className="ng-combatant-total">
              <small>TOTAL</small>
              <b>{liveAtkPower}</b>
            </div>
          )}
        </div>

        {/* Clean matte center divider badge (replaces glowing orange-red circle!) */}
        <div className={`ng-vs-orb ${isResolved ? 'resolved' : ''}`}>
          <span>{isResolved ? 'DONE' : 'VS'}</span>
        </div>

        {/* DEFENDER */}
        <div
          className={`ng-combatant ${battle.winner === 'defender' || battle.winner === 'creature' ? 'winner animate-win' : battle.winner ? 'loser animate-lose' : ''}`}
          style={{ '--combatant-color': defColor } as React.CSSProperties}
        >
          <div className="ng-combatant-head">
            <span className="ng-combatant-pip" style={{ background: defColor }} />
            <span className="ng-combatant-name">{defName}</span>
            <span className="ng-role-tag def">{battle.creatureAttacks ? 'ATK' : 'DEF'}</span>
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
            {!isCreature && (battle.defenderWarchief ?? 0) > 0 && (
              <span className="ng-stat-chip bonus" title="Kaija (Warchief: 2 STR)">
                <b>Kaija +2</b>
              </span>
            )}
            {!isCreature && previewDefFood > 0 && (
              <span className="ng-stat-chip food">
                <FoodIcon size={12} />
                <b>+{previewDefFood}</b>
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
            {(battle.defenderSkullsDealt ?? battle.defenderDieChoice?.skulls ?? 0) > 0 && (
              <span className="ng-stat-chip skull">
                <SkullIcon size={12} />
                <b>{battle.defenderSkullsDealt ?? battle.defenderDieChoice!.skulls}</b>
              </span>
            )}
            {battle.defenderUnitsLost ? (
              <span className="ng-stat-chip loss">
                <SkullIcon size={12} />
                <b>−{battle.defenderUnitsLost}</b>
              </span>
            ) : null}
          </div>

          {isEditingDef && !isCreature ? (
            <div className="ng-combatant-total editable" title={`Edit total strength (${defBasePower}–${defBasePower + prompt.maxFood}, 1 Food per +1)`}>
              <button
                type="button"
                className="ng-total-step-btn"
                disabled={combatFood <= 0}
                onClick={() => setCombatFood(Math.max(0, combatFood - 1))}
                aria-label="Decrease army strength"
              >
                −
              </button>
              <div className="ng-total-edit-inner">
                <small>TOTAL</small>
                <input
                  type="number"
                  className="ng-total-input"
                  min={defBasePower}
                  max={defBasePower + prompt.maxFood}
                  value={liveDefPower}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) {
                      setCombatFood(clampFoodFromTotal(n, defBasePower, prompt.maxFood));
                    }
                  }}
                  aria-label="Army total strength"
                />
              </div>
              <button
                type="button"
                className="ng-total-step-btn"
                disabled={combatFood >= prompt.maxFood}
                onClick={() => setCombatFood(Math.min(prompt.maxFood, combatFood + 1))}
                aria-label="Increase army strength"
              >
                +
              </button>
            </div>
          ) : (
            <div className="ng-combatant-total">
              <small>TOTAL</small>
              <b>{liveDefPower}</b>
            </div>
          )}
        </div>
      </div>

      {/* Contextual controls */}
      {prompt?.type === 'COMBAT_FOOD' && isMyPrompt && (
        <div className="ng-battle-controls">
          <div className="ng-battle-prompt">
            <b>{prompt.role === 'attacker' ? att.name : defName}</b> — choose your army and spend Food for <b>+1 Power</b> each
          </div>
          {prompt.role === 'attacker' && (prompt.maxUnits ?? battle.attackerUnits) > battle.attackerUnits && (
            <div className="move-stepper ng-battle-army-stepper">
              <button className="move-step-btn" disabled={combatUnits <= battle.attackerUnits} onClick={() => updateArmyCount(Math.max(battle.attackerUnits, combatUnits - 1))}>−</button>
              <div className="move-count-badge"><b>{Math.max(battle.attackerUnits, Math.min(prompt.maxUnits ?? battle.attackerUnits, combatUnits))}</b><small>troops · max {prompt.maxUnits}</small></div>
              <button className="move-step-btn" disabled={combatUnits >= (prompt.maxUnits ?? battle.attackerUnits)} onClick={() => updateArmyCount(Math.min(prompt.maxUnits ?? battle.attackerUnits, Math.max(battle.attackerUnits, combatUnits) + 1))}>+</button>
            </div>
          )}
          <div className="ng-food-slider-row">
            <button
              type="button"
              className="ng-food-step-btn"
              disabled={combatFood <= 0}
              onClick={() => setCombatFood(Math.max(0, combatFood - 1))}
              aria-label="Decrease Food"
            >
              −
            </button>
            <input
              type="range"
              className="ng-range"
              min={0}
              max={attackerFoodLimit}
              value={Math.min(combatFood, attackerFoodLimit)}
              onChange={(e) => setCombatFood(Number(e.target.value))}
            />
            <button
              type="button"
              className="ng-food-step-btn"
              disabled={combatFood >= attackerFoodLimit}
              onClick={() => setCombatFood(Math.min(attackerFoodLimit, combatFood + 1))}
              aria-label="Increase Food"
            >
              +
            </button>
            <span className="ng-food-value">
              <FoodIcon size={15} />
              <b>+{combatFood}</b>
            </span>
            <button className="primary ng-cta" onClick={() => onCommitFood(Math.min(combatFood, attackerFoodLimit), combatUnits)}>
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
            <label>Send {Math.min(retreatCount ?? prompt.survivingUnits, prompt.survivingUnits)} troops
            <input type="range" min={1} max={prompt.survivingUnits} value={Math.min(retreatCount ?? prompt.survivingUnits, prompt.survivingUnits)} onChange={e => setRetreatCount(Number(e.target.value))} />
          </label>
          {prompt.validTerritoryIds.map((tid) => (
              <button key={tid} onClick={() => { onRetreat(tid, Math.min(retreatCount ?? prompt.survivingUnits, prompt.survivingUnits)); setRetreatCount(null); }}>
                → {state.territories[tid]?.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {isResolved && (
        <div className="ng-winner-bar">
          <strong>{winnerLabel}</strong>
          {isCreature && (
            battle.winner === 'creature'
              ? <span>Creature survived · No slay Fame awarded</span>
              : battle.creatureFameAwarded !== undefined && <span>+{battle.creatureFameAwarded} Fame for slaying the creature</span>
          )}
          {battle.noRetreatLosses ? <span>No legal retreat · {battle.noRetreatLosses} survivors lost</span> :
            battle.log.filter(line => line.includes(' retreated ')).map((line, index) => <span key={index}>{line}</span>)}
          {prompt?.type === 'BATTLE_RESULT' && (
            isMyPrompt
              ? <button className="primary ng-cta" onClick={onDismiss}>Continue</button>
              : <span>Waiting for {state.players.find(player => player.id === prompt.playerId)?.name ?? 'the active player'} to continue</span>
          )}
        </div>
      )}
    </div>
  );
}
