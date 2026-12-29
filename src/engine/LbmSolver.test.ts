import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPresetGeometry } from "./GeometryFactory";
import { computeChordPressureProfile, LbmSolver } from "./LbmSolver";

describe("LbmSolver (D2Q9 CFD)", () => {
  it("runs stably with finite density and non-zero vorticity wake behind sculpted wing", () => {
    const solver = new LbmSolver(64, 28);
    const wing = createPresetGeometry("swan-neck-wing");
    solver.updateMaskFromGeometry(wing, 8);
    solver.resetFlow();
    solver.step(28);
    wing.dispose();

    const totalRho = solver.getTotalDensity();
    assert.ok(Number.isFinite(totalRho) && totalRho > 100, `Expected healthy total density, got ${totalRho}`);

    let maxCurl = 0;
    for (let i = 0; i < solver.curl.length; i += 1) {
      const c = Math.abs(solver.curl[i]);
      if (c > maxCurl) maxCurl = c;
    }
    assert.ok(maxCurl > 0.001, `Expected visible wake vorticity curl, got ${maxCurl}`);

    const spectrum = solver.getWakeSpectrum();
    assert.ok(Number.isFinite(spectrum.strouhal), "Strouhal number must be finite");
    assert.equal(spectrum.bins.length, 24);
  });

  it("computes valid chordwise Cp profile from 3D geometry", () => {
    const wing = createPresetGeometry("ogival-delta");
    const cp = computeChordPressureProfile(wing, 6, false);
    const cpDrs = computeChordPressureProfile(wing, 6, true);
    wing.dispose();

    assert.equal(cp.length, 24);
    assert.ok(cp[3].cpUpper < cp[3].cpLower, "Upper surface should show suction relative to lower surface");
    assert.ok(Math.abs(cpDrs[3].cpUpper) < Math.abs(cp[3].cpUpper), "DRS open should reduce peak suction load");
  });
});
