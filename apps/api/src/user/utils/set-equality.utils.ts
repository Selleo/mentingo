/** True when both lists hold the same distinct values, in any order and with any repeats. */
export function haveSameDistinctValues<Value>(currentValues: Value[], nextValues: Value[]) {
  const current = new Set(currentValues);
  const next = new Set(nextValues);

  return current.size === next.size && [...current].every((value) => next.has(value));
}
