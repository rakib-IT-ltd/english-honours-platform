import type { ScopeChoice } from '../types/admin';

const same = (a: ScopeChoice, b: ScopeChoice) => a.courseId === b.courseId && a.bookId === b.bookId;

export function hasScope(chosen: readonly ScopeChoice[], scope: ScopeChoice): boolean {
  return chosen.some((entry) => same(entry, scope));
}

/** Ticks or unticks one place. Ticking a whole course replaces its single books (the course covers them). */
export function toggleScope(
  chosen: readonly ScopeChoice[],
  scope: ScopeChoice,
  on: boolean,
): ScopeChoice[] {
  const without = chosen.filter((entry) => !same(entry, scope));
  if (!on) return without;
  if (scope.bookId === null) {
    return [...without.filter((entry) => entry.courseId !== scope.courseId), scope];
  }
  return [...without, scope];
}
