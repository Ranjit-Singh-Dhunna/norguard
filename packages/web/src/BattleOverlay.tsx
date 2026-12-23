import type { ActiveBattle, CombatDieChoice, PendingPrompt, ProjectedGameState } from '@norguard/shared';
import { CLANS, CREATURES } from '@norguard/engine';
import { DiceRoller3D } from './DiceRoller3D';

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

  const isResolved = battle.stage === 'resolved' || prompt?.type === 'BATTLE_RESULT';
  const isMyPrompt = prompt?.playerId === state.youId;

  const winnerLabel =
    battle.winner === 'attacker'
      ? `${att.name} Wins!`
      : battle.winner === 'creature'
        ? `${defName} Wins${battle.attackerTotal === battle.defenderTotal ? ' (Tie → Defender)' : ''}`
        : `${defName} Wins${battle.attackerTotal === battle.defenderTotal ? ' (Tie → Defender)' : ''}`;

  return (
    <div className="battle-arena">
      <div className="battle-arena-head">
        <span className="battle-eyebrow">CLASH</span>
        <strong>{state.territories[battle.territoryId]?.name ?? 'Battlefield'}</strong>
        <span className="battle-tie-note">Ties → Defender</span>
      </div>

      {/* Two side-by-side 3D Combat Dice + Clash Cloud burst */}
      <div className="battle-dice-grid">
        <div className={`battle-side ${battle.winner === 'attacker' ? 'winner' : ''}`}>
          <div className="battle-side-name">
            <span className="clan-dot" style={{ background: attClan.color }} />
            <span>{att.name} (ATK)</span>
          </div>
          <DiceRoller3D
            faceId={battle.attackerDieFace?.id ?? 'die_0'}
            rollKey={`${battle.id}-atk-${battle.attackerDieFace?.id ?? 'pending'}`}
            label={
              battle.attackerDieFace
                ? battle.attackerDieChoice
                  ? `${battle.attackerDieFace.label}`
                  : 'Choose face!'
                : 'Awaiting roll'
            }
            size={48}
          />
          <div className="battle-stats">
            <div>Units: <b>{battle.attackerUnits}</b>{battle.attackerUnitsLost ? <span className="loss"> −{battle.attackerUnitsLost}💀</span> : null}</div>
            <div>Food: <b>+{battle.attackerFoodSpent}</b> · Bonus: <b>+{battle.attackerBonus}</b></div>
            {battle.attackerDieChoice && (
              <div>
                Die: <b>+{battle.attackerDieChoice.axes}🪓</b>
                {battle.attackerDieChoice.skulls > 0 ? <span className="loss"> / {battle.attackerDieChoice.skulls}💀</span> : null}
              </div>
            )}
            {battle.attackerTotal !== undefined && (
              <div className="battle-total">Total: <b>{battle.attackerTotal}</b></div>
            )}
          </div>
        </div>

        <div className={`battle-clash-badge ${isResolved ? 'burst' : ''}`}>
          <span>⚔</span>
          <small>{isResolved ? 'CLASH' : 'VS'}</small>
        </div>

        <div className={`battle-side ${battle.winner === 'defender' || battle.winner === 'creature' ? 'winner' : ''}`}>
          <div className="battle-side-name">
            <span className="clan-dot" style={{ background: defClan?.color ?? '#991b1b' }} />
            <span>{defName} (DEF)</span>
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
            size={48}
          />
          <div className="battle-stats">
            {isCreature ? (
              <div>STR: <b>{battle.defenderBonus}</b> · No Skull casualties</div>
            ) : (
              <div>Units: <b>{battle.defenderUnits}</b>{battle.defenderUnitsLost ? <span className="loss"> −{battle.defenderUnitsLost}💀</span> : null}</div>
            )}
            {!isCreature && (
              <div>Food: <b>+{battle.defenderFoodSpent}</b> · DEF: <b>+{battle.defenderBonus}</b></div>
            )}
            {battle.defenderDieChoice && (
              <div>
                Die: <b>+{battle.defenderDieChoice.axes}🪓</b>
                {battle.defenderDieChoice.skulls > 0 ? <span className="loss"> / {battle.defenderDieChoice.skulls}💀</span> : null}
              </div>
            )}
            {battle.defenderTotal !== undefined && (
              <div className="battle-total">Total: <b>{battle.defenderTotal}</b></div>
            )}
          </div>
        </div>
      </div>

      {/* Contextual controls */}
      {prompt?.type === 'COMBAT_FOOD' && isMyPrompt && (
        <div className="battle-controls">
          <div className="battle-prompt-label">
            {prompt.role === 'attacker' ? att.name : defName}: spend Food (+1 STR each, max {prompt.maxFood})
          </div>
          <div className="battle-food-row">
            <input
              type="range"
              min={0}
              max={prompt.maxFood}
              value={combatFood}
              onChange={(e) => setCombatFood(Number(e.target.value))}
            />
            <button className="primary" onClick={() => onCommitFood(combatFood)}>
              Commit {combatFood} Food
            </button>
          </div>
        </div>
      )}

      {prompt?.type === 'CHOOSE_DIE_FACE' && isMyPrompt && (
        <div className="battle-controls">
          <div className="battle-prompt-label">
            Hybrid Die rolled (<b>{prompt.face.label}</b>): choose:
          </div>
          <div className="battle-choice-row">
            <button className="primary" onClick={() => onChooseDie({ axes: 1, skulls: 0 })}>
              +1 Axe (+1 STR)
            </button>
            <button onClick={() => onChooseDie({ axes: 0, skulls: 1 })}>
              +1 Skull (−1 Enemy Unit)
            </button>
          </div>
        </div>
      )}

      {prompt?.type === 'CHOOSE_RETREAT' && isMyPrompt && (
        <div className="battle-controls">
          <div className="battle-prompt-label">
            Retreat {prompt.survivingUnits} surviving unit(s) (normal border only):
          </div>
          <div className="battle-choice-row" style={{ flexWrap: 'wrap' }}>
            {prompt.validTerritoryIds.map((tid) => (
              <button key={tid} onClick={() => onRetreat(tid)}>
                → {state.territories[tid]?.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {isResolved && (
        <div className="battle-winner-bar">
          <strong>{winnerLabel}</strong>
          <button className="primary" onClick={onDismiss}>
            Continue
          </button>
        </div>
      )}
    </div>
  );
}
