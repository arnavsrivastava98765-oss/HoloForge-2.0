import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  ShaderMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { PresetId } from "../types";
import { clamp01, lerp, smoothstep, TAU } from "../utils/math";
import {
  createFlapMaterial,
  createLaserScanDiscMaterial,
  createSkeletonMaterial,
  type FlapUniforms,
  type LaserScanDiscUniforms,
  type SkeletonUniforms,
} from "./shaders";

const SCENE_TARGET_SIZE = 2.7;

interface ArticulatedFlap {
  pivot: Group;
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  uniforms: FlapUniforms;
  baseRollZ: number;
  sideSign: number;
  isF1Cascade: boolean;
}

interface NormalizationTransform {
  center: Vector3;
  scale: number;
}

function nacaThickness(xc: number, thickness: number): number {
  const x = clamp01(xc);
  return (
    5 *
    thickness *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x)
  );
}

function nacaCamber(xc: number, camber: number, camberPos: number): number {
  const x = clamp01(xc);
  const p = Math.max(0.05, camberPos);
  if (x < p) {
    return (camber / (p * p)) * (2 * p * x - x * x);
  }
  return (camber / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
}

/** Lightweight local BufferGeometry merger (positions + normals + indices) to keep draw calls minimal. */
function mergeGeometries(geometries: BufferGeometry[]): BufferGeometry {
  if (geometries.length === 0) {
    const empty = new BufferGeometry();
    empty.setAttribute("position", new BufferAttribute(new Float32Array(0), 3));
    empty.setAttribute("normal", new BufferAttribute(new Float32Array(0), 3));
    return empty;
  }

  let totalVertices = 0;
  let totalIndices = 0;

  const prepared = geometries.map((g) => {
    if (!g.getAttribute("normal")) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute("position") as BufferAttribute;
    const idx = g.getIndex();
    totalVertices += pos.count;
    totalIndices += idx ? idx.count : pos.count;
    return g;
  });

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const indices =
    totalVertices >= 65535
      ? new Uint32Array(totalIndices)
      : new Uint16Array(totalIndices);

  let vertexOffset = 0;
  let indexOffset = 0;

  for (const g of prepared) {
    const pos = g.getAttribute("position") as BufferAttribute;
    const norm = g.getAttribute("normal") as BufferAttribute;
    const idx = g.getIndex();

    for (let i = 0; i < pos.count; i += 1) {
      const dst = (vertexOffset + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);

      normals[dst] = norm.getX(i);
      normals[dst + 1] = norm.getY(i);
      normals[dst + 2] = norm.getZ(i);
    }

    if (idx) {
      for (let i = 0; i < idx.count; i += 1) {
        indices[indexOffset + i] = idx.getX(i) + vertexOffset;
      }
      indexOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i += 1) {
        indices[indexOffset + i] = vertexOffset + i;
      }
      indexOffset += pos.count;
    }

    vertexOffset += pos.count;
    g.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  merged.setIndex(new BufferAttribute(indices, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function buildTubeFromPoints(
  points: Vector3[],
  radius: number,
  closed: boolean,
  tubularSegments: number,
  radialSegments = 6,
): BufferGeometry {
  const curve = new CatmullRomCurve3(points, closed, "centripetal");
  return new TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
}

/** Builds a tapered holographic airfoil control surface with hinge pivot at x = 0, y = 0, z = 0. */
function buildFlapBladeGeometry(params: {
  spanLength: number;
  rootChord: number;
  tipChord: number;
  thickness: number;
  camber: number;
  sweepX: number;
  dihedralY: number;
}): BufferGeometry {
  const {
    spanLength,
    rootChord,
    tipChord,
    thickness,
    camber,
    sweepX,
    dihedralY,
  } = params;

  const loopSamples = 24;
  const spanSamples = 10;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < spanSamples; s += 1) {
    const u = s / (spanSamples - 1);
    const z = (u - 0.5) * spanLength;
    const chord = lerp(rootChord, tipChord, u);
    const xOff = (u - 0.5) * sweepX;
    const yOff = (u - 0.5) * dihedralY;

    for (let k = 0; k < loopSamples; k += 1) {
      const angle = (k / loopSamples) * TAU;
      const xc = 0.5 * (1 + Math.cos(angle));
      const upper = Math.sin(angle) >= 0;
      const yt = nacaThickness(xc, thickness);
      const yc = nacaCamber(xc, camber, 0.42);
      const y = (upper ? yc + yt : yc - yt) * chord + yOff;
      const x = xc * chord + xOff;
      positions.push(x, y, z);
    }
  }

  for (let s = 0; s < spanSamples - 1; s += 1) {
    for (let k = 0; k < loopSamples; k += 1) {
      const next = (k + 1) % loopSamples;
      const a = s * loopSamples + k;
      const b = s * loopSamples + next;
      const c = (s + 1) * loopSamples + k;
      const d = (s + 1) * loopSamples + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Cap both ends cleanly
  const startCapIdx = spanSamples * loopSamples;
  positions.push(
    rootChord * 0.42 - sweepX * 0.5,
    -dihedralY * 0.5,
    -spanLength * 0.5,
  );
  for (let k = 0; k < loopSamples; k += 1) {
    const next = (k + 1) % loopSamples;
    indices.push(startCapIdx, k, next);
  }

  const endCapIdx = startCapIdx + 1;
  positions.push(
    tipChord * 0.42 + sweepX * 0.5,
    dihedralY * 0.5,
    spanLength * 0.5,
  );
  const lastRing = (spanSamples - 1) * loopSamples;
  for (let k = 0; k < loopSamples; k += 1) {
    const next = (k + 1) % loopSamples;
    indices.push(endCapIdx, lastRing + next, lastRing + k);
  }

  const geom = new BufferGeometry();
  geom.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function computeNormalization(points: Vector3[], targetSize: number): NormalizationTransform {
  const box = new Box3();
  for (const p of points) {
    box.expandByPoint(p);
  }
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
  return { center, scale: targetSize / maxDim };
}

function applyNorm(p: Vector3, norm: NormalizationTransform): Vector3 {
  return p.clone().sub(norm.center).multiplyScalar(norm.scale);
}

/**
 * Generates and animates the illuminated internal aerospace rib-and-spar skeleton,
 * tungsten stress-node joints, and articulated control surfaces (ailerons / F1 DRS flaps / elevons).
 */
export class WingSkeleton {
  public readonly group = new Group();

  private readonly ribBundle = createSkeletonMaterial({
    name: "holo-internal-ribs",
    color: "#6b4a26",
    glowColor: "#b5884d",
    opacity: 0.30,
  });

  private readonly sparBundle = createSkeletonMaterial({
    name: "holo-internal-spars",
    color: "#876134",
    glowColor: "#cfa466",
    opacity: 0.36,
  });

  private readonly nodeBundle = createSkeletonMaterial({
    name: "holo-stress-nodes",
    color: "#b8672e",
    glowColor: "#e6b67c",
    opacity: 0.44,
  });

  private readonly laserScanRing: Mesh<CircleGeometry, ShaderMaterial>;
  private readonly laserScanUniforms: LaserScanDiscUniforms;
  private readonly laserScanOuter: Mesh<TorusGeometry, MeshBasicMaterial>;

  private ribsMesh: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  private sparsMesh: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  private nodesMesh: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  private flaps: ArticulatedFlap[] = [];
  private enabled = true;

  private readonly scratchNodeMatrix = new Matrix4();

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.group.visible = false;
      this.laserScanRing.visible = false;
      this.laserScanOuter.visible = false;
    }
  }

  public constructor(preset: PresetId) {
    this.group.name = "wing-aerospace-skeleton";

    const scanPlaneGeo = new CircleGeometry(1.58, 72);
    scanPlaneGeo.rotateX(-Math.PI / 2);
    const scanDiscBundle = createLaserScanDiscMaterial();
    this.laserScanUniforms = scanDiscBundle.uniforms;
    this.laserScanRing = new Mesh(scanPlaneGeo, scanDiscBundle.material);
    this.laserScanRing.visible = false;
    this.laserScanRing.renderOrder = 5;
    this.group.add(this.laserScanRing);

    const scanRimGeo = new TorusGeometry(1.58, 0.0065, 10, 72);
    scanRimGeo.rotateX(Math.PI / 2);
    const scanRimMat = new MeshBasicMaterial({
      color: new Color("#e8bf74"),
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.laserScanOuter = new Mesh(scanRimGeo, scanRimMat);
    this.laserScanOuter.visible = false;
    this.laserScanOuter.renderOrder = 5;
    this.group.add(this.laserScanOuter);

    this.loadPreset(preset);
  }

  public loadPreset(preset: PresetId): void {
    this.clearMeshes();

    if (preset === "drone-wing") {
      this.buildDroneWingSkeleton();
    } else if (preset === "f1-front-wing") {
      this.buildF1FrontWingSkeleton();
    } else if (preset === "stealth-uav") {
      this.buildStealthUavSkeleton();
    } else if (preset === "wrist-splint") {
      this.buildWristSplintSkeleton();
    } else if (preset === "swan-neck-wing") {
      this.buildF1FrontWingSkeleton();
    } else if (preset === "ogival-delta") {
      this.buildStealthUavSkeleton();
    } else if (preset === "ducted-fan") {
      this.buildClaySphereSkeleton();
    } else {
      this.buildSpeedformSkeleton();
    }
  }

  private clearMeshes(): void {
    if (this.ribsMesh) {
      this.group.remove(this.ribsMesh);
      this.ribsMesh.geometry.dispose();
      this.ribsMesh = null;
    }
    if (this.sparsMesh) {
      this.group.remove(this.sparsMesh);
      this.sparsMesh.geometry.dispose();
      this.sparsMesh = null;
    }
    if (this.nodesMesh) {
      this.group.remove(this.nodesMesh);
      this.nodesMesh.geometry.dispose();
      this.nodesMesh = null;
    }
    for (const flap of this.flaps) {
      this.group.remove(flap.pivot);
      flap.mesh.geometry.dispose();
      flap.mesh.material.dispose();
    }
    this.flaps = [];
  }

  private attachStaticParts(
    ribGeos: BufferGeometry[],
    sparGeos: BufferGeometry[],
    nodePoints: Vector3[],
    nodeRadius = 0.017,
  ): void {
    const ribsGeo = mergeGeometries(ribGeos);
    this.ribsMesh = new Mesh(ribsGeo, this.ribBundle.material);
    this.ribsMesh.name = "aerospace-internal-ribs";
    this.ribsMesh.renderOrder = 2;
    this.group.add(this.ribsMesh);

    const sparsGeo = mergeGeometries(sparGeos);
    this.sparsMesh = new Mesh(sparsGeo, this.sparBundle.material);
    this.sparsMesh.name = "aerospace-main-spars";
    this.sparsMesh.renderOrder = 2;
    this.group.add(this.sparsMesh);

    const nodeGeos: BufferGeometry[] = [];
    for (const pt of nodePoints) {
      const oct = new OctahedronGeometry(nodeRadius, 0);
      this.scratchNodeMatrix.makeTranslation(pt.x, pt.y, pt.z);
      oct.applyMatrix4(this.scratchNodeMatrix);
      nodeGeos.push(oct);
    }
    const nodesGeo = mergeGeometries(nodeGeos);
    this.nodesMesh = new Mesh(nodesGeo, this.nodeBundle.material);
    this.nodesMesh.name = "aerospace-stress-nodes";
    this.nodesMesh.renderOrder = 2;
    this.group.add(this.nodesMesh);
  }

  private dronePoint(
    signedSpan: number,
    xc: number,
    yScale = 1,
    surfaceSide: "center" | "upper" | "lower" = "center",
  ): Vector3 {
    const halfSpan = 1.5;
    const abs = Math.abs(signedSpan);
    const chord = lerp(1, 0.42, Math.pow(abs, 1.15));
    const sweep = 0.34 * abs;
    const dihedral = 0.16 * Math.pow(abs, 1.6);
    const twist = -0.075 * Math.pow(abs, 1.4);
    const tipRound = 1 - 0.35 * Math.pow(smoothstep(0.86, 1, abs), 0.8);

    const yc = nacaCamber(xc, 0.035, 0.4);
    const yt = nacaThickness(xc, 0.14);
    let ly = yc;
    if (surfaceSide === "upper") ly = yc + yt * yScale;
    if (surfaceSide === "lower") ly = yc - yt * yScale;
    ly *= tipRound;

    const lx = (xc - 0.25) * chord;
    const yChord = ly * chord;
    const cos = Math.cos(twist);
    const sin = Math.sin(twist);

    return new Vector3(
      lx * cos - yChord * sin + sweep,
      lx * sin + yChord * cos + dihedral,
      signedSpan * halfSpan,
    );
  }

  private buildDroneWingSkeleton(): void {
    // Reconstruct exact outer preset bounding transform
    const samplePts: Vector3[] = [];
    for (let i = 0; i <= 32; i += 1) {
      const s = (i / 32) * 2 - 1;
      for (const xc of [0, 0.25, 0.5, 0.75, 1]) {
        samplePts.push(this.dronePoint(s, xc, 1, "upper"));
        samplePts.push(this.dronePoint(s, xc, 1, "lower"));
      }
    }
    const norm = computeNormalization(samplePts, SCENE_TARGET_SIZE);

    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];

    // 15 illuminated internal NACA airfoil ribs inset cleanly inside the translucent skin
    const ribStations = [
      -0.91, -0.78, -0.65, -0.52, -0.39, -0.26, -0.13, 0, 0.13, 0.26, 0.39,
      0.52, 0.65, 0.78, 0.91,
    ];
    const loopSteps = 34;

    for (const s of ribStations) {
      const pts: Vector3[] = [];
      for (let k = 0; k < loopSteps; k += 1) {
        const angle = (k / loopSteps) * TAU;
        const xc = clamp01(0.035 + 0.92 * 0.5 * (1 + Math.cos(angle)));
        const side = Math.sin(angle) >= 0 ? "upper" : "lower";
        pts.push(applyNorm(this.dronePoint(s, xc, 0.84, side), norm));
      }
      const ribRadius = Math.abs(s) < 0.05 ? 0.0105 : 0.0078;
      ribGeos.push(buildTubeFromPoints(pts, ribRadius, true, 38, 6));

      // Tungsten load-sensor joints where ribs intersect front & rear main spars
      nodePoints.push(applyNorm(this.dronePoint(s, 0.28, 0, "center"), norm));
      nodePoints.push(applyNorm(this.dronePoint(s, 0.64, 0, "center"), norm));
    }

    // Continuous tip-to-tip front main spar, rear structural spar, and leading-edge D-nose stringer
    const sparSpecs = [
      { xc: 0.28, radius: 0.0145 },
      { xc: 0.64, radius: 0.011 },
      { xc: 0.06, radius: 0.0072 },
    ];
    for (const spec of sparSpecs) {
      const pts: Vector3[] = [];
      const steps = 42;
      for (let i = 0; i <= steps; i += 1) {
        const s = lerp(-0.94, 0.94, i / steps);
        pts.push(applyNorm(this.dronePoint(s, spec.xc, 0, "center"), norm));
      }
      sparGeos.push(buildTubeFromPoints(pts, spec.radius, false, 48, 7));
    }

    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.0225);

    // Port and starboard hinged trailing-edge aileron flaps with a crisp aerodynamic slot gap
    for (const sideSign of [-1, 1]) {
      const sInner = sideSign * 0.28;
      const sOuter = sideSign * 0.86;
      const pInner = applyNorm(this.dronePoint(sInner, 0.94, 0, "center"), norm);
      const pOuter = applyNorm(this.dronePoint(sOuter, 0.94, 0, "center"), norm);

      // Slight aft clearance so the moving trailing-edge aileron silhouette reads unmistakably
      pInner.x += 0.025;
      pOuter.x += 0.025;

      const mid = pInner.clone().add(pOuter).multiplyScalar(0.5);
      const spanLen = Math.abs(pOuter.z - pInner.z);
      const dX = pOuter.x - pInner.x;
      const dY = pOuter.y - pInner.y;

      const rootChord = lerp(1, 0.42, Math.pow(0.28, 1.15)) * 0.27 * norm.scale;
      const tipChord = lerp(1, 0.42, Math.pow(0.86, 1.15)) * 0.27 * norm.scale;

      // Order geometry so u = 0 is -z and u = 1 is +z
      const isStarboard = sideSign > 0;
      const bladeGeo = buildFlapBladeGeometry({
        spanLength: spanLen,
        rootChord: isStarboard ? rootChord : tipChord,
        tipChord: isStarboard ? tipChord : rootChord,
        thickness: 0.15,
        camber: 0.035,
        sweepX: isStarboard ? dX : -dX,
        dihedralY: isStarboard ? dY : -dY,
      });

      const flapBundle = createFlapMaterial();
      const pivot = new Group();
      pivot.name = sideSign > 0 ? "starboard-aileron-pivot" : "port-aileron-pivot";
      pivot.position.copy(mid);

      const mesh = new Mesh(bladeGeo, flapBundle.material);
      mesh.name = sideSign > 0 ? "starboard-aileron" : "port-aileron";
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      pivot.add(mesh);
      this.group.add(pivot);

      this.flaps.push({
        pivot,
        mesh,
        uniforms: flapBundle.uniforms,
        baseRollZ: 0,
        sideSign,
        isF1Cascade: false,
      });
    }
  }

  private f1Point(
    signedSpan: number,
    xc: number,
    yScale = 1,
    surfaceSide: "center" | "upper" | "lower" = "center",
  ): Vector3 {
    const halfSpan = 1.6;
    const abs = Math.abs(signedSpan);
    const chord = lerp(1, 0.86, Math.pow(abs, 1.5));
    const centerLift = 0.1 * Math.pow(smoothstep(0.45, 0, abs), 1.2);
    const outboardRise = 0.12 * Math.pow(abs, 2.2);
    const twist = lerp(0.06, -0.02, abs);

    const yt = nacaThickness(xc, 0.1);
    let yc = nacaCamber(xc, 0.085, 0.42);
    yc += 0.17 * Math.pow(smoothstep(0.45, 1, xc), 1.6);

    let ly = yc;
    if (surfaceSide === "upper") ly = yc + yt * yScale;
    if (surfaceSide === "lower") ly = yc - yt * yScale;

    const lx = (xc - 0.25) * chord;
    const yChord = ly * chord;
    const cos = Math.cos(twist);
    const sin = Math.sin(twist);

    return new Vector3(
      lx * cos - yChord * sin + 0.04 * abs,
      lx * sin + yChord * cos + centerLift + outboardRise,
      signedSpan * halfSpan,
    );
  }

  private buildF1FrontWingSkeleton(): void {
    const samplePts: Vector3[] = [];
    for (let i = 0; i <= 32; i += 1) {
      const s = (i / 32) * 2 - 1;
      for (const xc of [0, 0.25, 0.5, 0.75, 1]) {
        samplePts.push(this.f1Point(s, xc, 1, "upper"));
        samplePts.push(this.f1Point(s, xc, 1, "lower"));
      }
    }
    // Include endplate height bounds matching GeometryFactory.ts
    for (const s of [-1, 1]) {
      samplePts.push(new Vector3(0.45, 0.72, s * 1.6));
      samplePts.push(new Vector3(-0.45, -0.22, s * 1.6));
    }
    const norm = computeNormalization(samplePts, SCENE_TARGET_SIZE);

    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];

    // 13 internal F1 airfoil ribs
    const ribStations = [
      -0.84, -0.7, -0.56, -0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42, 0.56, 0.7,
      0.84,
    ];
    const loopSteps = 34;

    for (const s of ribStations) {
      const pts: Vector3[] = [];
      for (let k = 0; k < loopSteps; k += 1) {
        const angle = (k / loopSteps) * TAU;
        const xc = clamp01(0.04 + 0.91 * 0.5 * (1 + Math.cos(angle)));
        const side = Math.sin(angle) >= 0 ? "upper" : "lower";
        pts.push(applyNorm(this.f1Point(s, xc, 0.82, side), norm));
      }
      const radius = Math.abs(s) <= 0.16 ? 0.0105 : 0.0076;
      ribGeos.push(buildTubeFromPoints(pts, radius, true, 36, 6));

      nodePoints.push(applyNorm(this.f1Point(s, 0.28, 0, "center"), norm));
      nodePoints.push(applyNorm(this.f1Point(s, 0.64, 0, "center"), norm));
    }

    // Endplate vertical structural frames at port & starboard tips
    for (const side of [-1, 1]) {
      const plateLoop: Vector3[] = [];
      for (let k = 0; k < 28; k += 1) {
        const angle = (k / 28) * TAU;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const px = Math.sign(cos) * Math.pow(Math.abs(cos), 0.42) * 0.39 + 0.04;
        const py =
          Math.sign(sin) * Math.pow(Math.abs(sin), 0.42) * 0.40 + 0.28;
        plateLoop.push(applyNorm(new Vector3(px, py, side * 1.54), norm));
      }
      ribGeos.push(buildTubeFromPoints(plateLoop, 0.0085, true, 32, 6));
    }

    // Twin continuous main spars + leading-edge titanium beam
    for (const spec of [
      { xc: 0.28, radius: 0.014 },
      { xc: 0.64, radius: 0.0105 },
      { xc: 0.06, radius: 0.007 },
    ]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 40; i += 1) {
        const s = lerp(-0.92, 0.92, i / 40);
        pts.push(applyNorm(this.f1Point(s, spec.xc, 0, "center"), norm));
      }
      sparGeos.push(buildTubeFromPoints(pts, spec.radius, false, 44, 7));
    }

    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.0215);

    // Dual articulated upper F1 DRS / cascade flaps suspended cleanly above the rear slot gap
    for (const sideSign of [-1, 1]) {
      const sInner = sideSign * 0.16;
      const sOuter = sideSign * 0.84;
      const pInner = applyNorm(this.f1Point(sInner, 0.48, 0, "center"), norm);
      const pOuter = applyNorm(this.f1Point(sOuter, 0.48, 0, "center"), norm);

      // Clear elevated slot gap above mainplane so multi-element F1 DRS articulation reads cleanly
      pInner.y += 0.21;
      pOuter.y += 0.23;

      const mid = pInner.clone().add(pOuter).multiplyScalar(0.5);
      const spanLen = Math.abs(pOuter.z - pInner.z);
      const dX = pOuter.x - pInner.x;
      const dY = pOuter.y - pInner.y;

      const isStarboard = sideSign > 0;
      const bladeGeo = buildFlapBladeGeometry({
        spanLength: spanLen,
        rootChord: 0.38,
        tipChord: 0.33,
        thickness: 0.12,
        camber: 0.07,
        sweepX: isStarboard ? dX : -dX,
        dihedralY: isStarboard ? dY : -dY,
      });

      const flapBundle = createFlapMaterial();
      const pivot = new Group();
      pivot.name =
        sideSign > 0 ? "starboard-f1-drs-pivot" : "port-f1-drs-pivot";
      pivot.position.copy(mid);
      pivot.rotation.z = 0.24; // default F1 high-downforce rear kick

      const mesh = new Mesh(bladeGeo, flapBundle.material);
      mesh.name = sideSign > 0 ? "starboard-f1-drs" : "port-f1-drs";
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      pivot.add(mesh);
      this.group.add(pivot);

      this.flaps.push({
        pivot,
        mesh,
        uniforms: flapBundle.uniforms,
        baseRollZ: 0.24,
        sideSign,
        isF1Cascade: true,
      });
    }
  }

  private buildStealthUavSkeleton(): void {
    const length = 2.6;
    const samplePts: Vector3[] = [];
    const evalSection = (t: number, scaleFactor = 1): Vector3[] => {
      const planform =
        Math.pow(smoothstep(0, 0.62, t), 0.72) *
        (1 - 0.82 * Math.pow(smoothstep(0.62, 1, t), 1.35));
      const halfWidth = Math.max(0.012, planform * 1.45) * scaleFactor;
      const bodyRise =
        0.3 *
        Math.exp(-Math.pow((t - 0.42) / 0.3, 2)) *
        (1 - 0.35 * smoothstep(0.75, 1, t));
      const halfHeight = Math.max(0.01, bodyRise * 0.62 + 0.02) * scaleFactor;
      const x = t * length - length * 0.5;
      const loop: Vector3[] = [];
      for (let k = 0; k < 32; k += 1) {
        const angle = (k / 32) * TAU;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const lz = Math.sign(cos) * Math.pow(Math.abs(cos), 0.78) * halfWidth;
        let ly = Math.sign(sin) * Math.pow(Math.abs(sin), 0.78) * halfHeight;
        if (ly < 0) ly *= 0.52;
        loop.push(new Vector3(x, ly + bodyRise * 0.1, lz));
      }
      return loop;
    };

    for (let i = 0; i <= 24; i += 1) {
      samplePts.push(...evalSection(i / 24, 1));
    }
    const norm = computeNormalization(samplePts, SCENE_TARGET_SIZE);

    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];

    // 9 internal transverse stealth bulkheads
    for (const t of [0.16, 0.26, 0.36, 0.46, 0.55, 0.63, 0.72, 0.81, 0.9]) {
      const loop = evalSection(t, 0.86).map((p) => applyNorm(p, norm));
      ribGeos.push(buildTubeFromPoints(loop, 0.008, true, 34, 6));

      const x = t * length - length * 0.5;
      const bodyRise =
        0.3 *
        Math.exp(-Math.pow((t - 0.42) / 0.3, 2)) *
        (1 - 0.35 * smoothstep(0.75, 1, t));
      nodePoints.push(applyNorm(new Vector3(x, bodyRise * 0.14, 0), norm));
    }

    // Central spine keel spar + twin swept wing spars
    const keelPts: Vector3[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const t = lerp(0.08, 0.94, i / 24);
      const x = t * length - length * 0.5;
      const bodyRise =
        0.3 *
        Math.exp(-Math.pow((t - 0.42) / 0.3, 2)) *
        (1 - 0.35 * smoothstep(0.75, 1, t));
      keelPts.push(applyNorm(new Vector3(x, bodyRise * 0.14, 0), norm));
    }
    sparGeos.push(buildTubeFromPoints(keelPts, 0.015, false, 30, 7));

    for (const side of [-1, 1]) {
      const diag = [
        applyNorm(new Vector3(-0.62, 0.04, 0), norm),
        applyNorm(new Vector3(-0.08, 0.05, side * 0.58), norm),
        applyNorm(new Vector3(0.30, 0.02, side * 1.18), norm),
      ];
      sparGeos.push(buildTubeFromPoints(diag, 0.012, false, 24, 6));
      nodePoints.push(diag[1].clone());
      nodePoints.push(diag[2].clone());
    }

    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.018);

    // Twin articulated aft elevons along the chevron trailing edges
    for (const sideSign of [-1, 1]) {
      const pInner = applyNorm(new Vector3(0.95, 0.015, sideSign * 0.36), norm);
      const pOuter = applyNorm(new Vector3(0.46, 0.01, sideSign * 1.02), norm);
      const mid = pInner.clone().add(pOuter).multiplyScalar(0.5);
      const spanLen = Math.abs(pOuter.z - pInner.z);
      const dX = pOuter.x - pInner.x;
      const isStarboard = sideSign > 0;

      const bladeGeo = buildFlapBladeGeometry({
        spanLength: spanLen,
        rootChord: 0.24,
        tipChord: 0.21,
        thickness: 0.12,
        camber: 0.02,
        sweepX: isStarboard ? dX : -dX,
        dihedralY: 0,
      });

      const flapBundle = createFlapMaterial();
      const pivot = new Group();
      pivot.name =
        sideSign > 0 ? "starboard-uav-elevon-pivot" : "port-uav-elevon-pivot";
      pivot.position.copy(mid);

      const mesh = new Mesh(bladeGeo, flapBundle.material);
      mesh.name = sideSign > 0 ? "starboard-uav-elevon" : "port-uav-elevon";
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      pivot.add(mesh);
      this.group.add(pivot);

      this.flaps.push({
        pivot,
        mesh,
        uniforms: flapBundle.uniforms,
        baseRollZ: 0,
        sideSign,
        isF1Cascade: false,
      });
    }
  }

  private buildWristSplintSkeleton(): void {
    const length = 2.4;
    const openingDeg = 128;
    const start = (-openingDeg / 2) * (Math.PI / 180) - Math.PI / 2;
    const end = (openingDeg / 2) * (Math.PI / 180) - Math.PI / 2;

    const evalPoint = (t: number, arcU: number, radiusScale = 1): Vector3 => {
      const radius =
        (lerp(0.62, 0.42, smoothstep(0, 0.72, t)) +
          0.09 * smoothstep(0.82, 1, t)) *
        radiusScale;
      const angle = lerp(start, end, arcU);
      const axisDrop = -0.22 * Math.pow(t, 2.1) + 0.05 * Math.sin(t * Math.PI);
      const x = t * length - length * 0.5;
      return new Vector3(
        x,
        -Math.sin(angle) * radius + axisDrop,
        Math.cos(angle) * radius * 0.92,
      );
    };

    const samplePts: Vector3[] = [];
    for (let i = 0; i <= 20; i += 1) {
      const t = i / 20;
      for (let k = 0; k <= 12; k += 1) {
        samplePts.push(evalPoint(t, k / 12, 1));
      }
    }
    const norm = computeNormalization(samplePts, SCENE_TARGET_SIZE);

    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];

    for (const t of [0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.92]) {
      const pts: Vector3[] = [];
      for (let k = 0; k <= 18; k += 1) {
        pts.push(applyNorm(evalPoint(t, k / 18, 0.93), norm));
      }
      ribGeos.push(buildTubeFromPoints(pts, 0.0085, false, 24, 6));
      nodePoints.push(applyNorm(evalPoint(t, 0.5, 0.93), norm));
      nodePoints.push(applyNorm(evalPoint(t, 0.14, 0.93), norm));
      nodePoints.push(applyNorm(evalPoint(t, 0.86, 0.93), norm));
    }

    for (const arcU of [0.14, 0.5, 0.86]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 24; i += 1) {
        pts.push(applyNorm(evalPoint(lerp(0.06, 0.94, i / 24), arcU, 0.93), norm));
      }
      sparGeos.push(buildTubeFromPoints(pts, 0.011, false, 28, 6));
    }

    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.016);
  }

  private buildSpeedformSkeleton(): void {
    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];
    const stations = [-0.95, -0.55, -0.1, 0.35, 0.8];
    for (const sx of stations) {
      const w = 0.56 - Math.abs(sx) * 0.24;
      const h = 0.22 + (sx < 0.2 ? 0.14 * Math.exp(-sx * sx * 3.5) : 0.04);
      const pts: Vector3[] = [];
      for (let i = 0; i <= 24; i += 1) {
        const a = (i / 24) * TAU;
        pts.push(new Vector3(sx, Math.sin(a) * h * 0.6 + 0.05, Math.cos(a) * w * 0.82));
      }
      ribGeos.push(buildTubeFromPoints(pts, 0.0085, true, 24, 6));
      nodePoints.push(new Vector3(sx, 0.18, 0));
    }
    sparGeos.push(
      buildTubeFromPoints(
        [new Vector3(-1.02, 0.02, 0), new Vector3(0.0, 0.22, 0), new Vector3(0.95, 0.06, 0)],
        0.011,
        false,
        24,
        6,
      ),
    );
    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.018);
  }

  private buildClaySphereSkeleton(): void {
    const ribGeos: BufferGeometry[] = [];
    const sparGeos: BufferGeometry[] = [];
    const nodePoints: Vector3[] = [];

    // Tri-axial precision geodesic calibration rings inside the translucent sphere
    const radii = [0.88, 0.64];
    for (const r of radii) {
      const ringXY = new TorusGeometry(r, 0.0085, 6, 48);
      ribGeos.push(ringXY);

      const ringYZ = new TorusGeometry(r, 0.0085, 6, 48);
      ringYZ.rotateY(Math.PI / 2);
      ribGeos.push(ringYZ);

      const ringXZ = new TorusGeometry(r, 0.0085, 6, 48);
      ringXZ.rotateX(Math.PI / 2);
      sparGeos.push(ringXZ);
    }

    // Inner glowing icosahedron structural core
    const core = new IcosahedronGeometry(0.32, 0);
    sparGeos.push(core);

    const cardinals = [
      new Vector3(0.88, 0, 0),
      new Vector3(-0.88, 0, 0),
      new Vector3(0, 0.88, 0),
      new Vector3(0, -0.88, 0),
      new Vector3(0, 0, 0.88),
      new Vector3(0, 0, -0.88),
    ];
    nodePoints.push(...cardinals);

    this.attachStaticParts(ribGeos, sparGeos, nodePoints, 0.024);
  }

  public update(params: {
    timeSeconds: number;
    flexAmount: number;
    flexSpan: number;
    flapAngleRad: number;
    buildActive: number;
    ribBuildY: number;
    skinBuildY: number;
    skeletonOpacity: number;
    slicerActive: number;
    slicerHeight: number;
    groupMatrixWorld: Matrix4;
  }): void {
    if (!this.enabled) {
      this.group.visible = false;
      this.laserScanRing.visible = false;
      this.laserScanOuter.visible = false;
      return;
    }

    const bundles: SkeletonUniforms[] = [
      this.ribBundle.uniforms,
      this.sparBundle.uniforms,
      this.nodeBundle.uniforms,
    ];

    for (const u of bundles) {
      u.uTime.value = params.timeSeconds;
      u.uFlexAmount.value = params.flexAmount;
      u.uFlexSpan.value = params.flexSpan;
      u.uBuildActive.value = params.buildActive;
      u.uRibBuildY.value = params.ribBuildY;
      u.uSlicerActive.value = params.slicerActive;
      u.uSlicerHeight.value = params.slicerHeight;
    }

    this.ribBundle.uniforms.uOpacity.value = 0.28 * params.skeletonOpacity;
    this.sparBundle.uniforms.uOpacity.value = 0.34 * params.skeletonOpacity;
    this.nodeBundle.uniforms.uOpacity.value = 0.42 * params.skeletonOpacity;

    // Climbing horizontal laser scan ring synced to the active outer-skin weave plane
    const showScan = params.buildActive > 0.015 && params.skeletonOpacity > 0.2;
    this.laserScanRing.visible = showScan;
    this.laserScanOuter.visible = showScan;
    if (showScan) {
      this.laserScanRing.position.y = params.skinBuildY;
      this.laserScanOuter.position.y = params.skinBuildY;
      const radiusScale = Math.max(0.75, params.flexSpan / 1.35);
      this.laserScanRing.scale.set(radiusScale, 1, radiusScale);
      this.laserScanOuter.scale.set(radiusScale, 1, radiusScale);
      this.laserScanUniforms.uTime.value = params.timeSeconds;
      this.laserScanUniforms.uOpacity.value = 0.88 * params.buildActive;
      this.laserScanOuter.material.opacity = 0.68 * params.buildActive;
    }

    const visible = params.skeletonOpacity > 0.03;
    this.group.visible = visible;
    if (!visible) {
      return;
    }

    for (const flap of this.flaps) {
      flap.pivot.rotation.z = flap.baseRollZ + params.flapAngleRad;
      flap.pivot.updateMatrix();

      const u = flap.uniforms;
      u.uTime.value = params.timeSeconds;
      u.uOpacity.value = 0.94 * params.skeletonOpacity;
      u.uFlexAmount.value = params.flexAmount;
      u.uFlexSpan.value = params.flexSpan;
      u.uBuildActive.value = params.buildActive;
      u.uBuildY.value = params.skinBuildY;
      u.uSlicerActive.value = params.slicerActive;
      u.uSlicerHeight.value = params.slicerHeight;
      u.uHingeToModel.value.copy(flap.pivot.matrix);
      u.uGroupMatrix.value.copy(params.groupMatrixWorld);
    }
  }

  public dispose(): void {
    this.clearMeshes();
    this.laserScanRing.geometry.dispose();
    this.laserScanRing.material.dispose();
    this.laserScanOuter.geometry.dispose();
    this.laserScanOuter.material.dispose();
    this.ribBundle.material.dispose();
    this.sparBundle.material.dispose();
    this.nodeBundle.material.dispose();
  }
}
