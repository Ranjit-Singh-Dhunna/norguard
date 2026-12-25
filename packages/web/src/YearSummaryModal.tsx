import { useEffect } from 'react';
import type { CreatureMoveEvent, YearSummary } from '@norguard/shared';
import { CLANS, CREATURES } from '@norguard/engine';
import { FameIcon, FoodIcon, SkullIcon, StoneIcon, SwordsIcon, WoodIcon } from './Icons';

export interface CreatureReplayState {
  events: CreatureMoveEvent[];
  activeIndex: number;
}

interface YearSummaryModalProps {
  summary: YearSummary;
  stepIdx: number;
  onStepChange: (nextIdx: number) => void;
  onContinue: () => void;
}

type StepKind = 'harvest' | 'winter' | 'creatures';

function formatAbility(note: string) {
  const clean = note.replace(/Ability:\s*/i, '').trim();
  const parts = clean.split(/\b(Food|Wood|Stone|Lore|Fame)\b/gi);
  return parts.map((part, i) => {
    const low = part.toLowerCase();
    if (low === 'food') return <FoodIcon key={i} size={12} />;
    if (low === 'wood') return <WoodIcon key={i} size={12} />;
    if (low === 'stone' || low === 'lore') return <StoneIcon key={i} size={12} />;
    if (low === 'fame') return <FameIcon key={i} size={12} />;
    return <span key={i}>{part}</span>;
  });
}

function formatCreatureMessage(raw: string, ev?: CreatureMoveEvent): string {
  if (!raw && ev) {
    return `${CREATURES[ev.kind].name} moved toward nearby warriors.`;
  }
  // Convert cryptic "Wolf → Amber Meadow (Grove) +2" into plain English!
  const arrowMatch = raw.match(/^([^→]+?)→\s*([^+(]+?)(?:\s*\([^)]*\))?(?:\s*\+\d+)?$/);
  if (arrowMatch) {
    const beast = arrowMatch[1]!.trim();
    const dest = arrowMatch[2]!.trim();
    return `${beast} moved to ${dest}`;
  }
  return raw;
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
          <h3 className={`ys-phase phase-${cur.kind}`}>
            {cur.kind === 'harvest'
              ? 'Harvest'
              : cur.kind === 'winter'
                ? `End of Year ${summary.year}`
                : 'Wild Beasts'}
          </h3>
        </div>
        <button className="primary ys-next-btn" onClick={onContinue}>
          {isDone ? 'Next Year' : 'Skip'}
        </button>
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
          const hasAnyGain =
            row.harvestFood > 0 || row.harvestWood > 0 || row.harvestLore > 0 || row.harvestFame > 0;
          const isFreeUpkeep = !row.tookUnrest && row.paidFood === 0 && row.paidWood === 0;
          const bearSavedWinter = Boolean(row.clanAbilityNote?.includes('Bear') && row.unitsAtWinter >= 4);
          const clanColor = CLANS[row.clanId].color;

          return (
            <div key={row.playerId} className="ys-section">
              <div className="ys-player-line">
                <span className="ys-clan-pip" style={{ background: clanColor }} />
                <strong className="ys-player-name">{row.name}</strong>
                {row.clanAbilityNote && harvestReached && (
                  <span className="ys-ability-note">{formatAbility(row.clanAbilityNote)}</span>
                )}
              </div>

              {harvestReached && (
                <div className="ys-line">
                  <span className="ys-label">Harvest</span>
                  <div className="ys-values">
                    {row.harvestFood > 0 && (
                      <span className="ys-val"><FoodIcon size={14} /> +{row.harvestFood}</span>
                    )}
                    {row.harvestWood > 0 && (
                      <span className="ys-val"><WoodIcon size={14} /> +{row.harvestWood}</span>
                    )}
                    {row.harvestLore > 0 && (
                      <span className="ys-val"><StoneIcon size={14} /> +{row.harvestLore}</span>
                    )}
                    {row.harvestFame > 0 && (
                      <span className="ys-val"><FameIcon size={13} /> +{row.harvestFame}</span>
                    )}
                    {!hasAnyGain && <span className="ys-muted">Nothing gained</span>}
                  </div>
                </div>
              )}

              {winterReached && (
                <div className="ys-line">
                  <span className="ys-label">Winter</span>
                  <div className="ys-values">
                    {row.tookUnrest ? (
                      <span className="ys-val-danger">
                        <SkullIcon size={13} color="#a61e29" /> Couldn&apos;t feed {row.unitsAtWinter} <SwordsIcon size={13} color="#a61e29" /> · Unrest (−5 <FameIcon size={12} />)
                      </span>
                    ) : isFreeUpkeep ? (
                      <span className="ys-text-ok">
                        <span className="ys-inline">{row.unitsAtWinter} <SwordsIcon size={13} /></span> · {bearSavedWinter ? <span className="ys-inline">Bear saved 1 <FoodIcon size={12} /> → 0 upkeep</span> : 'No upkeep'}
                      </span>
                    ) : (
                      <span className="ys-text-plain">
                        <span>Paid</span>
                        {row.paidFood > 0 && (
                          <span className="ys-inline"><FoodIcon size={14} /> {row.paidFood}</span>
                        )}
                        {row.paidFood > 0 && row.paidWood > 0 && <span>&amp;</span>}
                        {row.paidWood > 0 && (
                          <span className="ys-inline"><WoodIcon size={14} /> {row.paidWood}</span>
                        )}
                        <span>for</span>
                        <span className="ys-inline">{row.unitsAtWinter} <SwordsIcon size={13} /></span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {cur.kind === 'creatures' && summary.creaturesMoved.length > 0 && (
          <div className="ys-section ys-beast-section">
            <div className="ys-player-line">
              <SkullIcon size={14} color="#a61e29" />
              <strong className="ys-player-name" style={{ color: '#7f1d28' }}>
                {moveEvents[cur.creatureIdx ?? 0]
                  ? CREATURES[moveEvents[cur.creatureIdx ?? 0]!.kind].name
                  : 'Wild Beasts'}
              </strong>
              <span className="ys-beast-count">
                {(cur.creatureIdx ?? 0) + 1} of {Math.max(1, moveEvents.length || summary.creaturesMoved.length)}
              </span>
            </div>
            <div className="ys-beast-msg">
              {formatCreatureMessage(
                summary.creaturesMoved[cur.creatureIdx ?? 0] ?? '',
                moveEvents[cur.creatureIdx ?? 0],
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
