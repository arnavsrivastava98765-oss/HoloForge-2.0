import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { PRESET_BY_ID } from "../constants";
import {
  clamp,
  damp,
  formatBytes,
  formatDuration,
  mulberry32,
  safeNumber,
} from "../utils/math";
import { AeroMetrics } from "./AeroMetrics";
import { createPresetGeometry } from "./GeometryFactory";

test("AeroMetrics computes deterministic telemetry for all 5 CAD presets", () => {
  const metrics = new AeroMetrics();
  const wind = AeroMetrics.windVector(3, new Vector3());

  for (const preset of Object.values(PRESET_BY_ID)) {
    const geometry = createPresetGeometry(preset.id);
    const snapshot = metrics.compute({
      geometry,
      windDirection: wind,
      realWidthMm: preset.realWidthMm,
    });

    assert.ok(snapshot.triangleCount > 0, `${preset.id} should have triangles`);
    assert.ok(
      snapshot.dragCoefficient >= 0.012 && snapshot.dragCoefficient <= 2.4,
      `${preset.id} Cd should be in physical clamp range`,
    );
    assert.ok(snapshot.volumeCm3 > 0, `${preset.id} volume should be positive`);
    assert.ok(snapshot.massGrams > 0, `${preset.id} PLA mass should be positive`);
    assert.ok(
      Math.abs(snapshot.boundsMm.width - preset.realWidthMm) < 1e-3,
      `${preset.id} width should match realWidthMm`,
    );

    geometry.dispose();
  }

  assert.equal(metrics.sparkline.length, 5);
});

test("AeroMetrics.windVector returns a normalized flow direction", () => {
  const v = AeroMetrics.windVector(15, new Vector3());
  assert.ok(Math.abs(v.length() - 1) < 1e-6);
  assert.ok(v.x > 0 && v.y > 0 && v.z === 0);
});

test("math utilities are deterministic and safe", () => {
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(safeNumber(Number.NaN, 42), 42);
  assert.equal(formatDuration(135), "2h 15m");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.ok(damp(0, 10, 0.01, 0.5) > 0);

  const rngA = mulberry32(1337);
  const rngB = mulberry32(1337);
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());
});
