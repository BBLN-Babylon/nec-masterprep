export function calcContinuousCircuitAmps(continuousAmps: number, nonContinuousAmps: number): number {
  return Number((continuousAmps * 1.25 + nonContinuousAmps).toFixed(2));
}

export const BOX_FILL_VOLUME_CU_IN: Record<number, number> = {
  14: 2.0,
  12: 2.25,
  10: 2.5,
  8: 3.0,
  6: 5.0,
};

export interface BoxFillInput {
  awg: 14 | 12 | 10 | 8 | 6;
  conductors: number;
  deviceYokes: number;
  hasInternalClamps: boolean;
  hasEquipmentGrounds: boolean;
}

export function calcBoxFillCuIn(input: BoxFillInput): number {
  const unit = BOX_FILL_VOLUME_CU_IN[input.awg];
  const totalCount =
    input.conductors +
    input.deviceYokes * 2 +
    (input.hasInternalClamps ? 1 : 0) +
    (input.hasEquipmentGrounds ? 1 : 0);
  return Number((totalCount * unit).toFixed(2));
}

export interface VoltageDropInput {
  phase: 1 | 3;
  material: "copper" | "aluminum";
  currentAmps: number;
  lengthFeet: number;
  circularMils: number;
  systemVoltage: number;
}

export function calcVoltageDrop(input: VoltageDropInput): {
  voltsDropped: number;
  percentDrop: number;
  passesBranch3Percent: boolean;
} {
  const K = input.material === "copper" ? 12.9 : 21.2;
  const multiplier = input.phase === 1 ? 2 : 1.732;
  const voltsDropped = (multiplier * K * input.currentAmps * input.lengthFeet) / input.circularMils;
  const percentDrop = (voltsDropped / input.systemVoltage) * 100;
  return {
    voltsDropped: Number(voltsDropped.toFixed(2)),
    percentDrop: Number(percentDrop.toFixed(2)),
    passesBranch3Percent: percentDrop <= 3.0,
  };
}

export function calcMotorSizing(tableFLC: number, nameplateFLA: number, serviceFactor = 1.15) {
  return {
    minConductorAmps: Number((tableFLC * 1.25).toFixed(2)),
    maxOverloadAmps: Number((nameplateFLA * (serviceFactor >= 1.15 ? 1.25 : 1.15)).toFixed(2)),
    maxInverseTimeBreakerAmps: Number((tableFLC * 2.5).toFixed(2)),
    maxDualElementFuseAmps: Number((tableFLC * 1.75).toFixed(2)),
  };
}

/**
 * Common metal box volumes from Table 314.16(A) — used to turn a calculated
 * box-fill volume into an actual box you can buy.
 */
export const STANDARD_BOXES_314_16A: { label: string; cuIn: number }[] = [
  { label: '3" × 2" × 2½" device box', cuIn: 12.5 },
  { label: '3" × 2" × 3½" device box', cuIn: 18.0 },
  { label: '4" × 1½" square box', cuIn: 18.0 },
  { label: '4" × 2⅛" octagonal box', cuIn: 21.5 },
  { label: '4-11/16" × 1½" square box', cuIn: 25.5 },
  { label: '4" × 2⅛" square box', cuIn: 30.3 },
  { label: '4-11/16" × 2⅛" square box', cuIn: 42.0 },
];

/** Smallest standard Table 314.16(A) box that holds the required volume. */
export function smallestStandardBox(
  requiredCuIn: number
): { label: string; cuIn: number } | null {
  const sorted = [...STANDARD_BOXES_314_16A].sort((a, b) => a.cuIn - b.cuIn);
  return sorted.find((b) => b.cuIn >= requiredCuIn) ?? null;
}
