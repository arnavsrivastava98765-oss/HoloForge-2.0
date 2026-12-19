import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Box3, BoxGeometry, ShaderMaterial, Vector3 } from "three";
import {
  AERO_CHALLENGES,
  evaluateAeroChallenge,
  runAoAPolarSweep,
} from "./AeroLab";
import {
  computeCaliperMeasurement,
  normalizeImportedGeometry,
  validateStlBuffer,
} from "./CadImporter";
import { createPresetGeometry } from "./GeometryFactory";
import { SculptMesh } from "./SculptMesh";
import type { AeroMetricsSnapshot, BaselineMetrics, BrushSettings } from "../types";

function makeSnapshot(overrides: Partial<AeroMetricsSnapshot>): AeroMetricsSnapshot {
  return {
    dragCoefficient: 0.48,
    liftToDragRatio: 0.65,
    frontalAreaCm2: 145,
    volumeCm3: 240,
    massGrams: 185,
    printTimeMinutes: 140,
    triangleCount: 4096,
    boundsMm: { width: 320, height: 64, depth: 220 },
    turbulenceIndex: 0.14,
    flowRegime: "Laminar",
    dragForceNewtons: 18,
    wakeIntensity: 0.22,
    stabilityScore: 95,
    stabilityGrade: "Rock Solid",
    asymmetrySigned: 0,
    balanceScore: 99,
    dragDelta: 0,
    sampledAt: 0,
    ...overrides,
  };
}

describe("AeroLab — AoA Polar Sweep & Aero Optimization Challenges", () => {
  it("runs a deterministic 11-point AoA polar sweep from -5° to +15°", () => {
    const geo = createPresetGeometry("drone-wing");
    const first = runAoAPolarSweep(geo, 320, 120, 1);
    const second = runAoAPolarSweep(geo, 320, 120, 1);
    geo.dispose();

    assert.equal(first.points.length, 11);
    assert.equal(first.points[0].aoaDeg, -5);
    assert.equal(first.points[first.points.length - 1].aoaDeg, 15);
    assert.deepEqual(first, second);

    for (const pt of first.points) {
      assert.ok(Number.isFinite(pt.cd) && pt.cd > 0, `Invalid cd at ${pt.aoaDeg}°`);
      assert.ok(Number.isFinite(pt.ld), `Invalid ld at ${pt.aoaDeg}°`);
      assert.ok(Number.isFinite(pt.cl), `Invalid cl at ${pt.aoaDeg}°`);
    }

    assert.ok(first.optimalAoA >= -5 && first.optimalAoA <= 15);
    assert.ok(first.stallAoA >= -5 && first.stallAoA <= 15);
    assert.ok(first.minCd > 0 && Number.isFinite(first.minCd));
  });

  it("progresses challenge grades from C -> B -> A -> S-Spec and enforces stability gating", () => {
    const target = AERO_CHALLENGES["drone-wing"];
    const baseline: BaselineMetrics = {
      dragCoefficient: 0.54,
      liftToDragRatio: 3.85,
    };

    const poor = evaluateAeroChallenge(
      "drone-wing",
      makeSnapshot({
        dragCoefficient: 0.68,
        liftToDragRatio: 0.6,
        stabilityScore: 60,
      }),
      baseline,
    );
    assert.equal(poor.grade, "C");
    assert.equal(poor.completed, false);

    const mid = evaluateAeroChallenge(
      "drone-wing",
      makeSnapshot({
        dragCoefficient: 0.51,
        liftToDragRatio: 2.9,
        stabilityScore: 86,
      }),
      baseline,
    );
    assert.equal(mid.grade, "B");

    const strongUnstable = evaluateAeroChallenge(
      "drone-wing",
      makeSnapshot({
        dragCoefficient: target.targetCd - 0.04,
        liftToDragRatio: target.targetLd + 0.35,
        stabilityScore: target.minStability - 12,
      }),
      baseline,
    );
    assert.equal(strongUnstable.stabilityMet, false);
    assert.notEqual(strongUnstable.grade, "A");
    assert.notEqual(strongUnstable.grade, "S-Spec");

    const gradeA = evaluateAeroChallenge(
      "drone-wing",
      makeSnapshot({
        dragCoefficient: target.targetCd + 0.04,
        liftToDragRatio: target.targetLd,
        stabilityScore: target.minStability + 6,
      }),
      baseline,
    );
    assert.equal(gradeA.grade, "A");

    const sSpec = evaluateAeroChallenge(
      "drone-wing",
      makeSnapshot({
        dragCoefficient: target.targetCd - 0.03,
        liftToDragRatio: target.targetLd + 0.35,
        stabilityScore: target.minStability + 8,
      }),
      baseline,
    );
    assert.equal(sSpec.grade, "S-Spec");
    assert.equal(sSpec.completed, true);
  });
});

describe("SculptMesh — Crease & Flatten brushes + Baseline Ghost Copy", () => {
  it("applies crease and flatten brushes with symmetry, undo/redo, and immutable baseline copy", () => {
    const mat = new ShaderMaterial();
    const sculpt = new SculptMesh("drone-wing", mat);
    const baselineCopy = sculpt.createBaselineGeometryCopy();
    const basePos = baselineCopy.getAttribute("position").array as Float32Array;
    const livePos = sculpt.currentGeometry.getAttribute("position").array as Float32Array;

    const initialCopy = new Float32Array(livePos);

    const creaseBrush: BrushSettings = {
      tool: "crease",
      radius: 0.42,
      strength: 0.65,
      symmetry: true,
    };

    sculpt.beginStroke();
    sculpt.applyStroke({
      point: new Vector3(0.35, 0.06, 0.25),
      normal: new Vector3(0, 1, 0),
      brush: creaseBrush,
      intensity: 1,
      deltaSeconds: 1 / 60,
    });
    sculpt.endStroke();

    let creaseMoved = 0;
    for (let i = 0; i < livePos.length; i += 1) {
      assert.ok(Number.isFinite(livePos[i]), "Crease produced non-finite vertex");
      if (Math.abs(livePos[i] - initialCopy[i]) > 1e-6) creaseMoved += 1;
    }
    assert.ok(creaseMoved > 0, "Crease brush should displace vertices");

    const afterCrease = new Float32Array(livePos);

    const flattenBrush: BrushSettings = {
      tool: "flatten",
      radius: 0.45,
      strength: 0.7,
      symmetry: true,
    };

    sculpt.beginStroke();
    sculpt.applyStroke({
      point: new Vector3(0.35, 0.06, 0.25),
      normal: new Vector3(0, 1, 0),
      brush: flattenBrush,
      intensity: 1,
      deltaSeconds: 1 / 60,
    });
    sculpt.endStroke();

    let flattenMoved = 0;
    for (let i = 0; i < livePos.length; i += 1) {
      assert.ok(Number.isFinite(livePos[i]), "Flatten produced non-finite vertex");
      if (Math.abs(livePos[i] - afterCrease[i]) > 1e-6) flattenMoved += 1;
    }
    assert.ok(flattenMoved > 0, "Flatten brush should project vertices onto tangent plane");

    // Baseline copy must stay untouched while live mesh changed
    for (let i = 0; i < basePos.length; i += 1) {
      assert.equal(basePos[i], initialCopy[i]);
    }

    // Undo twice restores original preset geometry cleanly
    assert.equal(sculpt.undo(), true);
    assert.equal(sculpt.undo(), true);
    for (let i = 0; i < livePos.length; i += 1) {
      assert.ok(Math.abs(livePos[i] - initialCopy[i]) < 1e-6);
    }

    // Redo re-applies crease
    assert.equal(sculpt.redo(), true);
    for (let i = 0; i < livePos.length; i += 1) {
      assert.ok(Math.abs(livePos[i] - afterCrease[i]) < 1e-6);
    }

    baselineCopy.dispose();
    sculpt.dispose();
    mat.dispose();
  });
});

describe("CadImporter — Geometry Normalization & 3D Laser Caliper", () => {
  it("welds non-indexed triangle soup, centers at origin, and normalizes span to 2.42 units", () => {
    const rawBox = new BoxGeometry(12, 4, 6).toNonIndexed();
    rawBox.translate(25, -14, 9);

    const result = normalizeImportedGeometry(rawBox, "my_test_wing.STL", "stl");
    rawBox.dispose();

    const welded = result.geometry;
    assert.ok(welded.getIndex() !== null, "Normalized geometry must be indexed");
    assert.equal(result.meta.format, "stl");
    assert.equal(result.meta.name, "my test wing");
    assert.equal(result.meta.triangleCount, 12);

    const box = new Box3().setFromBufferAttribute(
      welded.getAttribute("position") as never,
    );
    const center = new Vector3();
    const size = new Vector3();
    box.getCenter(center);
    box.getSize(size);

    assert.ok(center.length() < 1e-4, `Expected centered geometry, got ${center.toArray()}`);
    const maxSpan = Math.max(size.x, size.y, size.z);
    assert.ok(
      Math.abs(maxSpan - 2.42) < 1e-3,
      `Expected normalized span ~2.42, got ${maxSpan}`,
    );

    welded.dispose();
  });

  it("computes accurate real-world mm caliper distance and axis deltas", () => {
    const measurement = computeCaliperMeasurement(
      [0, 0, 0],
      [0.3, 0.4, 0],
      2.0,
      200,
      1.0,
    );
    // mmPerUnit = 200 / 2.0 = 100 mm/unit => dx=30mm, dy=40mm, dist=50mm
    assert.ok(Math.abs(measurement.deltaMm.width - 30) < 1e-4);
    assert.ok(Math.abs(measurement.deltaMm.height - 40) < 1e-4);
    assert.ok(Math.abs(measurement.deltaMm.depth - 0) < 1e-4);
    assert.ok(Math.abs(measurement.distanceMm - 50) < 1e-4);
  });

  it("rejects malformed binary STL headers with absurd face counts before allocation", () => {
    const crafted = new ArrayBuffer(84);
    const view = new DataView(crafted);
    view.setUint32(80, 0xffffffff, true);
    assert.throws(() => validateStlBuffer(crafted), /mismatch|corrupted|truncated/i);
    assert.throws(() => validateStlBuffer(new ArrayBuffer(0)), /empty/i);
  });

  it("mirrors drone-wing sculpt strokes across Z=0 (port to starboard) with exact sparse undo", () => {
    const mat = new ShaderMaterial();
    const sculpt = new SculptMesh("drone-wing", mat);
    assert.equal(sculpt.activeSymmetryAxis, "z");

    const pos = sculpt.currentGeometry.getAttribute("position").array as Float32Array;
    const before = new Float32Array(pos);

    sculpt.beginStroke();
    sculpt.applyStroke({
      point: new Vector3(0.0, 0.05, 0.72),
      normal: new Vector3(0, 1, 0),
      brush: { tool: "pull", radius: 0.25, strength: 0.6, symmetry: true },
      intensity: 1,
      deltaSeconds: 1 / 60,
    });
    sculpt.endStroke();

    let portMoved = 0;
    let starboardMoved = 0;
    for (let i = 0; i < pos.length; i += 3) {
      if (Math.abs(pos[i + 1] - before[i + 1]) > 1e-5) {
        if (pos[i + 2] < -0.3) portMoved += 1;
        if (pos[i + 2] > 0.3) starboardMoved += 1;
      }
    }
    assert.ok(starboardMoved > 0, "Starboard (+Z) vertices should move");
    assert.ok(portMoved > 0, "Port (-Z) mirror vertices should move via Z=0 symmetry");

    assert.equal(sculpt.undo(), true);
    for (let i = 0; i < pos.length; i += 1) {
      assert.ok(Math.abs(pos[i] - before[i]) < 1e-6, "Sparse undo must restore exact vertices");
    }
    sculpt.dispose();
  });
});
