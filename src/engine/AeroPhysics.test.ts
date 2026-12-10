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
