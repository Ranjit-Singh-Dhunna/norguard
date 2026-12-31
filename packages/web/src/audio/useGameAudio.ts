import { useEffect, useRef } from 'react';
import type { ProjectedGameState } from '@norguard/shared';
import { soundManager } from './soundManager';

/**
 * Unlocks Web Audio on the first user gesture and triggers warm Nordic music crossfades
 * and tabletop sound effects reactively from state diffs (including neutral moves!).
 */
export function useGameAudio(
  view: ProjectedGameState | null,
  summaryOpen: boolean,
  summaryStepIdx: number,
) {
  const prevRef = useRef<{
    tiles: number;
    buildings: number;
    hand: number;
    year: number;
    battleId: string | null;
    battleStage: string | null;
    atkDie: string | null;
    defDie: string | null;
    closedCount: number;
    phase: string | null;
    unitsSig: string;
    creaturesSig: string;
  } | null>(null);
  const prevSummaryKeyRef = useRef<string>('');
  const lastMoveAtRef = useRef<number>(0);

  useEffect(() => {
    const unlock = () => soundManager.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Automatically crossfade between sunlit Fjord theme and cozy Winter theme
  useEffect(() => {
    const useWinter = Boolean(summaryOpen || view?.phase === 'winter');
    soundManager.setMusicTrack(useWinter ? 'winter' : 'meadow');
  }, [summaryOpen, view?.phase]);

  // Step-synchronized Year Summary cues (Harvest chime -> Winter bell -> Beast move)
  useEffect(() => {
    if (!summaryOpen || !view?.lastYearSummary) {
      prevSummaryKeyRef.current = '';
      return;
    }
    const summary = view.lastYearSummary;
    const key = `${summary.year}:${summaryStepIdx}`;
    if (key === prevSummaryKeyRef.current) return;
    prevSummaryKeyRef.current = key;

    const pLen = summary.players.length;
    const creatureSteps = summary.creatureMoveEvents?.length || Number(summary.creaturesMoved.length > 0);
    if (summaryStepIdx === creatureSteps) {
      soundManager.play('harvest');
    } else if (summaryStepIdx === creatureSteps + pLen) {
      soundManager.play('winter');
    } else if (summaryStepIdx < creatureSteps) {
      soundManager.play('creature_move', { volume: 0.80 });
    }
  }, [summaryOpen, summaryStepIdx, view?.lastYearSummary]);

  // Reactive gameplay SFX driven cleanly by ProjectedGameState transitions
  useEffect(() => {
    if (!view) {
      prevRef.current = null;
      return;
    }

    const battle = view.activeBattle;
    const closedCount = Object.values(view.territories).filter((t) => t.isClosed).length;
    const unitsSig = JSON.stringify({
      u: view.regionUnits,
      w: view.regionWarchief,
    });
    const creaturesSig = view.creatures
      .map((c) => `${c.id}:${c.territoryId}`)
      .sort()
      .join('|');

    const cur = {
      tiles: view.placedTiles.length,
      buildings: view.buildings.length,
      hand: view.yourHand.length,
      year: view.year,
      battleId: battle?.id ?? null,
      battleStage: battle?.stage ?? null,
      atkDie: battle?.attackerDieFace?.id ?? null,
      defDie: battle?.defenderDieFace?.id ?? null,
      closedCount,
      phase: view.phase,
      unitsSig,
      creaturesSig,
    };

    const prev = prevRef.current;
    prevRef.current = cur;
    if (!prev) return;

    const now = performance.now();
    if (cur.tiles > prev.tiles) {
      soundManager.play('tile_place');
    }
    if (cur.buildings > prev.buildings) {
      soundManager.play('build', { delayMs: 90 });
    }
    if (cur.closedCount > prev.closedCount && cur.tiles >= prev.tiles) {
      soundManager.play('territory_close', { delayMs: 260 });
    }
    if (cur.hand > prev.hand) {
      soundManager.play('card_draw', { volume: 0.72 });
    }
    // Any troop move (even into neutral/empty ground or by opponents!)
    if (cur.unitsSig !== prev.unitsSig && cur.tiles === prev.tiles && now - lastMoveAtRef.current > 350 && !cur.battleId) {
      const sameTotal = countUnits(cur.unitsSig) === countUnits(prev.unitsSig);
      if (sameTotal) {
        lastMoveAtRef.current = now;
        soundManager.play('move');
      }
    }
    // Any creature move (including neutral territories, outside Year Summary replay!)
    if (!summaryOpen && cur.creaturesSig !== prev.creaturesSig && cur.tiles === prev.tiles) {
      const prevIds = prev.creaturesSig.split('|').map((s) => s.split(':')[0]).filter(Boolean).join(',');
      const curIds = cur.creaturesSig.split('|').map((s) => s.split(':')[0]).filter(Boolean).join(',');
      if (prevIds === curIds && curIds.length > 0) {
        soundManager.play('creature_move', { volume: 0.78 });
      }
    }
    if (cur.battleId && cur.battleId !== prev.battleId) {
      soundManager.play('battle_start');
    }
    if (cur.atkDie && cur.atkDie !== prev.atkDie) {
      soundManager.play('dice_roll');
      soundManager.play('clash', { delayMs: 680, volume: 0.72 });
    } else if (cur.defDie && cur.defDie !== prev.defDie) {
      soundManager.play('dice_roll');
      soundManager.play('clash', { delayMs: 680, volume: 0.78 });
    }
    if (cur.battleStage === 'resolved' && prev.battleStage !== 'resolved' && battle) {
      const won =
        (battle.winner === 'attacker' && battle.attackerId === view.youId) ||
        (battle.winner === 'defender' && battle.defenderId === view.youId);
      const lost =
        (battle.winner === 'attacker' && battle.defenderId === view.youId) ||
        ((battle.winner === 'defender' || battle.winner === 'creature') && battle.attackerId === view.youId);
      if (won) soundManager.play('victory', { delayMs: 220 });
      else if (lost) soundManager.play('defeat', { delayMs: 220 });
    }
  }, [view, summaryOpen]);
}

function countUnits(sig: string): number {
  try {
    const obj = JSON.parse(sig) as {
      u: Record<string, Record<string, number>>;
      w: Record<string, Record<string, number>>;
    };
    let total = 0;
    for (const m of Object.values(obj.u ?? {})) for (const n of Object.values(m)) total += n;
    for (const m of Object.values(obj.w ?? {})) for (const n of Object.values(m)) total += n;
    return total;
  } catch {
    return 0;
  }
}
