import type { Option } from 'enterract';

type Key = string | number;

/** Picker options from rows. */
export const options = <T, K extends Key>(rows: readonly T[], key: (r: T) => K, label: (r: T) => string, description?: (r: T) => string | undefined): Option<K>[] =>
  rows.map(r => ({ key: key(r), label: label(r), description: description?.(r) }));
