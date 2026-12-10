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

export interface HardwareMicroTextures {
  brushedCollarRoughness: CanvasTexture;
  brushedCollarBump: CanvasTexture;
  beadBlastedRoughness: CanvasTexture;
  beadBlastedBump: CanvasTexture;
  linearBrushedRoughness: CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG for zero-404 procedural hardware micro-textures. */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates an HDR studio photography lightformer environment map baked once via PMREMGenerator.
 * Models a dark luxury aerospace gallery with:
 * - Warm-white elongated overhead strip softbox
 * - Cool-silver side cyclorama fill panel (warm/cool studio temperature contrast)
 * - Twin grazing warm-champagne rim strips
 * - Soft upward golden emitter bounce disc
 */
export function createStudioEnvironmentMap(
  renderer: WebGLRenderer,
): WebGLRenderTarget {
  const studio = new Scene();
  studio.background = new Color("#050507");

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

  // 1. Primary overhead elongated warm-white studio strip softbox
  addLightformer(
    new PlaneGeometry(12.5, 2.8),
    "#fff6e8",
    3.2,
    [0.8, 7.2, 1.2],
    [0, 0, 0],
  );

  // 2. Secondary overhead architectural light ring for smooth curved reflections
  addLightformer(
    new RingGeometry(3.8, 4.9, 48),
    "#f7e4c6",
    1.55,
    [0, 8.6, 0],
    [0, 0, 0],
  );

  // 3. Cool-silver side cyclorama fill panel (crisp warm/cool gallery contrast)
  addLightformer(
    new PlaneGeometry(9.0, 5.5),
    "#cddcf2",
    1.65,
    [-9.5, 2.8, 3.8],
    [0, 0.2, 0],
  );

  // 4. Warm champagne-gold grazing rear rim strip
  addLightformer(
    new PlaneGeometry(10.5, 2.2),
    "#f6c87a",
    2.65,
    [-2.5, 2.4, -9.2],
    [0, 0, 0],
  );

  // 5. Right-side satin champagne kicker strip
  addLightformer(
    new PlaneGeometry(6.8, 2.0),
    "#f0b86e",
    2.05,
    [9.0, 2.2, -3.5],
    [0, 0, 0],
  );

  // 6. Focused warm optical aperture bounce disc beneath specimen
  addLightformer(
    new CircleGeometry(3.2, 36),
    "#ffdca0",
    1.95,
    [0, -6.5, 0],
    [0, 0, 0],
  );

  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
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
