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
