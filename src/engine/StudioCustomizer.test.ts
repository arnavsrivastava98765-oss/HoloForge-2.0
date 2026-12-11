import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_CUSTOM_SURFACE, OPTICAL_FINISHES } from "../constants";
import {
  resolveOpticalSurface,
  shouldIgnoreStageHotkey,
} from "./StudioCustomizer";

describe("StudioCustomizer.resolveOpticalSurface", () => {
  it("resolves all 10 optical finishes cleanly with finite clamped shader values", () => {
    assert.equal(OPTICAL_FINISHES.length, 10);

    for (const meta of OPTICAL_FINISHES) {
      const resolved = resolveOpticalSurface(meta.id, DEFAULT_CUSTOM_SURFACE);
      assert.match(resolved.coreDark.getHexString(), /^[0-9a-f]{6}$/i);
      assert.match(resolved.coreLit.getHexString(), /^[0-9a-f]{6}$/i);
      assert.match(resolved.rimBase.getHexString(), /^[0-9a-f]{6}$/i);
      assert.match(resolved.rimAccent.getHexString(), /^[0-9a-f]{6}$/i);
      assert.match(resolved.rimHot.getHexString(), /^[0-9a-f]{6}$/i);
      assert.match(resolved.backAbsorb.getHexString(), /^[0-9a-f]{6}$/i);
      assert.ok(resolved.coreOpacity >= 0.16 && resolved.coreOpacity <= 0.96);
      assert.ok(resolved.frostStrength >= 0 && resolved.frostStrength <= 1.85);
      assert.ok(resolved.glowStrength >= 0.28 && resolved.glowStrength <= 2.2);
      assert.ok(
        resolved.skeletonVisibility >= 0.08 &&
          resolved.skeletonVisibility <= 1.18,
      );
    }
  });

  it("enables forged carbon + 24k gold flake mode exclusively for forged-gold-carbon", () => {
    const forged = resolveOpticalSurface(
      "forged-gold-carbon",
      DEFAULT_CUSTOM_SURFACE,
    );
    const champagne = resolveOpticalSurface(
      "champagne-glass",
      DEFAULT_CUSTOM_SURFACE,
    );
    assert.equal(forged.forgedStrength, 1);
    assert.equal(champagne.forgedStrength, 0);
  });

  it("applies custom base tint & rim accent colors when customColorEnabled is true", () => {
    const base = resolveOpticalSurface(
      "champagne-glass",
      DEFAULT_CUSTOM_SURFACE,
    );
    const tinted = resolveOpticalSurface("champagne-glass", {
      ...DEFAULT_CUSTOM_SURFACE,
      customColorEnabled: true,
      baseTintHex: "#10c488",
      rimAccentHex: "#62ffd2",
    });

    assert.notEqual(
      tinted.coreLit.getHexString(),
      base.coreLit.getHexString(),
    );
    assert.equal(tinted.rimAccent.getHexString().toLowerCase(), "62ffd2");
    assert.match(tinted.coreDark.getHexString(), /^[0-9a-f]{6}$/i);
    assert.match(tinted.rimHot.getHexString(), /^[0-9a-f]{6}$/i);
  });

  it("scales glass opacity, rim glow, and surface frost within safe optical bounds", () => {
    const crystal = resolveOpticalSurface("champagne-glass", {
      ...DEFAULT_CUSTOM_SURFACE,
      opacityMultiplier: 0.4,
      glowMultiplier: 1.75,
      frostMultiplier: 0,
    });
    const dense = resolveOpticalSurface("champagne-glass", {
      ...DEFAULT_CUSTOM_SURFACE,
      opacityMultiplier: 1.45,
      glowMultiplier: 0.35,
      frostMultiplier: 1.6,
    });

    assert.ok(crystal.coreOpacity < dense.coreOpacity);
    assert.ok(crystal.skeletonVisibility > dense.skeletonVisibility);
    assert.ok(crystal.glowStrength > dense.glowStrength);
    assert.equal(crystal.frostStrength, 0);
    assert.ok(dense.frostStrength > 0.7);
  });
});

describe("StudioCustomizer.shouldIgnoreStageHotkey", () => {
  it("allows W and stage hotkeys when range sliders, color pickers, buttons, or null have focus", () => {
    assert.equal(shouldIgnoreStageHotkey(null), false);
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "INPUT", type: "range" }),
      false,
    );
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "INPUT", type: "color" }),
      false,
    );
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "INPUT", type: "checkbox" }),
      false,
    );
    assert.equal(shouldIgnoreStageHotkey({ tagName: "BUTTON" }), false);
    assert.equal(shouldIgnoreStageHotkey({ tagName: "CANVAS" }), false);
  });

  it("blocks stage hotkeys when typing in text inputs, textareas, selects, or contentEditable", () => {
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "INPUT", type: "text" }),
      true,
    );
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "INPUT", type: "search" }),
      true,
    );
    assert.equal(shouldIgnoreStageHotkey({ tagName: "TEXTAREA" }), true);
    assert.equal(shouldIgnoreStageHotkey({ tagName: "SELECT" }), true);
    assert.equal(
      shouldIgnoreStageHotkey({ tagName: "DIV", isContentEditable: true }),
      true,
    );
  });
});
