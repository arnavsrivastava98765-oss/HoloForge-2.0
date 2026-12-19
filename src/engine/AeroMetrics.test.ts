import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { PRESETS } from "../constants";
import { AeroMetrics, classifyFlowRegime } from "./AeroMetrics";
import { createPresetGeometry } from "./GeometryFactory";
import { clamp, formatBytes, formatDuration } from "../utils/math";

test("AeroMetrics computes deterministic drag and turbulence for all 5 CAD presets", () => {
  const metrics = new AeroMetrics();
  const wind = AeroMetrics.windVector(3, new Vector3());

  const byId = new Map<string, ReturnType<AeroMetrics["compute"]>>();

  for (const preset of PRESETS) {
    const geometry = createPresetGeometry(preset.id);
    const snapshot = metrics.compute({
      geometry,
      windDirection: wind,
      realWidthMm: preset.realWidthMm,
      speedKmh: 120,
      angleOfAttackDeg: 3,
    });
    geometry.dispose();

    assert.ok(snapshot.triangleCount > 0, `${preset.id} has triangles`);
    assert.ok(
      snapshot.dragCoefficient > 0.01 && snapshot.dragCoefficient <= 2.4,
      `${preset.id} Cd within bounds: ${snapshot.dragCoefficient}`,
    );
    assert.ok(snapshot.frontalAreaCm2 > 0, `${preset.id} frontal area > 0`);
    assert.ok(snapshot.volumeCm3 > 0, `${preset.id} volume > 0`);
    assert.ok(snapshot.massGrams > 0, `${preset.id} mass > 0`);
    assert.ok(
      snapshot.turbulenceIndex >= 6 && snapshot.turbulenceIndex <= 98,
      `${preset.id} turbulenceIndex in bounds: ${snapshot.turbulenceIndex}`,
    );
    assert.ok(
      snapshot.dragForceNewtons > 0,
      `${preset.id} drag force > 0: ${snapshot.dragForceNewtons}`,
    );
    assert.ok(
      snapshot.wakeIntensity >= 0.1 && snapshot.wakeIntensity <= 1,
      `${preset.id} wakeIntensity in bounds`,
    );
    byId.set(preset.id, snapshot);
  }

  const drone = byId.get("drone-wing")!;
  const sphere = byId.get("clay-sphere")!;
  const droneMaxMm = Math.max(
    drone.boundsMm.width,
    drone.boundsMm.height,
    drone.boundsMm.depth,
  );
  assert.ok(
    Math.abs(droneMaxMm - 240) < 0.5,
    `Drone wing max span should match canonical realWidthMm=240 mm, got ${droneMaxMm.toFixed(2)}`,
  );
  assert.ok(
    sphere.dragCoefficient > drone.dragCoefficient,
    `Blunt clay sphere Cd (${sphere.dragCoefficient}) should exceed sleek drone wing Cd (${drone.dragCoefficient})`,
  );
  assert.ok(
    sphere.turbulenceIndex > drone.turbulenceIndex,
    `Blunt clay sphere turbulence (${sphere.turbulenceIndex}) should exceed sleek drone wing (${drone.turbulenceIndex})`,
  );
});

test("AeroMetrics drag force scales quadratically with airflow velocity", () => {
  const metrics = new AeroMetrics();
  const wind = AeroMetrics.windVector(3, new Vector3());
  const geometry = createPresetGeometry("drone-wing");

  const slow = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 100,
    angleOfAttackDeg: 3,
  });
  const fast = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 200,
    angleOfAttackDeg: 3,
  });
  geometry.dispose();

  const ratio = fast.dragForceNewtons / slow.dragForceNewtons;
  assert.ok(
    Math.abs(ratio - 4) < 0.05,
    `Doubling wind speed should ~quadruple drag force (ratio=${ratio.toFixed(3)})`,
  );
  assert.ok(fast.turbulenceIndex >= slow.turbulenceIndex);
});

test("classifyFlowRegime maps turbulence bands cleanly", () => {
  assert.equal(classifyFlowRegime(15), "Laminar");
  assert.equal(classifyFlowRegime(40), "Transitional");
  assert.equal(classifyFlowRegime(62), "Turbulent");
  assert.equal(classifyFlowRegime(85), "Separated");
});

test("AeroMetrics.windVector returns a normalized flow direction", () => {
  const out = new Vector3();
  AeroMetrics.windVector(15, out);
  assert.ok(Math.abs(out.length() - 1) < 1e-6);
  assert.ok(out.x > 0 && out.y > 0 && out.z === 0);
});

test("math utilities are deterministic and safe", () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-2, 0, 3), 0);
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatDuration(95), "1h 35m");
});

test("AeroMetrics scales frontal area by scale^2 and mass by scale^3 when displayScale changes", () => {
  const metrics = new AeroMetrics();
  const wind = AeroMetrics.windVector(3, new Vector3());
  const geometry = createPresetGeometry("drone-wing");

  const base = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 120,
    angleOfAttackDeg: 3,
    displayScale: 1,
  });
  const scaled = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 120,
    angleOfAttackDeg: 3,
    displayScale: 1.5,
  });
  geometry.dispose();

  const areaRatio = scaled.frontalAreaCm2 / base.frontalAreaCm2;
  const massRatio = scaled.massGrams / base.massGrams;
  const forceRatio = scaled.dragForceNewtons / base.dragForceNewtons;

  assert.ok(
    Math.abs(areaRatio - 2.25) < 0.08,
    `expected 1.5^2=2.25 area ratio, got ${areaRatio.toFixed(3)}`,
  );
  assert.ok(
    Math.abs(massRatio - 3.375) < 0.12,
    `expected 1.5^3=3.375 mass ratio, got ${massRatio.toFixed(3)}`,
  );
  assert.ok(
    Math.abs(forceRatio - 2.25) < 0.1,
    `expected drag force to scale with frontal area (~2.25x), got ${forceRatio.toFixed(3)}`,
  );
});

test("AeroMetrics detects uneven one-sided geometry asymmetry and lowers balanceScore", () => {
  const metrics = new AeroMetrics();
  const wind = AeroMetrics.windVector(3, new Vector3());
  const geometry = createPresetGeometry("drone-wing");

  const symmetric = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 120,
    angleOfAttackDeg: 3,
  });

  assert.ok(
    Math.abs(symmetric.asymmetrySigned) < 0.02,
    `expected symmetric drone wing asymmetry near 0, got ${symmetric.asymmetrySigned}`,
  );
  assert.ok(
    symmetric.balanceScore >= 96,
    `expected symmetric drone wing balance >= 96, got ${symmetric.balanceScore}`,
  );
  assert.equal(symmetric.dragDelta, 0);

  // Deform starboard (+Z) side into a blunt high-drag bulge
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z > 0.25) {
      const weight = Math.min(1, (z - 0.25) / 0.8);
      pos.setY(i, y * (1 + weight * 2.6));
      pos.setX(i, x - weight * 0.25);
    }
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();

  const asymmetric = metrics.compute({
    geometry,
    windDirection: wind,
    realWidthMm: 240,
    speedKmh: 120,
    angleOfAttackDeg: 3,
  });
  geometry.dispose();

  assert.ok(
    asymmetric.asymmetrySigned > 0.08,
    `expected starboard bulge to yield positive asymmetrySigned, got ${asymmetric.asymmetrySigned}`,
  );
  assert.ok(
    asymmetric.balanceScore < 90,
    `expected unbalanced bulge to drop balanceScore below 90, got ${asymmetric.balanceScore}`,
  );
  assert.ok(
    asymmetric.dragDelta > 0,
    `expected blunt starboard bulge to increase dragDelta > 0, got ${asymmetric.dragDelta}`,
  );
  assert.ok(
    asymmetric.stabilityScore < symmetric.stabilityScore,
    "asymmetric drag bulge should lower stabilityScore",
  );
});

