import test from "node:test";
import assert from "node:assert/strict";
import {
  SPOTTER,
  assignSideCars,
  computeRadarState,
  parseTrackLength,
  sensorInset,
  sideCarTop,
  spotterCounts,
  wrappedLapDelta,
} from "../src/engine.js";
import { hasTelemetryData } from "../src/kapps-client.js";

test("parses iRacing track lengths", () => {
  assert.equal(parseTrackLength("4.2 km"), 4200);
  assert.equal(Math.round(parseTrackLength("2.5 mi")), 4023);
  assert.equal(parseTrackLength(5100), 5100);
});

test("wraps lap distance around start/finish", () => {
  assert.ok(Math.abs(wrappedLapDelta(0.002, 0.998) - 0.004) < 1e-10);
  assert.ok(Math.abs(wrappedLapDelta(0.998, 0.002) + 0.004) < 1e-10);
});

test("maps iRacing spotter states", () => {
  assert.deepEqual(spotterCounts(SPOTTER.BOTH), { left: 1, right: 1, label: "THREE WIDE" });
  assert.deepEqual(spotterCounts(SPOTTER.TWO_LEFT), { left: 2, right: 0, label: "TWO LEFT" });
  assert.equal(spotterCounts(SPOTTER.CLEAR).label, "CLEAR");
});

test("assigns overlapping cars to the requested sides", () => {
  const cars = [
    { carIdx: 2, distanceM: 1 },
    { carIdx: 7, distanceM: -2 },
  ];
  const sides = assignSideCars(cars, SPOTTER.BOTH);
  assert.equal(sides.left.length, 1);
  assert.equal(sides.right.length, 1);
});

test("matches RaceLab sensor and side-position geometry", () => {
  assert.equal(sensorInset(4.6), 50);
  assert.equal(sensorInset(19.6), 100);
  assert.equal(sideCarTop(-4.6), 201.6);
  assert.equal(sideCarTop(5.4), 103.6);
  assert.ok(Math.abs(sideCarTop(0) - 156.52) < 1e-10);
});

test("computes front, rear, and side proximity from Kapps telemetry", () => {
  const trackLength = 5000;
  const telemetry = {
    CarLeftRight: SPOTTER.LEFT,
    DriverInfo: { DriverCarIdx: 0 },
    WeekendInfo: { TrackLength: "5 km" },
    CarIdxLapDistPct: [0.5, 0.5 + 2 / trackLength, 0.5 + 10 / trackLength, 0.5 - 8 / trackLength],
    CarIdxTrackSurface: [3, 3, 3, 3],
    CarIdxOnPitRoad: [false, false, false, false],
  };
  const state = computeRadarState(telemetry);
  assert.equal(state.left.length, 1);
  assert.ok(Math.abs(state.frontDistanceM - 2) < 1e-8);
  assert.ok(Math.abs(state.rearDistanceM - 8) < 1e-8);
  assert.equal(state.active, true);
});

test("ignores cars outside the configured range", () => {
  const telemetry = {
    CarLeftRight: SPOTTER.CLEAR,
    DriverInfo: { DriverCarIdx: 0 },
    WeekendInfo: { TrackLength: "5 km" },
    CarIdxLapDistPct: [0.5, 0.51],
    CarIdxTrackSurface: [3, 3],
  };
  assert.equal(computeRadarState(telemetry).active, false);
});

test("recognizes telemetry received without a Kapps connected edge", () => {
  assert.equal(hasTelemetryData({ CarLeftRight: 1 }), true);
  assert.equal(hasTelemetryData({}), false);
  assert.equal(hasTelemetryData(null), false);
});

test("keeps proximity warnings active while the player is off track", () => {
  const state = computeRadarState({
    IsOnTrack: false,
    CarLeftRight: SPOTTER.LEFT,
    DriverInfo: { DriverCarIdx: 0 },
    WeekendInfo: { TrackLength: "5 km" },
    CarIdxLapDistPct: [0.5, 0.5001],
    CarIdxTrackSurface: [0, 0],
    CarIdxOnPitRoad: [false, false],
  });

  assert.equal(state.active, true);
  assert.ok(state.frontInset < 100);
  assert.equal(state.left.length, 1);
});

test("does not mix pit-lane and track cars in proximity calculations", () => {
  const state = computeRadarState({
    IsOnTrack: true,
    CarLeftRight: SPOTTER.CLEAR,
    DriverInfo: { DriverCarIdx: 0 },
    WeekendInfo: { TrackLength: "5 km" },
    CarIdxLapDistPct: [0.5, 0.5001],
    CarIdxTrackSurface: [3, 3],
    CarIdxOnPitRoad: [false, true],
  });

  assert.equal(state.active, false);
  assert.equal(state.frontInset, 100);
});

test("shows nearby cars when both cars are in pit lane", () => {
  const state = computeRadarState({
    IsOnTrack: false,
    CarLeftRight: SPOTTER.RIGHT,
    DriverInfo: { DriverCarIdx: 0 },
    WeekendInfo: { TrackLength: "5 km" },
    CarIdxLapDistPct: [0.5, 0.5001],
    CarIdxTrackSurface: [1, 1],
    CarIdxOnPitRoad: [true, true],
  });

  assert.equal(state.active, true);
  assert.ok(state.frontInset < 100);
  assert.equal(state.right.length, 1);
});

test("uses the real longitudinal position for a side car beyond overlap length", () => {
  const sides = assignSideCars(
    [{ carIdx: 8, distanceM: 9.5 }],
    SPOTTER.LEFT,
  );

  assert.equal(sides.left[0].carIdx, 8);
  assert.equal(sides.left[0].distanceM, 9.5);
});

test("reselects the nearest side car on every telemetry frame like Kapps", () => {
  const first = assignSideCars([
    { carIdx: 4, distanceM: -3 },
    { carIdx: 9, distanceM: 7 },
  ], SPOTTER.LEFT);
  const second = assignSideCars([
    { carIdx: 9, distanceM: 1 },
    { carIdx: 4, distanceM: 4 },
  ], SPOTTER.LEFT);

  assert.equal(first.left[0].carIdx, 4);
  assert.equal(second.left[0].carIdx, 9);
  assert.equal(second.left[0].distanceM, 1);
});
