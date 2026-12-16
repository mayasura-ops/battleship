import { remainingShips } from './engine';
import type { PlayerState, ShotResult } from './types';

/**
 * Shared turn-rules helper used by BOTH the offline reducer and the online
 * room service, so the two paths cannot drift (Sprint C).
 *
 * - Classic (no salvo): turn passes after every shot, unless extra-shot is on
 *   and the shot was a hit or sunk (not the winning shot) — then the shooter
 *   keeps the turn.
 * - Salvo: extra-shot is ignored/overridden. The turn is kept while quota
 *   shots remain, then passes.
 */

export interface TurnRulesInput {
  salvo: boolean;
  extraShot: boolean;
  result: ShotResult;
  /** Salvo shots left AFTER this shot (0 in classic). */
  salvoShotsLeftAfter: number;
  salvoQuota: number;
}

export interface TurnDecision {
  keepTurn: boolean;
  passTurn: boolean;
  extraShotGranted: boolean;
  reason: 'win' | 'salvo-continue' | 'salvo-exhausted' | 'extra-shot' | 'pass';
}

export function turnDecisionAfterShot(input: TurnRulesInput): TurnDecision {
  if (input.result.type === 'win') {
    return { keepTurn: false, passTurn: false, extraShotGranted: false, reason: 'win' };
  }
  if (input.salvo) {
    // Salvo overrides extra-shot entirely.
    if (input.salvoShotsLeftAfter > 0) {
      return { keepTurn: true, passTurn: false, extraShotGranted: false, reason: 'salvo-continue' };
    }
    return { keepTurn: false, passTurn: true, extraShotGranted: false, reason: 'salvo-exhausted' };
  }
  if (
    input.extraShot &&
    (input.result.type === 'hit' || input.result.type === 'sunk')
  ) {
    return { keepTurn: true, passTurn: false, extraShotGranted: true, reason: 'extra-shot' };
  }
  return { keepTurn: false, passTurn: true, extraShotGranted: false, reason: 'pass' };
}

/** Salvo quota snapshot: shooter's own unsunk ships, capped by defender unknown cells. */
export function salvoQuotaForPlayers(
  players: readonly [PlayerState, PlayerState] | readonly PlayerState[],
  shooter: 0 | 1,
): number {
  const shooterPlayer = players[shooter] as PlayerState;
  const defenderPlayer = players[(1 - shooter) as 0 | 1] as PlayerState;
  const unknown = defenderPlayer.knowledge.flat().filter((c) => c === 'unknown').length;
  return Math.min(remainingShips(shooterPlayer).length, unknown);
}

export function canEndTurnEarly(input: {
  salvo: boolean;
  salvoQuota: number;
  salvoShotsLeft: number;
}): boolean {
  if (!input.salvo) return false;
  const fired = (input.salvoQuota ?? 0) - (input.salvoShotsLeft ?? 0);
  return fired >= 1;
}
