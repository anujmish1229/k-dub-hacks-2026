// Every pass is checked against NASA's OPERA water map from within 3 days (F1, 0 to 1).
// Where the two disagree on much of the water, the radar's number is not shown at all: a site is only
// opened with a percentage once its median agreement clears MIN_AGREEMENT. Palo Verde, a cattail marsh,
// sits near 0.02. The Paraná Delta sits near 0.5: the radar's "open water" grows from 13,000 to 55,000 ha over two
// months while OPERA stays near 4,000 ha (precision 0.3 to 0.4), which reads as +1,129%; 0.3 let that through.
// Every site we show is 0.63 or more (Atchafalaya is the lowest).
import type { Pass } from "../data";

export const MIN_AGREEMENT = 0.6;

/** Median F1 of the passes that have a check, or null if none do. */
export function agreement(list: Pass[]): number | null {
  const f = list.map((p) => p.measured?.check?.f1).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
  return f.length ? f[Math.floor(f.length / 2)] : null;
}

export const agrees = (list: Pass[]) => {
  const a = agreement(list);
  return a === null || a >= MIN_AGREEMENT;
};
