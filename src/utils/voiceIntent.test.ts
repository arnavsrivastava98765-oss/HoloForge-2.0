import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseVoiceIntent } from "./voiceIntent";

describe("voiceIntent", () => {
  it("handles high-sensitivity spatial camera zoom, natural filler words, pan, and turn", () => {
    assert.deepEqual(parseVoiceIntent("zoom in"), { type: "camera-zoom", factor: 1.34, label: "Zoom in" });
    assert.deepEqual(parseVoiceIntent("zoom in a lot"), { type: "camera-zoom", factor: 1.56, label: "Zoom in far" });
    assert.deepEqual(parseVoiceIntent("zoom out"), { type: "camera-zoom", factor: 0.72, label: "Zoom out" });
    assert.deepEqual(parseVoiceIntent("bro turn it right please"), { type: "camera-orbit", dTheta: 1.12, dPhi: 0, label: "Turn right" });
    assert.deepEqual(parseVoiceIntent("can you move it to the left"), { type: "camera-orbit", dTheta: -1.12, dPhi: 0, label: "Turn left" });
    assert.deepEqual(parseVoiceIntent("turn slightly left"), { type: "camera-orbit", dTheta: -0.62, dPhi: 0, label: "Turn left" });
    assert.deepEqual(parseVoiceIntent("focus left wing"), { type: "camera-focus", target: "left", label: "Left wingtip" });
    assert.deepEqual(parseVoiceIntent("pan up"), { type: "camera-pan", dx: 0, dy: 0.72, label: "Pan up" });
    assert.deepEqual(parseVoiceIntent("rotate left"), { type: "camera-orbit", dTheta: -1.12, dPhi: 0, label: "Turn left" });
    assert.deepEqual(parseVoiceIntent("turn write"), { type: "camera-orbit", dTheta: 1.12, dPhi: 0, label: "Turn right" });
    assert.deepEqual(parseVoiceIntent("move lift"), { type: "camera-orbit", dTheta: -1.12, dPhi: 0, label: "Turn left" });
    assert.deepEqual(parseVoiceIntent("right"), { type: "camera-orbit", dTheta: 1.12, dPhi: 0, label: "Turn right" });
    assert.deepEqual(parseVoiceIntent("left"), { type: "camera-orbit", dTheta: -1.12, dPhi: 0, label: "Turn left" });
    assert.deepEqual(parseVoiceIntent("zoon in"), { type: "camera-zoom", factor: 1.34, label: "Zoom in" });
  });

  it("handles explicit wind ON/OFF, numeric speed, AoA, and phonetic aliases", () => {
    assert.deepEqual(parseVoiceIntent("no wind"), { type: "wind", enabled: false });
    assert.deepEqual(parseVoiceIntent("stop wind"), { type: "wind", enabled: false });
    assert.deepEqual(parseVoiceIntent("wind 220"), { type: "wind-speed", kmh: 220 });
    assert.deepEqual(parseVoiceIntent("a o a minus 4"), { type: "aoa", deg: -4 });
    assert.deepEqual(parseVoiceIntent("optimal angle"), { type: "aoa", optimal: true });
    assert.deepEqual(parseVoiceIntent("f one wing"), { type: "preset", preset: "f1-front-wing" });
    assert.deepEqual(parseVoiceIntent("swan neck"), { type: "preset", preset: "swan-neck-wing" });
    assert.deepEqual(parseVoiceIntent("concorde"), { type: "preset", preset: "ogival-delta" });
    assert.deepEqual(parseVoiceIntent("porsche coupe"), { type: "preset", preset: "speedform-coupe" });
    assert.deepEqual(parseVoiceIntent("ducted fan"), { type: "preset", preset: "ducted-fan" });
  });

  it("handles live sculpting, DRS, hydrofoil medium, exports, and silent typed Q&A", () => {
    assert.deepEqual(parseVoiceIntent("smooth it"), { type: "tool", tool: "smooth" });
    assert.deepEqual(parseVoiceIntent("bigger brush"), { type: "brush-size", delta: 0.08 });
    assert.deepEqual(parseVoiceIntent("mirror off"), { type: "symmetry", enabled: false });
    assert.deepEqual(parseVoiceIntent("open d r s"), { type: "drs", open: true });
    assert.deepEqual(parseVoiceIntent("water mode"), { type: "medium", medium: "water-hydrofoil" });
    assert.deepEqual(parseVoiceIntent("export s v g"), { type: "export-svg-ribs" });
    assert.deepEqual(parseVoiceIntent("export g l b"), { type: "export-glb" });
    assert.deepEqual(parseVoiceIntent("what's the drag?"), { type: "query", topic: "drag" });
    assert.deepEqual(parseVoiceIntent("will it stall?"), { type: "query", topic: "stall" });
    assert.deepEqual(parseVoiceIntent("what model is this?"), { type: "query", topic: "model" });
    assert.deepEqual(parseVoiceIntent("what is the wind speed"), { type: "query", topic: "wind-info" });
    assert.equal(parseVoiceIntent("blah blah random chatter"), null);
  });
});
