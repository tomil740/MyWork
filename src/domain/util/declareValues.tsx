import { DECLARE_TYPES, type DeclareType } from "../models/DeclareType";

export type DeclareValues = Record<DeclareType, number>;

type RawDeclare<D> = { date: D; uid?: string } & Partial<
  Record<DeclareType, unknown>
>;

export type NormalizedDeclare<D> = { date: D; uid?: string } & DeclareValues;

// Old documents have no learning/evaluation fields; anything that is not a finite number counts as 0.
export function toHours(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function getDeclareValues(
  raw: Partial<Record<DeclareType, unknown>>
): DeclareValues {
  const values = {} as DeclareValues;
  for (const type of DECLARE_TYPES) {
    values[type] = toHours(raw[type]);
  }
  return values;
}

export function normalizeDeclare<D>(raw: RawDeclare<D>): NormalizedDeclare<D> {
  const normalized: NormalizedDeclare<D> = {
    date: raw.date,
    ...getDeclareValues(raw),
  };
  if (raw.uid !== undefined) {
    normalized.uid = raw.uid;
  }
  return normalized;
}

export function getDayTotal(d: Partial<Record<DeclareType, unknown>>): number {
  return DECLARE_TYPES.reduce((sum, type) => sum + toHours(d[type]), 0);
}
