export const SPOTTER = Object.freeze({
  OFF: 0,
  CLEAR: 1,
  LEFT: 2,
  RIGHT: 3,
  BOTH: 4,
  TWO_LEFT: 5,
  TWO_RIGHT: 6,
});

const DEFAULT_TRACK_LENGTH_M = 5000;
const DEFAULT_CAR_LENGTH_M = 4.6;
const DEFAULT_RANGE_M = 15;

function number(value, fallback = 0) {
  const scalar = Array.isArray(value) && value.length === 1 ? value[0] : value;
  return Number.isFinite(Number(scalar)) ? Number(scalar) : fallback;
}

export function parseTrackLength(value, fallback = DEFAULT_TRACK_LENGTH_M) {
  if (Number.isFinite(Number(value))) {
    const raw = Number(value);
    return raw > 100 ? raw : raw * 1000;
  }
  const text = String(value || "").trim().toLowerCase().replace(",", ".");
  const amount = Number.parseFloat(text);
  if (!Number.isFinite(amount) || amount <= 0) return fallback;
  if (text.includes("mi")) return amount * 1609.344;
  if (text.includes("km")) return amount * 1000;
  return amount > 100 ? amount : amount * 1000;
}

export function playerCarIndex(driverInfo) {
  return Math.trunc(number(driverInfo?.DriverCarIdx, -1));
}

export function wrappedLapDelta(opponentPct, playerPct) {
  let delta = number(opponentPct) - number(playerPct);
  if (delta > 0.5) delta -= 1;
  if (delta < -0.5) delta += 1;
  return delta;
}

export function spotterCounts(value) {
  switch (Math.trunc(number(value))) {
    case SPOTTER.LEFT:
      return { left: 1, right: 0, label: "CAR LEFT" };
    case SPOTTER.RIGHT:
      return { left: 0, right: 1, label: "CAR RIGHT" };
    case SPOTTER.BOTH:
      return { left: 1, right: 1, label: "THREE WIDE" };
    case SPOTTER.TWO_LEFT:
      return { left: 2, right: 0, label: "TWO LEFT" };
    case SPOTTER.TWO_RIGHT:
      return { left: 0, right: 2, label: "TWO RIGHT" };
    default:
      return { left: 0, right: 0, label: "CLEAR" };
  }
}

function isAvailableCar(index, surfaces, onPitRoad, playerOnPitRoad) {
  if (number(surfaces?.[index], -1) < 0) return false;
  if (Array.isArray(onPitRoad) && Boolean(onPitRoad[index]) !== playerOnPitRoad) return false;
  return true;
}

export function opponentDeltas(telemetry, {
  trackLengthM = parseTrackLength(telemetry?.WeekendInfo?.TrackLength),
  maxDistanceM = 25,
} = {}) {
  const lapDistances = telemetry?.CarIdxLapDistPct;
  const playerIndex = playerCarIndex(telemetry?.DriverInfo);
  if (!Array.isArray(lapDistances) || playerIndex < 0 || playerIndex >= lapDistances.length) return [];

  const playerPct = number(lapDistances[playerIndex], -1);
  if (playerPct < 0) return [];
  const surfaces = telemetry?.CarIdxTrackSurface;
  const onPitRoad = telemetry?.CarIdxOnPitRoad;
  const playerOnPitRoad = Boolean(onPitRoad?.[playerIndex]);

  return lapDistances.flatMap((lapPct, carIdx) => {
    if (carIdx === playerIndex || number(lapPct, -1) < 0) return [];
    if (!isAvailableCar(carIdx, surfaces, onPitRoad, playerOnPitRoad)) return [];
    const distanceM = wrappedLapDelta(lapPct, playerPct) * trackLengthM;
    if (Math.abs(distanceM) > maxDistanceM) return [];
    return [{ carIdx, distanceM }];
  }).sort((a, b) => Math.abs(a.distanceM) - Math.abs(b.distanceM));
}

export function assignSideCars(candidates, carLeftRight, carLengthM = DEFAULT_CAR_LENGTH_M) {
  const counts = spotterCounts(carLeftRight);
  const nearby = candidates.slice(0, counts.left + counts.right);

  const left = [];
  const right = [];
  for (const car of nearby) {
    if (left.length < counts.left && right.length < counts.right) {
      (left.length <= right.length ? left : right).push(car);
    } else if (left.length < counts.left) {
      left.push(car);
    } else if (right.length < counts.right) {
      right.push(car);
    }
  }

  return { left, right, label: counts.label };
}

export function sideCarTop(distanceM, carLengthM = DEFAULT_CAR_LENGTH_M) {
  const normalized = Math.max(0, Math.min(1, (number(distanceM) + carLengthM) / 10));
  return 201.6 - 98 * normalized;
}

export function sensorInset(distanceM, {
  carLengthM = DEFAULT_CAR_LENGTH_M,
  rangeM = DEFAULT_RANGE_M,
} = {}) {
  if (distanceM === null || distanceM === undefined || distanceM === "") return 100;
  if (!Number.isFinite(Number(distanceM))) return 100;
  const inset = (Math.abs(Number(distanceM)) - carLengthM) / rangeM * 50 + 50;
  return Math.max(50, Math.min(100, inset));
}

export function computeRadarState(telemetry = {}, {
  carLengthM = DEFAULT_CAR_LENGTH_M,
  rangeM = DEFAULT_RANGE_M,
} = {}) {
  const candidates = opponentDeltas(telemetry, {
    maxDistanceM: rangeM + carLengthM,
  });
  const front = candidates.filter((car) => car.distanceM > 0);
  const rear = candidates.filter((car) => car.distanceM < 0);
  const frontDistanceM = front.length ? front[0].distanceM : null;
  const rearDistanceM = rear.length ? Math.abs(rear[0].distanceM) : null;
  // Match Kapps' native Car Left Right behavior: select the nearest car again
  // on every telemetry frame. Persisting a CarIdx can retain a stale entry
  // while the spotter remains active and freeze the warning in one position.
  const sides = assignSideCars(candidates, telemetry.CarLeftRight, carLengthM);
  const active = frontDistanceM !== null || rearDistanceM !== null ||
    sides.left.length > 0 || sides.right.length > 0;

  return {
    active,
    frontDistanceM,
    rearDistanceM,
    frontInset: sensorInset(frontDistanceM, { carLengthM, rangeM }),
    rearInset: sensorInset(rearDistanceM, { carLengthM, rangeM }),
    left: sides.left.map((car) => ({ ...car, top: sideCarTop(car.distanceM, carLengthM) })),
    right: sides.right.map((car) => ({ ...car, top: sideCarTop(car.distanceM, carLengthM) })),
    spotterLabel: sides.label,
  };
}
