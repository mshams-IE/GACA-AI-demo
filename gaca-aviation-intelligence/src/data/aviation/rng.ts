/** Deterministic pseudo-random numbers (mulberry32) so every build produces identical data. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Stable 32-bit hash of a string, used to seed per-entity streams. */
export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Approximately normal noise (sum of uniforms), mean 0, sd 1. */
export function gauss(r: () => number) {
  return r() + r() + r() + r() + r() + r() - 3
}

export const round = (x: number, step = 1) => Math.round(x / step) * step
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
