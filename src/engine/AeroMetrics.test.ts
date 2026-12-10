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
