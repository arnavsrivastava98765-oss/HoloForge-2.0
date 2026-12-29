import {
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  RingGeometry,
  Scene,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { StudioMoodId } from "../types";

export interface HardwareMicroTextures {
  brushedCollarRoughness: CanvasTexture;
  brushedCollarBump: CanvasTexture;
  beadBlastedRoughness: CanvasTexture;
  beadBlastedBump: CanvasTexture;
  linearBrushedRoughness: CanvasTexture;
  dispose: () => void;
}

export interface StudioMoodPalette {
  fogColor: string;
  fogDensity: number;
  exposure: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  emitterColor: string;
  emitterBaseIntensity: number;
  mirrorAccent: string;
  causticPrimary: string;
  causticSecondary: string;
  causticIntensity: number;
  softboxKeyTint: string;
  softboxRimTint: string;
  backgroundHex?: string;
  floorBase?: string;
}

export const STUDIO_MOOD_PALETTES: Record<StudioMoodId, StudioMoodPalette> = {
  "golden-atelier": {
    fogColor: "#060709",
    fogDensity: 0.036,
    exposure: 1.08,
    keyColor: "#fff6ea",
    keyIntensity: 2.05,
    rimColor: "#ebd0a6",
    rimIntensity: 1.24,
    hemiSky: "#9fb2c8",
    hemiGround: "#0a0908",
    hemiIntensity: 0.78,
    emitterColor: "#f6d496",
    emitterBaseIntensity: 1.85,
    mirrorAccent: "#d69e52",
    causticPrimary: "#e0a34d",
    causticSecondary: "#f08038",
    causticIntensity: 0.85,
    softboxKeyTint: "#fff5e3",
    softboxRimTint: "#f5c270",
  },
  "arctic-studio": {
    fogColor: "#050912",
    fogDensity: 0.033,
    exposure: 1.12,
    keyColor: "#f2f8ff",
    keyIntensity: 2.2,
    rimColor: "#a8d6ff",
    rimIntensity: 1.45,
    hemiSky: "#c4def8",
    hemiGround: "#070c14",
    hemiIntensity: 0.92,
    emitterColor: "#a6dcff",
    emitterBaseIntensity: 1.75,
    mirrorAccent: "#6eb5e8",
    causticPrimary: "#7ec8f8",
    causticSecondary: "#c2e6ff",
    causticIntensity: 0.82,
    softboxKeyTint: "#eef7ff",
    softboxRimTint: "#9ed4ff",
  },
  "obsidian-noir": {
    fogColor: "#020305",
    fogDensity: 0.038,
    exposure: 1.14,
    keyColor: "#f8f6f2",
    keyIntensity: 2.35,
    rimColor: "#dce6f4",
    rimIntensity: 1.95,
    hemiSky: "#7d8b9e",
    hemiGround: "#030406",
    hemiIntensity: 0.56,
    emitterColor: "#e5a654",
    emitterBaseIntensity: 1.25,
    mirrorAccent: "#cfa164",
    causticPrimary: "#d8a868",
    causticSecondary: "#8ea4c2",
    causticIntensity: 0.08,
    softboxKeyTint: "#f7f5f0",
    softboxRimTint: "#c8d6ea",
    backgroundHex: "#020305",
    floorBase: "#06070a",
  },
  "sunset-atelier": {
    fogColor: "#0b0508",
    fogDensity: 0.036,
    exposure: 1.1,
    keyColor: "#ffe0c2",
    keyIntensity: 2.15,
    rimColor: "#f28e78",
    rimIntensity: 1.52,
    hemiSky: "#9d6c8c",
    hemiGround: "#100608",
    hemiIntensity: 0.74,
    emitterColor: "#ffaa74",
    emitterBaseIntensity: 1.9,
    mirrorAccent: "#d97856",
    causticPrimary: "#f2925a",
    causticSecondary: "#d85884",
    causticIntensity: 0.9,
    softboxKeyTint: "#ffdfc0",
    softboxRimTint: "#f57c6e",
  },
  "emerald-vault": {
    fogColor: "#030b08",
    fogDensity: 0.036,
    exposure: 1.09,
    keyColor: "#eefcf5",
    keyIntensity: 2.02,
    rimColor: "#6be6b0",
    rimIntensity: 1.48,
    hemiSky: "#74b09a",
    hemiGround: "#040a07",
    hemiIntensity: 0.76,
    emitterColor: "#74ebb8",
    emitterBaseIntensity: 1.78,
    mirrorAccent: "#38a87e",
    causticPrimary: "#46d89e",
    causticSecondary: "#b8f2d8",
    causticIntensity: 0.86,
    softboxKeyTint: "#e8faf2",
    softboxRimTint: "#64e2ab",
  },
  "cyber-neon": {
    fogColor: "#060412",
    fogDensity: 0.035,
    exposure: 1.12,
    keyColor: "#d6f2ff",
    keyIntensity: 1.92,
    rimColor: "#f264dc",
    rimIntensity: 1.78,
    hemiSky: "#6b78c8",
    hemiGround: "#090414",
    hemiIntensity: 0.7,
    emitterColor: "#4ae8ff",
    emitterBaseIntensity: 2.0,
    mirrorAccent: "#b456e8",
    causticPrimary: "#36e2ff",
    causticSecondary: "#ef52d8",
    causticIntensity: 0.96,
    softboxKeyTint: "#c4f4ff",
    softboxRimTint: "#f45ce0",
  },
  "deep-space": {
    fogColor: "#020307",
    fogDensity: 0.028,
    exposure: 1.06,
    keyColor: "#ffffff",
    keyIntensity: 2.45,
    rimColor: "#98b8f4",
    rimIntensity: 1.62,
    hemiSky: "#445478",
    hemiGround: "#010205",
    hemiIntensity: 0.34,
    emitterColor: "#b8d4ff",
    emitterBaseIntensity: 1.55,
    mirrorAccent: "#6b84ba",
    causticPrimary: "#8cb4f5",
    causticSecondary: "#d8e6ff",
    causticIntensity: 0.62,
    softboxKeyTint: "#f6f9ff",
    softboxRimTint: "#88aef4",
  },
};

/** Deterministic PRNG for zero-404 procedural hardware micro-textures. */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates an HDR studio photography lightformer environment map baked once via PMREMGenerator
 * for the requested studio lighting mood across all 7 bespoke studio worlds.
 */
export function createStudioEnvironmentMap(
  renderer: WebGLRenderer,
  mood: StudioMoodId = "golden-atelier",
): WebGLRenderTarget {
  const studio = new Scene();
  const bgMap: Record<StudioMoodId, string> = {
    "golden-atelier": "#050507",
    "arctic-studio": "#050912",
    "obsidian-noir": "#020305",
    "sunset-atelier": "#0a0408",
    "emerald-vault": "#020a07",
    "cyber-neon": "#060312",
    "deep-space": "#010206",
  };
  studio.background = new Color(bgMap[mood]);

  const disposables: Array<{ dispose(): void }> = [];

  const addLightformer = (
    geometry: PlaneGeometry | RingGeometry | CircleGeometry,
    colorHex: string,
    intensity: number,
    position: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ): void => {
    const color = new Color(colorHex).multiplyScalar(intensity);
    const material = new MeshBasicMaterial({
      color,
      side: DoubleSide,
      toneMapped: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    studio.add(mesh);
    disposables.push(geometry, material);
  };

  if (mood === "arctic-studio") {
    // High-key crisp icy-platinum aerospace bay with slatted overhead light blades
    addLightformer(new PlaneGeometry(14.0, 0.62), "#f6fbff", 4.6, [0.0, 7.4, 2.1]);
    addLightformer(new PlaneGeometry(14.0, 0.56), "#e4f2ff", 4.1, [0.0, 7.4, 0.0]);
    addLightformer(new PlaneGeometry(14.0, 0.52), "#cde6ff", 3.6, [0.0, 7.4, -2.1]);
    addLightformer(new RingGeometry(3.8, 5.0, 48), "#d2e9ff", 1.75, [0, 8.6, 0]);
    addLightformer(new PlaneGeometry(9.6, 5.8), "#9cc8f8", 1.9, [-9.5, 2.8, 3.8], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(10.8, 1.4), "#bce4ff", 3.0, [-2.4, 2.5, -9.2]);
    addLightformer(new PlaneGeometry(7.2, 1.2), "#dff0ff", 2.4, [9.0, 2.4, -3.5]);
    addLightformer(new CircleGeometry(3.4, 36), "#b4e0ff", 1.95, [0, -6.5, 0]);
  } else if (mood === "obsidian-noir") {
    // Porsche / F1 wind-tunnel negative-fill bay: slatted overhead light blades for crisp Liquid Chrome streaks
    addLightformer(new PlaneGeometry(14.0, 0.52), "#fbf9f5", 5.2, [0.0, 7.6, 2.2]);
    addLightformer(new PlaneGeometry(14.0, 0.48), "#eef4ff", 4.6, [0.0, 7.6, 0.0]);
    addLightformer(new PlaneGeometry(14.0, 0.44), "#e8eef7", 3.9, [0.0, 7.6, -2.2]);
    addLightformer(new PlaneGeometry(11.5, 0.58), "#dce6f6", 3.5, [-2.6, 2.2, -9.4]);
    addLightformer(new PlaneGeometry(8.2, 0.72), "#f2c68a", 3.1, [9.2, 1.9, -3.0]);
    addLightformer(new PlaneGeometry(6.4, 1.6), "#6e8099", 0.95, [-9.8, 2.2, 4.0], [0, 0.2, 0]);
    addLightformer(new CircleGeometry(2.8, 36), "#d8ad74", 1.15, [0, -6.5, 0]);
  } else if (mood === "sunset-atelier") {
    // Golden-hour Venetian copper overhead strip + magenta-rose horizon bounce + violet shadow cyclorama
    addLightformer(new PlaneGeometry(12.8, 2.6), "#ffe2c0", 3.4, [1.2, 7.0, 1.4]);
    addLightformer(new RingGeometry(3.6, 4.8, 48), "#f5aa7c", 1.75, [0, 8.6, 0]);
    addLightformer(new PlaneGeometry(9.2, 5.2), "#b874a4", 1.55, [-9.4, 2.6, 3.8], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(11.0, 2.4), "#ff8260", 2.95, [-2.2, 2.0, -9.2]);
    addLightformer(new PlaneGeometry(7.2, 2.1), "#f26494", 2.35, [9.0, 2.1, -3.4]);
    addLightformer(new CircleGeometry(3.3, 36), "#ff9e68", 2.1, [0, -6.5, 0]);
  } else if (mood === "emerald-vault") {
    // High-jewelry botanical vault with cool ivory skylight and luminous jade-emerald rim blades
    addLightformer(new PlaneGeometry(12.2, 2.7), "#f0fdf6", 3.25, [0.6, 7.4, 1.0]);
    addLightformer(new RingGeometry(3.8, 4.9, 48), "#8af0c4", 1.7, [0, 8.6, 0]);
    addLightformer(new PlaneGeometry(9.0, 5.2), "#58b896", 1.65, [-9.4, 2.8, 3.6], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(10.6, 2.2), "#38e09e", 2.75, [-2.4, 2.4, -9.2]);
    addLightformer(new PlaneGeometry(6.8, 1.9), "#c4fae0", 2.15, [9.2, 2.2, -3.2]);
    addLightformer(new CircleGeometry(3.2, 36), "#4ee4a8", 2.0, [0, -6.5, 0]);
  } else if (mood === "cyber-neon") {
    // Split cyan-electric & orchid-magenta neon strip bars for wet midnight specular streaks
    addLightformer(new PlaneGeometry(12.4, 1.8), "#d2f6ff", 3.3, [0.4, 7.4, 1.2]);
    addLightformer(new PlaneGeometry(11.2, 1.9), "#1ee4ff", 3.2, [-8.8, 2.6, 3.2], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(11.2, 1.9), "#f848d8", 3.15, [8.8, 2.4, -3.0], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(10.4, 1.6), "#6c5cff", 2.65, [-2.0, 2.5, -9.2]);
    addLightformer(new RingGeometry(3.6, 4.6, 48), "#7cecff", 1.6, [0, 8.6, 0]);
    addLightformer(new CircleGeometry(3.2, 36), "#4ae4ff", 2.15, [0, -6.5, 0]);
  } else if (mood === "deep-space") {
    // High-contrast orbital solar blades with cold lunar-blue rim strips and near-black deep void
    addLightformer(new PlaneGeometry(13.2, 0.42), "#ffffff", 5.2, [1.2, 7.6, 1.6]);
    addLightformer(new PlaneGeometry(12.2, 0.36), "#dceaff", 4.3, [0.6, 7.6, -1.4]);
    addLightformer(new PlaneGeometry(9.6, 0.9), "#9ec0ff", 3.15, [-3.0, 2.6, -9.5]);
    addLightformer(new PlaneGeometry(5.8, 0.72), "#d6e6ff", 2.6, [9.4, 1.8, -3.5]);
    addLightformer(new PlaneGeometry(4.5, 2.0), "#465e94", 0.65, [-9.8, 2.2, 4.0], [0, 0.2, 0]);
    addLightformer(new CircleGeometry(2.3, 36), "#a6c8ff", 1.45, [0, -6.5, 0]);
  } else {
    // Golden Atelier: warm champagne slatted overhead blades + cool cyclorama contrast
    addLightformer(new PlaneGeometry(13.6, 0.56), "#fff5e2", 4.6, [0.4, 7.3, 2.0]);
    addLightformer(new PlaneGeometry(13.6, 0.5), "#ffe8c6", 4.1, [0.4, 7.3, 0.0]);
    addLightformer(new PlaneGeometry(13.6, 0.46), "#f6d8aa", 3.5, [0.4, 7.3, -2.0]);
    addLightformer(new RingGeometry(3.8, 4.9, 48), "#f7e4c6", 1.5, [0, 8.6, 0]);
    addLightformer(new PlaneGeometry(9.0, 5.5), "#cddcf2", 1.55, [-9.5, 2.8, 3.8], [0, 0.2, 0]);
    addLightformer(new PlaneGeometry(10.5, 1.3), "#f6c87a", 2.85, [-2.5, 2.4, -9.2]);
    addLightformer(new PlaneGeometry(6.8, 1.1), "#f0b86e", 2.25, [9.0, 2.2, -3.5]);
    addLightformer(new CircleGeometry(3.2, 36), "#ffdca0", 1.85, [0, -6.5, 0]);
  }

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.032);

  pmrem.dispose();
  for (const item of disposables) {
    item.dispose();
  }

  return target;
}

function configureDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = Math.max(1, Math.min(anisotropy, 8));
  texture.needsUpdate = true;
  return texture;
}

/**
 * Synthesizes crisp, zero-404 procedural PBR micro-roughness and bump textures
 * for machined bronze collars, bead-blasted obsidian plinths, and brushed cooling fins.
 */
export function createHardwareMicroTextures(
  maxAnisotropy: number,
): HardwareMicroTextures {
  const size = 256;

  // 1. Lathe-turned concentric brushed metallic grooves (for aperture bezel collar)
  const collarRoughCanvas = document.createElement("canvas");
  collarRoughCanvas.width = size;
  collarRoughCanvas.height = size;
  const collarRoughCtx = collarRoughCanvas.getContext("2d");

  const collarBumpCanvas = document.createElement("canvas");
  collarBumpCanvas.width = size;
  collarBumpCanvas.height = size;
  const collarBumpCtx = collarBumpCanvas.getContext("2d");

  if (collarRoughCtx && collarBumpCtx) {
    const rImg = collarRoughCtx.createImageData(size, size);
    const bImg = collarBumpCtx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      const fineGroove = Math.sin(y * 1.85) * 0.5 + 0.5;
      const macroBand = Math.sin(y * 0.24 + hash2(y, 3.1) * 0.6) * 0.5 + 0.5;
      const bandNoise = hash2(0.5, y);
      for (let x = 0; x < size; x += 1) {
        const idx = (y * size + x) * 4;
        const streak =
          fineGroove * 0.36 +
          macroBand * 0.24 +
          bandNoise * 0.26 +
          hash2(x * 0.12, y) * 0.14;
        const rVal = Math.round(52 + streak * 64); // roughness 0.20..0.45
        const bVal = Math.round(92 + streak * 110);
        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;

        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
    }
    collarRoughCtx.putImageData(rImg, 0, 0);
    collarBumpCtx.putImageData(bImg, 0, 0);
  }

  // 2. Fine bead-blasted matte anodized obsidian micro-grain (for primary base plinth)
  const beadRoughCanvas = document.createElement("canvas");
  beadRoughCanvas.width = size;
  beadRoughCanvas.height = size;
  const beadRoughCtx = beadRoughCanvas.getContext("2d");

  const beadBumpCanvas = document.createElement("canvas");
  beadBumpCanvas.width = size;
  beadBumpCanvas.height = size;
  const beadBumpCtx = beadBumpCanvas.getContext("2d");

  if (beadRoughCtx && beadBumpCtx) {
    const rImg = beadRoughCtx.createImageData(size, size);
    const bImg = beadBumpCtx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const idx = (y * size + x) * 4;
        const fine = hash2(x, y);
        const soft =
          (hash2(Math.floor(x / 2), Math.floor(y / 2)) +
            hash2(Math.floor(x / 4), Math.floor(y / 4))) *
          0.5;
        const grain = fine * 0.65 + soft * 0.35;
        const rVal = Math.round(156 + grain * 58); // matte anodized 0.61..0.84
        const bVal = Math.round(104 + grain * 86);
        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;

        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
    }
    beadRoughCtx.putImageData(rImg, 0, 0);
    beadBumpCtx.putImageData(bImg, 0, 0);
  }

  // 3. Linear brushed satin dark-metal grain (for radial cooling fins & outer gimbal)
  const linearCanvas = document.createElement("canvas");
  linearCanvas.width = size;
  linearCanvas.height = size;
  const linearCtx = linearCanvas.getContext("2d");
  if (linearCtx) {
    const img = linearCtx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      const rowNoise = hash2(y, 17.3);
      for (let x = 0; x < size; x += 1) {
        const idx = (y * size + x) * 4;
        const brush =
          rowNoise * 0.55 +
          hash2(x * 0.06, y) * 0.3 +
          (Math.sin(y * 1.1) * 0.5 + 0.5) * 0.15;
        const val = Math.round(78 + brush * 72);
        img.data[idx] = val;
        img.data[idx + 1] = val;
        img.data[idx + 2] = val;
        img.data[idx + 3] = 255;
      }
    }
    linearCtx.putImageData(img, 0, 0);
  }

  const brushedCollarRoughness = configureDataTexture(
    collarRoughCanvas,
    maxAnisotropy,
    4,
    2,
  );
  const brushedCollarBump = configureDataTexture(
    collarBumpCanvas,
    maxAnisotropy,
    4,
    2,
  );
  const beadBlastedRoughness = configureDataTexture(
    beadRoughCanvas,
    maxAnisotropy,
    4,
    4,
  );
  const beadBlastedBump = configureDataTexture(
    beadBumpCanvas,
    maxAnisotropy,
    4,
    4,
  );
  const linearBrushedRoughness = configureDataTexture(
    linearCanvas,
    maxAnisotropy,
    2,
    2,
  );

  return {
    brushedCollarRoughness,
    brushedCollarBump,
    beadBlastedRoughness,
    beadBlastedBump,
    linearBrushedRoughness,
    dispose: () => {
      brushedCollarRoughness.dispose();
      brushedCollarBump.dispose();
      beadBlastedRoughness.dispose();
      beadBlastedBump.dispose();
      linearBrushedRoughness.dispose();
    },
  };
}
