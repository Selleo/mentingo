import { isEqual, isPlainObject } from "lodash-es";
import { useState } from "react";

/** Three-way merge for open forms: preserve typed fields while new AI siblings arrive. */
export function mergeLiveForm(base: unknown, local: unknown, remote: unknown): unknown {
  if (isEqual(local, base)) return remote;
  if (isEqual(remote, base)) return local;
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)) {
    const keyOf = (entry: Record<string, unknown>) => entry?.id ?? entry?.competencyId;
    if ([...base, ...local, ...remote].every((entry) => typeof keyOf(entry) === "string")) {
      const byId = (entries: Record<string, unknown>[]) =>
        new Map(entries.map((entry) => [keyOf(entry), entry]));
      const initial = byId(base);
      const current = byId(local);
      const incoming = byId(remote);
      const result = remote
        .filter((entry) => !initial.has(keyOf(entry)) || current.has(keyOf(entry)))
        .map((entry) => {
          const key = keyOf(entry);
          return current.has(key)
            ? mergeLiveForm(initial.get(key), current.get(key), entry)
            : entry;
        });
      return [
        ...result,
        ...local.filter(
          (entry) => !incoming.has(keyOf(entry)) && !isEqual(initial.get(keyOf(entry)), entry),
        ),
      ];
    }
  }
  if (isPlainObject(base) && isPlainObject(local) && isPlainObject(remote)) {
    const initial = base as Record<string, unknown>,
      current = local as Record<string, unknown>,
      incoming = remote as Record<string, unknown>;
    return Object.fromEntries(
      [...new Set([...Object.keys(current), ...Object.keys(incoming)])].map((key) => [
        key,
        mergeLiveForm(initial[key], current[key], incoming[key]),
      ]),
    );
  }
  return local;
}

export function useLiveDraftForm<Value>(initial: () => Value, remote: Value | undefined) {
  const [value, setValue] = useState(initial);
  const [observed, setObserved] = useState(remote);
  if (remote && !isEqual(remote, observed)) {
    setObserved(remote);
    setValue((local) => mergeLiveForm(observed ?? initial(), local, remote) as Value);
  }
  return [value, setValue] as const;
}
