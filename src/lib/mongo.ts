export type LeanUser = {
  _id: unknown;
  name?: string;
  email?: string;
};

export function asLeanDoc<T>(value: unknown): T | null {
  if (value == null) return null;
  return value as unknown as T;
}

export function asLeanList<T>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value as unknown as T[];
}
