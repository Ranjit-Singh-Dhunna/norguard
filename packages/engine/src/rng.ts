/** Deterministic Mulberry32 PRNG stored inside GameState.rngState for replayability. */
export function nextRand(rngState: number): { value: number; nextState: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function nextInt(rngState: number, maxExclusive: number): { value: number; nextState: number } {
  const { value, nextState } = nextRand(rngState);
  return { value: Math.floor(value * maxExclusive), nextState };
}

export function shuffle<T>(items: T[], rngState: number): { items: T[]; nextState: number } {
  const copy = [...items];
  let state = rngState;
  for (let i = copy.length - 1; i > 0; i--) {
    const r = nextInt(state, i + 1);
    state = r.nextState;
    const tmp = copy[i]!;
    copy[i] = copy[r.value]!;
    copy[r.value] = tmp;
  }
  return { items: copy, nextState: state };
}
