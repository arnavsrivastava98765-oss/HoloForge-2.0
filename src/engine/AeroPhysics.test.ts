import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { PRESETS } from "../constants";
import { createPresetGeometry } from "./GeometryFactory";
import { AeroMetrics, classifyStabilityGrade } from "./AeroMetrics";
import { AeroPhysics } from "./AeroPhysics";

test("AeroPhysics stays completely stationary when Wind Tunnel is off", () => {
  const physics = new AeroPhysics();
  const windDir = new Vector3(1, 0, 0);

  for (let i = 0; i < 60; i += 1) {
    physics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: i / 60,
      enabled: false,
      sculpting: false,
      speedKmh: 240,
      angleOfAttackDeg: 10,
      windDirection: windDir,
      dragCoefficient: 1.33,
      liftToDragRatio: 0,
      dragForceNewtons: 55,
      turbulenceIndex: 75,
      stabilityScore: 22,
    });
  }

  const snap = physics.getSnapshot();
  assert.equal(physics.position.length(), 0);
  assert.equal(snap.dragDisplacementMm, 0);
  assert.equal(snap.vibrationG, 0);
  assert.equal(snap.flutterWarning, false);
});

test("Blunt unstable geometry pushes further back and shakes harder than sleek airfoil", () => {
  const windDir = new Vector3(1, 0, 0);

  const sleekPhysics = new AeroPhysics();
  const bluntPhysics = new AeroPhysics();

  let sleekMaxAbsWave = 0;
  let bluntMaxAbsWave = 0;

  for (let i = 0; i < 120; i += 1) {
    const t = i / 60;
    sleekPhysics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.49,
      liftToDragRatio: 3.9,
      dragForceNewtons: 11.8,
      turbulenceIndex: 18,
      stabilityScore: 86,
    });

    bluntPhysics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 1.33,
      liftToDragRatio: 0,
      dragForceNewtons: 24.8,
      turbulenceIndex: 68,
      stabilityScore: 36,
    });

    if (i > 40) {
      sleekMaxAbsWave = Math.max(
        sleekMaxAbsWave,
        Math.abs(sleekPhysics.rotation.x),
        Math.abs(sleekPhysics.rotation.z),
      );
      bluntMaxAbsWave = Math.max(
        bluntMaxAbsWave,
        Math.abs(bluntPhysics.rotation.x),
        Math.abs(bluntPhysics.rotation.z),
      );
    }
  }

  const sleekSnap = sleekPhysics.getSnapshot();
  const bluntSnap = bluntPhysics.getSnapshot();

  assert.ok(
    bluntSnap.dragDisplacementMm > sleekSnap.dragDisplacementMm * 1.8,
    `expected blunt displacement (${bluntSnap.dragDisplacementMm.toFixed(1)}mm) > 1.8x sleek (${sleekSnap.dragDisplacementMm.toFixed(1)}mm)`,
  );
  assert.ok(
    bluntSnap.vibrationG > sleekSnap.vibrationG * 3,
    `expected blunt G-load (${bluntSnap.vibrationG.toFixed(2)}g) > 3x sleek (${sleekSnap.vibrationG.toFixed(2)}g)`,
  );
  assert.ok(bluntMaxAbsWave > sleekMaxAbsWave * 2);
  assert.equal(sleekSnap.flutterWarning, false);
  assert.equal(bluntSnap.flutterWarning, true);
  assert.equal(bluntSnap.shakeHistory.length, 60);
});

test("Auto-Steady lock smoothly stabilizes a shaking model during sculpting and resumes on release", () => {
  const physics = new AeroPhysics();
  const windDir = new Vector3(1, 0, 0);

  // First build strong drag pushback & flutter
  for (let i = 0; i < 90; i += 1) {
    physics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: i / 60,
      enabled: true,
      sculpting: false,
      speedKmh: 220,
      angleOfAttackDeg: 8,
      windDirection: windDir,
      dragCoefficient: 1.33,
      liftToDragRatio: 0,
      dragForceNewtons: 46,
      turbulenceIndex: 72,
      stabilityScore: 24,
    });
  }

  const beforeSculptDist = physics.position.length();
  assert.ok(beforeSculptDist > 0.25, "model should be noticeably pushed back before sculpting");

  // Engage sculpting for 1 second -> Auto-Steady should pull it cleanly back near origin
  for (let i = 90; i < 150; i += 1) {
    physics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: i / 60,
      enabled: true,
      sculpting: true,
      speedKmh: 220,
      angleOfAttackDeg: 8,
      windDirection: windDir,
      dragCoefficient: 1.33,
      liftToDragRatio: 0,
      dragForceNewtons: 46,
      turbulenceIndex: 72,
      stabilityScore: 24,
    });
  }

  const lockedSnap = physics.getSnapshot();
  assert.equal(lockedSnap.autoSteadyActive, true);
  assert.ok(
    physics.position.length() < 0.02,
    `expected Auto-Steady to settle near origin, got ${physics.position.length()}`,
  );

  // Release sculpting -> spring physics should smoothly resume downstream displacement
  for (let i = 150; i < 240; i += 1) {
    physics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: i / 60,
      enabled: true,
      sculpting: false,
      speedKmh: 220,
      angleOfAttackDeg: 8,
      windDirection: windDir,
      dragCoefficient: 1.33,
      liftToDragRatio: 0,
      dragForceNewtons: 46,
      turbulenceIndex: 72,
      stabilityScore: 24,
    });
  }

  assert.ok(
    physics.position.length() > 0.2,
    "expected wind pushback to resume after releasing sculpt stroke",
  );
  assert.equal(physics.getSnapshot().autoSteadyActive, false);
});

test("AeroMetrics stabilityScore ranks Drone Wing significantly higher than Clay Sphere", () => {
  const wind = AeroMetrics.windVector(3, new Vector3());
  const metrics = new AeroMetrics();

  const dronePreset = PRESETS.find((p) => p.id === "drone-wing")!;
  const spherePreset = PRESETS.find((p) => p.id === "clay-sphere")!;

  const droneGeo = createPresetGeometry("drone-wing");
  const sphereGeo = createPresetGeometry("clay-sphere");

  const droneSnap = metrics.compute({
    geometry: droneGeo,
    windDirection: wind,
    realWidthMm: dronePreset.realWidthMm,
    speedKmh: 120,
    angleOfAttackDeg: 3,
  });

  const sphereSnap = metrics.compute({
    geometry: sphereGeo,
    windDirection: wind,
    realWidthMm: spherePreset.realWidthMm,
    speedKmh: 120,
    angleOfAttackDeg: 3,
  });

  const sphereHighSpeed = metrics.compute({
    geometry: sphereGeo,
    windDirection: wind,
    realWidthMm: spherePreset.realWidthMm,
    speedKmh: 260,
    angleOfAttackDeg: 12,
  });

  droneGeo.dispose();
  sphereGeo.dispose();

  assert.ok(droneSnap.stabilityScore >= 80, `expected Drone Wing >= 80, got ${droneSnap.stabilityScore}`);
  assert.equal(droneSnap.stabilityGrade, "Rock Solid");
  assert.ok(
    droneSnap.stabilityScore > sphereSnap.stabilityScore + 30,
    `expected Drone Wing (${droneSnap.stabilityScore}) > Clay Sphere (${sphereSnap.stabilityScore}) + 30`,
  );
  assert.ok(
    sphereHighSpeed.stabilityScore < sphereSnap.stabilityScore,
    "higher speed + AoA should reduce stability score",
  );
  assert.equal(classifyStabilityGrade(90), "Rock Solid");
  assert.equal(classifyStabilityGrade(70), "Steady");
  assert.equal(classifyStabilityGrade(52), "Minor Buffet");
  assert.equal(classifyStabilityGrade(35), "Unstable");
  assert.equal(classifyStabilityGrade(18), "Critical Flutter");
});

test("Sleek low-drag balanced airfoil remains nearly glass-still in wind tunnel", () => {
  const physics = new AeroPhysics();
  const windDir = new Vector3(1, 0, 0);

  for (let i = 0; i < 120; i += 1) {
    physics.update({
      deltaSeconds: 1 / 60,
      timeSeconds: i / 60,
      enabled: true,
      sculpting: false,
      speedKmh: 120,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.46,
      liftToDragRatio: 4.5,
      dragForceNewtons: 5.5,
      turbulenceIndex: 18,
      stabilityScore: 92,
      frontalAreaCm2: 195,
      massGrams: 1000,
      asymmetrySigned: 0,
      balanceScore: 100,
      dragDelta: 0,
    });
  }

  const snap = physics.getSnapshot();
  const peakWave = Math.max(...snap.shakeHistory.map((v) => Math.abs(v)));

  assert.ok(
    snap.vibrationG < 0.04,
    `expected sleek airfoil vibrationG < 0.04g, got ${snap.vibrationG.toFixed(4)}g`,
  );
  assert.ok(
    peakWave < 0.04,
    `expected sleek airfoil seismograph peak < 0.04, got ${peakWave.toFixed(4)}`,
  );
  assert.equal(snap.drivers.dragLoad, 0);
  assert.equal(snap.drivers.leanDirection, "Balanced");
  assert.equal(snap.flutterWarning, false);
});

test("Increasing drag coefficient and positive dragDelta monotonically escalates shake load", () => {
  const windDir = new Vector3(1, 0, 0);
  const cases = [
    { cd: 0.48, turb: 20, delta: 0, stability: 90 },
    { cd: 0.72, turb: 36, delta: 0.08, stability: 72 },
    { cd: 1.02, turb: 54, delta: 0.16, stability: 50 },
    { cd: 1.33, turb: 70, delta: 0.24, stability: 30 },
  ];

  const results = cases.map((cfg) => {
    const physics = new AeroPhysics();
    for (let i = 0; i < 120; i += 1) {
      physics.update({
        deltaSeconds: 1 / 60,
        timeSeconds: i / 60,
        enabled: true,
        sculpting: false,
        speedKmh: 150,
        angleOfAttackDeg: 3,
        windDirection: windDir,
        dragCoefficient: cfg.cd,
        liftToDragRatio: 1.5,
        dragForceNewtons: 18,
        turbulenceIndex: cfg.turb,
        stabilityScore: cfg.stability,
        frontalAreaCm2: 220,
        massGrams: 1100,
        asymmetrySigned: 0,
        balanceScore: 100,
        dragDelta: cfg.delta,
      });
    }
    return physics.getSnapshot();
  });

  for (let i = 1; i < results.length; i += 1) {
    assert.ok(
      results[i].vibrationG > results[i - 1].vibrationG,
      `step ${i} vibrationG (${results[i].vibrationG.toFixed(3)}) should exceed step ${i - 1} (${results[i - 1].vibrationG.toFixed(3)})`,
    );
    assert.ok(
      results[i].drivers.dragLoad > results[i - 1].drivers.dragLoad,
      `step ${i} dragLoad (${results[i].drivers.dragLoad}) should exceed step ${i - 1} (${results[i - 1].drivers.dragLoad})`,
    );
  }
});

test("Larger frontal area pushes harder and heavier mass sways at a slower inertial frequency", () => {
  const windDir = new Vector3(1, 0, 0);
  const lightSmall = new AeroPhysics();
  const heavyLarge = new AeroPhysics();

  for (let i = 0; i < 180; i += 1) {
    const t = i / 60;
    lightSmall.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.95,
      liftToDragRatio: 1.2,
      dragForceNewtons: 12,
      turbulenceIndex: 52,
      stabilityScore: 54,
      frontalAreaCm2: 140,
      massGrams: 450,
      asymmetrySigned: 0,
      balanceScore: 100,
      dragDelta: 0.05,
    });

    heavyLarge.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.95,
      liftToDragRatio: 1.2,
      dragForceNewtons: 38,
      turbulenceIndex: 52,
      stabilityScore: 54,
      frontalAreaCm2: 440,
      massGrams: 2600,
      asymmetrySigned: 0,
      balanceScore: 100,
      dragDelta: 0.05,
    });
  }

  const lightSnap = lightSmall.getSnapshot();
  const heavySnap = heavyLarge.getSnapshot();

  assert.ok(
    heavySnap.dragDisplacementMm > lightSnap.dragDisplacementMm * 1.8,
    `expected larger frontal area pushback (${heavySnap.dragDisplacementMm.toFixed(1)}mm) > 1.8x compact (${lightSnap.dragDisplacementMm.toFixed(1)}mm)`,
  );
  assert.ok(
    heavySnap.drivers.sizeMultiplier > lightSnap.drivers.sizeMultiplier * 2,
    `expected larger sizeMultiplier (${heavySnap.drivers.sizeMultiplier}) > 2x smaller (${lightSnap.drivers.sizeMultiplier})`,
  );

  const countZeroCrossings = (arr: readonly number[]): number => {
    let crossings = 0;
    for (let i = 1; i < arr.length; i += 1) {
      if ((arr[i - 1] < 0 && arr[i] >= 0) || (arr[i - 1] > 0 && arr[i] <= 0)) {
        crossings += 1;
      }
    }
    return crossings;
  };

  const lightCrossings = countZeroCrossings(lightSnap.shakeHistory);
  const heavyCrossings = countZeroCrossings(heavySnap.shakeHistory);
  assert.ok(
    heavyCrossings < lightCrossings,
    `expected heavier mass to oscillate slower (heavy crossings=${heavyCrossings} < light crossings=${lightCrossings})`,
  );
});

test("Asymmetric drag torque tilts and toddles unevenly toward the higher-drag side", () => {
  const windDir = new Vector3(1, 0, 0);
  const stbdHeavy = new AeroPhysics();
  const portHeavy = new AeroPhysics();

  let stbdRollSum = 0;
  let stbdYawSum = 0;
  let portRollSum = 0;
  let portYawSum = 0;
  let samples = 0;

  for (let i = 0; i < 150; i += 1) {
    const t = i / 60;
    stbdHeavy.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.65,
      liftToDragRatio: 2.2,
      dragForceNewtons: 16,
      turbulenceIndex: 35,
      stabilityScore: 55,
      frontalAreaCm2: 240,
      massGrams: 1100,
      asymmetrySigned: 0.42,
      balanceScore: 56,
      dragDelta: 0.1,
    });

    portHeavy.update({
      deltaSeconds: 1 / 60,
      timeSeconds: t,
      enabled: true,
      sculpting: false,
      speedKmh: 160,
      angleOfAttackDeg: 3,
      windDirection: windDir,
      dragCoefficient: 0.65,
      liftToDragRatio: 2.2,
      dragForceNewtons: 16,
      turbulenceIndex: 35,
      stabilityScore: 55,
      frontalAreaCm2: 240,
      massGrams: 1100,
      asymmetrySigned: -0.42,
      balanceScore: 56,
      dragDelta: 0.1,
    });

    if (i >= 60) {
      const s = stbdHeavy.getSnapshot();
      const p = portHeavy.getSnapshot();
      stbdRollSum += s.rollDeg;
      stbdYawSum += s.yawDeg;
      portRollSum += p.rollDeg;
      portYawSum += p.yawDeg;
      samples += 1;
    }
  }

  const stbdSnap = stbdHeavy.getSnapshot();
  const portSnap = portHeavy.getSnapshot();

  assert.equal(stbdSnap.drivers.leanDirection, "Stbd");
  assert.equal(portSnap.drivers.leanDirection, "Port");
  assert.ok(stbdSnap.drivers.imbalanceLoad >= 42);
  assert.equal(stbdSnap.flutterWarning, true);
  assert.ok(
    stbdRollSum / samples > 2.5,
    `expected starboard-heavy mean roll > 2.5 deg, got ${(stbdRollSum / samples).toFixed(2)}`,
  );
  assert.ok(
    portRollSum / samples < -2.5,
    `expected port-heavy mean roll < -2.5 deg, got ${(portRollSum / samples).toFixed(2)}`,
  );
  assert.ok(
    stbdYawSum / samples < -3.0,
    `expected starboard-heavy mean yaw < -3 deg, got ${(stbdYawSum / samples).toFixed(2)}`,
  );
  assert.ok(
    portYawSum / samples > 3.0,
    `expected port-heavy mean yaw > 3 deg, got ${(portYawSum / samples).toFixed(2)}`,
  );
});

