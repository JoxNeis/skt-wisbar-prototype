// Database rows use snake_case column names; models use camelCase properties.
export type Row = Record<string, unknown>;

export const toCamel = (key: string) => key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
export const toSnake = (key: string) => key.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);

export function camelize(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out;
}

export function snakeize(data: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined) out[toSnake(k)] = v;
  return out;
}
