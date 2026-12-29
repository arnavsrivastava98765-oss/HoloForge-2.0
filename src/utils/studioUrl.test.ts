import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decodeStudioShareParams,
  encodeStudioShareUrl,
} from "./studioUrl";

describe("studioUrl", () => {
  it("parses valid configuration parameters accurately", () => {
    const parsed = decodeStudioShareParams(
      "?p=f1-front-wing&m=liquid-chrome&w=obsidian-noir&aoa=8&speed=210&wind=1&flow=speed",
    );
    assert.deepEqual(parsed, {
      preset: "f1-front-wing",
      finish: "liquid-chrome",
      mood: "obsidian-noir",
      aoaDeg: 8,
      speedKmh: 210,
      windEnabled: true,
      flowMode: "speed",
    });
  });

  it("rejects unknown enum values and clamps out-of-range numbers", () => {
    const parsed = decodeStudioShareParams(
      "?p=evil-wing&m=rainbow&w=unknown-world&flow=plasma&aoa=99&speed=9999&wind=0",
    );
    assert.equal(parsed.preset, undefined);
    assert.equal(parsed.finish, undefined);
    assert.equal(parsed.mood, undefined);
    assert.equal(parsed.flowMode, undefined);
    assert.equal(parsed.aoaDeg, 25);
    assert.equal(parsed.speedKmh, 300);
    assert.equal(parsed.windEnabled, false);
  });

  it("round-trips encoded shareable URLs cleanly", () => {
    const url = encodeStudioShareUrl("https://holo-forge-2-0.vercel.app/", {
      preset: "stealth-uav",
      finish: "forged-gold-carbon",
      mood: "arctic-studio",
      aoaDeg: -4,
      speedKmh: 165,
      windEnabled: true,
      flowMode: "vortex",
    });
    assert.ok(url.includes("autostart=1"));
    const search = url.slice(url.indexOf("?"));
    assert.deepEqual(decodeStudioShareParams(search), {
      preset: "stealth-uav",
      finish: "forged-gold-carbon",
      mood: "arctic-studio",
      aoaDeg: -4,
      speedKmh: 165,
      windEnabled: true,
      flowMode: "vortex",
    });
  });
});
