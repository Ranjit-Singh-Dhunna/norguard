import { useEffect } from 'react';
import type { CreatureMoveEvent, YearSummary } from '@norguard/shared';
import { CLANS, CREATURES } from '@norguard/engine';
import { FameIcon, FoodIcon, SkullIcon, StoneIcon, SwordsIcon, WoodIcon } from './Icons';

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

function formatAbilityWithIcons(note: string) {
  const parts = note.split(/\b(Food|Wood|Stone|Lore|Fame)\b/gi);
  return parts.map((part, i) => {
    const low = part.toLowerCase();
    if (low === 'food') return <FoodIcon key={i} size={11} />;
    if (low === 'wood') return <WoodIcon key={i} size={11} />;
    if (low === 'stone' || low === 'lore') return <StoneIcon key={i} size={11} />;
    if (low === 'fame') return <FameIcon key={i} size={11} />;
    return <span key={i}>{part}</span>;
  });
}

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
    <div className="corner-summary-card ys-card">
      <div className="ys-head">
        <div className="ys-head-left">
          <div className="ys-eyebrow">YEAR {summary.year}</div>
          <h3 className={`ys-phase phase-${cur.kind}`}>
            {cur.kind === 'harvest'
              ? 'Harvest'
              : cur.kind === 'winter'
                ? 'Winter'
                : 'Wild Beasts'}
          </h3>
        </div>
        <div className="ys-head-right">
          <span className="ys-step-pill">
            {safeStepIdx + 1}/{steps.length}
          </span>
          <button className="primary ys-next-btn" onClick={onContinue}>
            {isDone ? 'Next Year' : 'Skip'}
          </button>
        </div>
      </div>

      <div className="ys-list">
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
          const hasAnyGain =
            row.harvestFood > 0 || row.harvestWood > 0 || row.harvestLore > 0 || row.harvestFame > 0;

          return (
            <div
              key={row.playerId}
              className={`ys-row ${isActiveHarvest ? 'active-harvest' : ''} ${isActiveWinter ? (row.tookUnrest ? 'active-unrest' : 'active-winter') : ''}`}
              style={{ '--row-clan': CLANS[row.clanId].color } as React.CSSProperties}
            >
              <div className="ys-player-line">
                <span className="ys-clan-pip" />
                <strong className="ys-player-name">{row.name}</strong>
                {row.clanAbilityNote && harvestReached && (
                  <span className="ys-ability-badge">
                    {formatAbilityWithIcons(row.clanAbilityNote)}
                  </span>
                )}
              </div>

              {harvestReached && (
                <div className="ys-metric-row">
                  <span className="ys-row-tag harvest">Gain</span>
                  <div className="ys-chips">
                    {row.harvestFood > 0 && (
                      <span className="ys-chip food">
                        <FoodIcon size={13} /> +{row.harvestFood}
                      </span>
                    )}
                    {row.harvestWood > 0 && (
                      <span className="ys-chip wood">
                        <WoodIcon size={13} /> +{row.harvestWood}
                      </span>
                    )}
                    {row.harvestLore > 0 && (
                      <span className="ys-chip stone">
                        <StoneIcon size={13} /> +{row.harvestLore}
                      </span>
                    )}
                    {row.harvestFame > 0 && (
                      <span className="ys-chip fame">
                        <FameIcon size={12} /> +{row.harvestFame}
                      </span>
                    )}
                    {!hasAnyGain && <span className="ys-chip muted">None</span>}
                  </div>
                </div>
              )}

              {winterReached && (
                <div className="ys-metric-row">
                  <span className={`ys-row-tag ${row.tookUnrest ? 'danger' : 'winter'}`}>
                    Upkeep
                  </span>
                  <div className="ys-chips">
                    <span className="ys-chip troops">
                      <SwordsIcon size={12} color="#334155" /> {row.unitsAtWinter}
                    </span>
                    <span className="ys-chip food-out">
                      <FoodIcon size={13} /> −{row.paidFood}
                    </span>
                    {row.paidWood > 0 && (
                      <span className="ys-chip wood-out">
                        <WoodIcon size={13} /> −{row.paidWood}
                      </span>
                    )}
                    {row.tookUnrest ? (
                      <span className="ys-chip danger">
                        <SkullIcon size={12} color="#fff1f2" /> Unrest −5 <FameIcon size={11} />
                      </span>
                    ) : (
                      <span className="ys-chip ok">Safe</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {cur.kind === 'creatures' && summary.creaturesMoved.length > 0 && (
          <div className="ys-row active-unrest ys-creature-row">
            <div className="ys-player-line">
              <SkullIcon size={14} color="#be123c" />
              <strong className="ys-player-name">
                {moveEvents[cur.creatureIdx ?? 0]
                  ? CREATURES[moveEvents[cur.creatureIdx ?? 0]!.kind].name
                  : 'Wild Beasts'}
              </strong>
              <span className="ys-step-mini">
                {(cur.creatureIdx ?? 0) + 1}/{Math.max(1, moveEvents.length || summary.creaturesMoved.length)}
              </span>
            </div>
            <div className="ys-creature-text">
              {summary.creaturesMoved[cur.creatureIdx ?? 0] ??
                summary.creaturesMoved.map((m, i) => <div key={i}>{m}</div>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
