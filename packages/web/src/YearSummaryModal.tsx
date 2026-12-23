import { useEffect } from 'react';
import type { CreatureMoveEvent, YearSummary } from '@norguard/shared';
import { CLANS, CREATURES } from '@norguard/engine';

export interface CreatureReplayState {
  events: CreatureMoveEvent[];
  activeIndex: number; // -1 = Harvest/Winter (all beasts still at origin), k = beast k animating now
}

interface YearSummaryModalProps {
  summary: YearSummary;
  stepIdx: number;
  onStepChange: (nextIdx: number) => void;
  onContinue: () => void;
}

type StepKind = 'harvest' | 'winter' | 'creatures';

export function YearSummaryModal({
  summary,
  stepIdx,
  onStepChange,
  onContinue,
}: YearSummaryModalProps) {
  const moveEvents = summary.creatureMoveEvents ?? [];
  const creatureSteps =
    moveEvents.length > 0
      ? moveEvents.map((_, ci) => ({ kind: 'creatures' as const, creatureIdx: ci }))
      : summary.creaturesMoved.length > 0
        ? [{ kind: 'creatures' as const, creatureIdx: 0 }]
        : [];
  const steps: Array<{ kind: StepKind; playerIdx?: number; creatureIdx?: number }> = [
    ...summary.players.map((_, i) => ({ kind: 'harvest' as const, playerIdx: i })),
    ...summary.players.map((_, i) => ({ kind: 'winter' as const, playerIdx: i })),
    ...creatureSteps,
  ];

  const safeStepIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));

  useEffect(() => {
    if (safeStepIdx >= steps.length - 1) return;
    const delay = steps[safeStepIdx]?.kind === 'creatures' ? 1650 : 1200;
    const id = window.setTimeout(
      () => onStepChange(Math.min(steps.length - 1, safeStepIdx + 1)),
      delay,
    );
    return () => window.clearTimeout(id);
  }, [safeStepIdx, steps.length, onStepChange]);

  const cur = steps[safeStepIdx]!;
  const isDone = safeStepIdx >= steps.length - 1;

  return (
    <div className="corner-summary-card">
      <div className="corner-summary-head">
        <div>
          <div className="corner-summary-eyebrow">YEAR {summary.year} SUMMARY</div>
          <h3 style={{ margin: 0, fontSize: 15 }}>
            <span className={cur.kind === 'harvest' ? 'phase-harvest' : cur.kind === 'winter' ? 'phase-winter' : 'phase-creatures'}>
              {cur.kind === 'harvest'
                ? 'Harvest Phase'
                : cur.kind === 'winter'
                  ? 'Winter Phase'
                  : 'Creature Phase'}
            </span>
          </h3>
          <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
            Step {stepIdx + 1}/{steps.length}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button className="primary" style={{ fontSize: 10.5, padding: '4px 10px' }} onClick={onContinue}>
            {isDone ? 'Next Year' : 'Close'}
          </button>
        </div>
      </div>

      <div className="corner-summary-list">
          {summary.players.map((row, pIdx) => {
            const harvestReached =
              cur.kind === 'winter' ||
              cur.kind === 'creatures' ||
              (cur.kind === 'harvest' && (cur.playerIdx ?? 0) >= pIdx);
            const winterReached =
              cur.kind === 'creatures' ||
              (cur.kind === 'winter' && (cur.playerIdx ?? 0) >= pIdx);
            const isActiveHarvest = cur.kind === 'harvest' && cur.playerIdx === pIdx;
            const isActiveWinter = cur.kind === 'winter' && cur.playerIdx === pIdx;

            return (
              <div
                key={row.playerId}
                className={`summary-player-row ${isActiveHarvest ? 'pulse-harvest' : ''} ${isActiveWinter ? (row.tookUnrest ? 'pulse-unrest' : 'pulse-winter') : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <span className="clan-dot" style={{ background: CLANS[row.clanId].color }} />
                    {row.name}
                    {row.clanAbilityNote && harvestReached && (
                      <span className="ability-chip">{row.clanAbilityNote}</span>
                    )}
                  </div>
                </div>

                {harvestReached && (
                  <div className="step-detail harvest-text">
                    Gained: <b>+{row.harvestFood}F</b> · <b>+{row.harvestWood}W</b> · <b>+{row.harvestLore}S</b> ·{' '}
                    <b>+{row.harvestFame}★</b>
                    {row.closedFame > 0 ? ` (incl. +${row.closedFame}★ closed)` : ''}
                  </div>
                )}

                {winterReached && (
                  <div className={`step-detail ${row.tookUnrest ? 'unrest-text' : 'winter-text'}`}>
                    Lost ({row.unitsAtWinter} units):{' '}
                    <b>−{row.paidFood}F{row.paidWood > 0 ? ` −${row.paidWood}W` : ''}</b>
                    {row.tookUnrest ? ' → Took 1 Unrest (-5★)!' : ' · Survived!'}
                  </div>
                )}
              </div>
            );
          })}

          {cur.kind === 'creatures' && summary.creaturesMoved.length > 0 && (
            <div className="summary-player-row pulse-unrest">
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                Creature Phase ({(cur.creatureIdx ?? 0) + 1}/{Math.max(1, moveEvents.length || summary.creaturesMoved.length)})
              </div>
              {moveEvents[cur.creatureIdx ?? 0] ? (
                <div style={{ fontSize: 13, color: '#fde6c4' }}>
                  <b>{CREATURES[moveEvents[cur.creatureIdx ?? 0]!.kind].name}</b>{' '}
                  is stalking across the fjord…
                  {summary.creaturesMoved[cur.creatureIdx ?? 0] && (
                    <div style={{ fontSize: 11, color: '#fca5a5', marginTop: 3 }}>
                      {summary.creaturesMoved[cur.creatureIdx ?? 0]}
                    </div>
                  )}
                </div>
              ) : (
                summary.creaturesMoved.map((msg, i) => (
                  <div key={i} style={{ fontSize: 12, color: '#fecaca' }}>
                    • {msg}
                  </div>
                ))
              )}
            </div>
          )}
      </div>
    </div>
  );
}
