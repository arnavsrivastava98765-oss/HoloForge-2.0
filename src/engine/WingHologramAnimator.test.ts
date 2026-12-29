import test from "node:test";
import assert from "node:assert/strict";
import {
  WingHologramAnimator,
  computeAeroelasticFlexOffset,
  computeTargetFlapAngleRad,
  computeTargetFlexAmount,
  evaluateLaserBuild,
} from "./WingHologramAnimator";

test("aeroelastic flex curve anchors root at 0 and grows nonlinearly toward wingtips", () => {
  const halfSpan = 1.35;
  const tipFlex = 0.2;

  const root = computeAeroelasticFlexOffset(0, halfSpan, tipFlex);
  const mid = computeAeroelasticFlexOffset(halfSpan * 0.5, halfSpan, tipFlex);
  const tipPos = computeAeroelasticFlexOffset(halfSpan, halfSpan, tipFlex);
  const tipNeg = computeAeroelasticFlexOffset(-halfSpan, halfSpan, tipFlex);

  assert.equal(root, 0);
  assert.ok(mid > 0 && mid < tipFlex * 0.35, `Expected nonlinear mid-span flex, got ${mid}`);
  assert.ok(Math.abs(tipPos - tipFlex) < 1e-6);
  assert.ok(Math.abs(tipNeg - tipFlex) < 1e-6);
});

test("higher airspeed and lift produce greater upward wingtip flex, while sculpting relaxes flex to zero", () => {
  const standbyFlex = computeTargetFlexAmount({
    preset: "drone-wing",
    windEnabled: false,
    speedKmh: 120,
    angleOfAttackDeg: 3,
    liftToDragRatio: 5.5,
    sculpting: false,
    timeSeconds: 1.0,
    reducedMotion: true,
  });

  const highSpeedFlex = computeTargetFlexAmount({
    preset: "drone-wing",
    windEnabled: true,
    speedKmh: 260,
    angleOfAttackDeg: 10,
    liftToDragRatio: 6.2,
    sculpting: false,
    timeSeconds: 1.0,
    reducedMotion: true,
  });

  const sculptFlex = computeTargetFlexAmount({
    preset: "drone-wing",
    windEnabled: true,
    speedKmh: 260,
    angleOfAttackDeg: 10,
    liftToDragRatio: 6.2,
    sculpting: true,
    timeSeconds: 1.0,
    reducedMotion: true,
  });

  const coupeFlex = computeTargetFlexAmount({
    preset: "speedform-coupe",
    windEnabled: true,
    speedKmh: 260,
    angleOfAttackDeg: 10,
    liftToDragRatio: 2.0,
    sculpting: false,
    timeSeconds: 1.0,
    reducedMotion: true,
  });

  assert.ok(highSpeedFlex > standbyFlex * 4, "Wind load should strongly lift wingtips");
  assert.equal(sculptFlex, 0, "Sculpting must auto-steady wingtip flex to 0");
  assert.equal(coupeFlex, 0, "Non-wing presets must remain rigid");
});

test("control-surface flaps respond to AoA within safe angular limits and neutralize during sculpting", () => {
  const maxRad = (15 * Math.PI) / 180 + 1e-6;

  const noseUp = computeTargetFlapAngleRad({
    preset: "drone-wing",
    windEnabled: true,
    speedKmh: 180,
    angleOfAttackDeg: 16,
    sculpting: false,
    timeSeconds: 0,
    reducedMotion: true,
  });

  const noseDown = computeTargetFlapAngleRad({
    preset: "drone-wing",
    windEnabled: true,
    speedKmh: 180,
    angleOfAttackDeg: -12,
    sculpting: false,
    timeSeconds: 0,
    reducedMotion: true,
  });

  const f1HighSpeed = computeTargetFlapAngleRad({
    preset: "f1-front-wing",
    windEnabled: true,
    speedKmh: 290,
    angleOfAttackDeg: 0,
    sculpting: false,
    timeSeconds: 0,
    reducedMotion: true,
  });

  const sculptingFlap = computeTargetFlapAngleRad({
    preset: "f1-front-wing",
    windEnabled: true,
    speedKmh: 290,
    angleOfAttackDeg: 12,
    sculpting: true,
    timeSeconds: 0,
    reducedMotion: true,
  });

  assert.ok(Math.abs(noseUp) <= maxRad);
  assert.ok(Math.abs(noseDown) <= maxRad);
  assert.ok(noseUp < 0 && noseDown > 0, "Aileron trim should oppose AoA sign");
  assert.ok(f1HighSpeed < 0, "F1 DRS flap should flatten at high speed");
  assert.equal(sculptingFlap, 0);
});

test("laser assembly build reveals internal ribs ahead of outer titanium skin and completes cleanly", () => {
  const minY = -0.35;
  const maxY = 0.42;

  const early = evaluateLaserBuild(0.25, minY, maxY);
  const mid = evaluateLaserBuild(0.5, minY, maxY);
  const done = evaluateLaserBuild(1.0, minY, maxY);

  assert.ok(early.ribBuildY > early.skinBuildY, "Internal ribs must materialize ahead of skin");
  assert.ok(mid.ribBuildY > mid.skinBuildY, "Ribs stay ahead of climbing laser skin weave");
  assert.ok(mid.active > 0.9 && mid.beamBoost > 0.2);
  assert.equal(done.active, 0);
  assert.ok(done.skinBuildY > maxY, "Finished laser scan clears top of wing");

  const animator = new WingHologramAnimator();
  animator.triggerBuild(1.0, false);

  let state = animator.update({
    deltaSeconds: 0.04,
    timeSeconds: 0.04,
    preset: "drone-wing",
    windEnabled: false,
    speedKmh: 120,
    angleOfAttackDeg: 3,
    liftToDragRatio: 5.2,
    sculpting: false,
    visualMode: "hologram",
    reducedMotion: false,
    minY,
    maxY,
    halfSpan: 1.35,
  });
  assert.ok(state.buildProgress > 0 && state.buildProgress < 0.2);
  assert.ok(state.buildActive > 0.5);

  for (let i = 0; i < 35; i += 1) {
    state = animator.update({
      deltaSeconds: 0.04,
      timeSeconds: 0.08 + i * 0.04,
      preset: "drone-wing",
      windEnabled: false,
      speedKmh: 120,
      angleOfAttackDeg: 3,
      liftToDragRatio: 5.2,
      sculpting: false,
      visualMode: "hologram",
      reducedMotion: false,
      minY,
      maxY,
      halfSpan: 1.35,
    });
  }

  assert.equal(state.buildProgress, 1);
  assert.equal(state.buildActive, 0);
});
