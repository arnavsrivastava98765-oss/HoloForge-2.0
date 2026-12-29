import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  FrontSide,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineSegments,
  MOUSE,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Spherical,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import {
  DEFAULT_CUSTOM_SURFACE,
  PRESET_BY_ID,
  TEST_MEDIUMS,
} from "../constants";
import type {
  AeroDynamicsSnapshot,
  AeroMetricsSnapshot,
  BaselineMetrics,
  BrushHit,
  BrushSettings,
  CaliperState,
  CameraPresetId,
  CustomModelMeta,
  EngineCallbacks,
  ExportSummary,
  FlowVizMode,
  OpticalFinishId,
  PolarSweepResult,
  PresetId,
  SlicerSettings,
  StageStyleId,
  StudioCustomSurface,
  StudioMoodId,
  TestMediumId,
  VisualMode,
  WakeSlicerSettings,
  WindSettings,
} from "../types";
import {
  exportAirfoilRibsSvg,
  exportGlbFile,
  exportObjFile,
} from "../utils/cadExporters";
import { downloadArrayBuffer, sanitiseFilename } from "../utils/download";
import { clamp, damp, mulberry32 } from "../utils/math";
import { runAoAPolarSweep } from "./AeroLab";
import { AeroMetrics } from "./AeroMetrics";
import { AeroPhysics } from "./AeroPhysics";
import { computeCaliperMeasurement } from "./CadImporter";
import { HoloProjectorStage } from "./HoloProjectorStage";
import { SculptMesh } from "./SculptMesh";
import {
  createFloorGridMaterial,
  createGhostCompareMaterial,
  createReticleMaterial,
  createSurfaceMaterials,
  createSymmetryPlaneMaterial,
  createWakeSlicerMaterial,
  OpticalCinemaShader,
  type GhostCompareUniforms,
  type ReticleUniforms,
  type SurfaceMaterialBundle,
  type WakeSlicerUniforms,
} from "./shaders";
import { SpatialField } from "./SpatialField";
import { resolveOpticalSurface } from "./StudioCustomizer";
import {
  createHardwareMicroTextures,
  createStudioEnvironmentMap,
  STUDIO_MOOD_PALETTES,
  type HardwareMicroTextures,
} from "./StudioEnvironment";
import { WindTunnel } from "./WindTunnel";
import { WingHologramAnimator } from "./WingHologramAnimator";
import { WingSkeleton } from "./WingSkeleton";

export interface HoloEngineCallbacks extends Partial<EngineCallbacks> {
  onFps?: (fps: number) => void;
  onDynamics?: (dynamics: AeroDynamicsSnapshot) => void;
  onOptimizeProgress?: (progress: number, running: boolean) => void;
  onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
  onRendererStatus?: (
    status: "initializing" | "ready" | "lost" | "restored",
  ) => void;
  onCaliperChange?: (state: CaliperState) => void;
  onTurntableChange?: (active: boolean) => void;
}

interface HandReticle {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  uniforms: ReticleUniforms;
}

const DEFAULT_BRUSH: BrushSettings = {
  tool: "pull",
  radius: 0.32,
  strength: 0.12,
  symmetry: false,
};

const DEFAULT_WIND: WindSettings = {
  enabled: false,
  speedKmh: 96,
  angleOfAttackDeg: 3,
  rakeMode: "vertical",
  rakeOffset: 0,
  smokeDensity: 0.56,
};

const DEFAULT_SLICER: SlicerSettings = {
  enabled: false,
  layerPercent: 50,
};

const DEFAULT_WAKE_SLICER: WakeSlicerSettings = {
  enabled: false,
  station: 0.45,
};

const CAMERA_PRESET_VIEWS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [4.15, 2.02, 4.62], target: [0, -0.06, 0] },
  "leading-edge": { pos: [2.42, 0.92, 3.05], target: [0.18, -0.04, 0.25] },
  vortex: { pos: [-3.85, 1.38, 3.45], target: [0.2, -0.05, 0] },
  "mirror-glide": { pos: [4.55, 0.48, 3.15], target: [0, -0.32, 0] },
  "macro-ribs": { pos: [2.05, 1.38, 2.78], target: [0, 0.04, 0.16] },
  "aero-plan": { pos: [0.22, 5.75, 0.92], target: [0, 0, 0] },
};

const NOOP = (): void => undefined;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/**
 * Owns all Three.js state, frame rendering, sculpt input, particles,
 * post-processing and binary STL export.
 */
export class HoloEngine {
  private readonly host: HTMLElement;
  private readonly callbacks: Required<HoloEngineCallbacks>;
  private readonly isSoftwareGl: boolean;

  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer | null;
  private readonly renderPass: RenderPass | null;
  private readonly bloomPass: UnrealBloomPass | null;
  private readonly cinemaPass: ShaderPass | null;
  private readonly outputPass: OutputPass | null;

  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly windDirection = new Vector3(1, 0, 0);
  private readonly scratchSize = new Vector3();
  private readonly scratchOffset = new Vector3();
  private readonly scratchWorldNormal = new Vector3();
  private readonly scratchUnitZ = new Vector3(0, 0, 1);
  private readonly scratchRenderSize = new Vector2();
  private readonly spherical = new Spherical();
  private activeRecorder: MediaRecorder | null = null;
  private activeRecorderTimeout = 0;

  private readonly modelGroup = new Group();
  private readonly surface: SurfaceMaterialBundle;
  private readonly sculpt: SculptMesh;
  private readonly hologramBack: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly wireframe: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly ghostMesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly ghostUniforms: GhostCompareUniforms;
  private readonly compareBaselineMesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly floorDatum: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly wakeSlicerMesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly wakeSlicerUniforms: WakeSlicerUniforms;
  private readonly caliperGroup = new Group();
  private readonly caliperPinA: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly caliperPinB: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly caliperBeam: Line<BufferGeometry, LineBasicMaterial>;
  private readonly wingSkeleton: WingSkeleton;
  private readonly wingAnimator = new WingHologramAnimator();
  private readonly projectorStage: HoloProjectorStage;
  private readonly keyLight: DirectionalLight;
  private readonly rimLight: DirectionalLight;
  private readonly hemiLight: HemisphereLight;
  private readonly emitterLight: PointLight;
  private readonly envTargets = new Map<StudioMoodId, WebGLRenderTarget>();
  private readonly microTextures: HardwareMicroTextures;
  private readonly spatialField = new SpatialField();
  private readonly metrics = new AeroMetrics();
  private readonly aeroPhysics = new AeroPhysics();
  private readonly windTunnel: WindTunnel;

  private readonly floor: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly floorUniforms: ReturnType<
    typeof createFloorGridMaterial
  >["uniforms"];

  private readonly symmetryPlane: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly symmetryUniforms: ReturnType<
    typeof createSymmetryPlaneMaterial
  >["uniforms"];

  private readonly brushRing: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly handReticles: Record<"left" | "right", HandReticle>;
  private readonly dust: Points<BufferGeometry, PointsMaterial>;

  private specimenMinY = -0.32;
  private specimenMaxY = 0.36;
  private specimenHalfSpan = 1.35;
  private specimenHalfChord = 0.52;
  private specimenLocalMaxSpan = 2.42;

  private readonly resizeObserver: ResizeObserver;

  private preset: PresetId;
  private customModelMeta: CustomModelMeta | null = null;
  private brush: BrushSettings = { ...DEFAULT_BRUSH };
  private wind: WindSettings = { ...DEFAULT_WIND };
  private slicer: SlicerSettings = { ...DEFAULT_SLICER };
  private wakeSlicer: WakeSlicerSettings = { ...DEFAULT_WAKE_SLICER };
  private visualMode: VisualMode = "hologram";
  private opticalFinish: OpticalFinishId = "smoked-carbon";
  private customSurface: StudioCustomSurface = { ...DEFAULT_CUSTOM_SURFACE };
  private studioMood: StudioMoodId = "obsidian-noir";
  private stageStyle: StageStyleId = "halo-ring";
  private skeletonVisibilityMult = 1;
  private moodEmitterBaseIntensity = 1.85;
  private turntableActive = false;
  private caliperState: CaliperState = {
    enabled: false,
    pointA: null,
    pointB: null,
    distanceMm: null,
    deltaMm: null,
  };

  private currentMetrics: AeroMetricsSnapshot;
  private baselineMetrics: BaselineMetrics;
  private animationFrame = 0;
  private softwareTimer = 0;
  private previousFrameTime = performance.now();
  private disposed = false;
  private renderingPaused = false;
  private mouseStudioEnabled = true;

  private pointerSculpting = false;
  private externalStroke = false;
  private activePointerId: number | null = null;
  private lastStrokeTime = performance.now();

  private fpsFrames = 0;
  private fpsElapsed = 0;
  private adaptiveElapsed = 0;
  private adaptiveFrames = 0;
  private adaptiveDprScale = 1;
  private flowVizMode: FlowVizMode = "vapor";
  private testMedium: TestMediumId = "sea-level";
  private drsOpen = false;
  private exploded = false;
  private explodeFactor = 0;
  private compareActive = false;
  private compareSplit01 = 0.5;
  private lastMetricRefresh = 0;
  private lastDynamicsEmit = 0;
  private readonly reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private dissolve = 0;
  private symmetryOpacity = 0;
  private windOverlay = 0;
  private brushPulse = 0;
  private fullscreenRequested = false;

  private pendingOrbitTheta = 0;
  private pendingOrbitPhi = 0;
  private pendingZoomScale = 1;
  private targetDisplayScale = 1;
  private currentDisplayScale = 1;
  private introAnim = { active: false, elapsed: 0, duration: 2.3 };
  private readonly introStartCam = new Vector3(2.35, 0.88, 3.15);
  private readonly introEndCam = new Vector3(4.15, 2.02, 4.62);
  private cameraTween = {
    active: false,
    elapsed: 0,
    duration: 0.95,
    startPos: new Vector3(),
    endPos: new Vector3(),
    startTarget: new Vector3(),
    endTarget: new Vector3(),
  };
  private readonly reticleTargets: Record<"left" | "right", Vector3> = {
    left: new Vector3(),
    right: new Vector3(),
  };
  private readonly reticleReady: Record<"left" | "right", boolean> = {
    left: false,
    right: false,
  };

  public constructor(
    host: HTMLElement,
    preset: PresetId,
    callbacks: HoloEngineCallbacks = {},
  ) {
    this.host = host;
    this.preset = preset;

    this.callbacks = {
      onMetrics: callbacks.onMetrics ?? NOOP,
      onBrushHit: callbacks.onBrushHit ?? NOOP,
      onGeometryChanged: callbacks.onGeometryChanged ?? NOOP,
      onContextLost: callbacks.onContextLost ?? NOOP,
      onContextRestored: callbacks.onContextRestored ?? NOOP,
      onFps: callbacks.onFps ?? NOOP,
      onDynamics: callbacks.onDynamics ?? NOOP,
      onOptimizeProgress: callbacks.onOptimizeProgress ?? NOOP,
      onHistoryChange: callbacks.onHistoryChange ?? NOOP,
      onRendererStatus: callbacks.onRendererStatus ?? NOOP,
      onCaliperChange: callbacks.onCaliperChange ?? NOOP,
      onTurntableChange: callbacks.onTurntableChange ?? NOOP,
    };

    this.callbacks.onRendererStatus("initializing");
    this.isSoftwareGl = detectSoftwareGl();
    if (this.isSoftwareGl && typeof document !== "undefined") {
      document.documentElement.dataset.softwareGl = "true";
    }

    this.scene = new Scene();
    this.scene.fog = new FogExp2(new Color("#060709"), 0.036);

    this.camera = new PerspectiveCamera(41, 1, 0.05, 100);
    this.camera.position.set(4.15, 2.02, 4.62);

    this.renderer = new WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    const domElement = this.renderer.domElement;
    domElement.style.display = "block";
    domElement.style.width = "100%";
    domElement.style.height = "100%";

    this.host.replaceChildren(domElement);

    this.controls = new OrbitControls(
      this.camera,
      this.renderer.domElement,
    );
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.8;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 12;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI - 0.22;
    this.controls.target.set(0, 0, 0);
    this.controls.mouseButtons.LEFT = MOUSE.ROTATE;
    this.controls.mouseButtons.MIDDLE = MOUSE.DOLLY;
    this.controls.mouseButtons.RIGHT = MOUSE.ROTATE;
    this.controls.update();
    this.controls.addEventListener("start", this.handleUserCameraInteract);

    if (this.isSoftwareGl) {
      this.renderPass = null;
      this.bloomPass = null;
      this.cinemaPass = null;
      this.outputPass = null;
      this.composer = null;
    } else {
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.bloomPass = new UnrealBloomPass(
        new Vector2(1, 1),
        0.28,
        0.40,
        0.80,
      );
      this.cinemaPass = new ShaderPass(OpticalCinemaShader);
      this.outputPass = new OutputPass();

      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.cinemaPass);
      this.composer.addPass(this.outputPass);
    }

    // Procedural HDR studio softbox lightformer reflections + gallery lighting
    const initialEnv = createStudioEnvironmentMap(this.renderer, this.studioMood);
    this.envTargets.set(this.studioMood, initialEnv);
    this.scene.environment = initialEnv.texture;
    this.microTextures = createHardwareMicroTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    this.keyLight = new DirectionalLight("#fff6ea", 2.05);
    this.keyLight.position.set(3.2, 5.4, 3.6);
    this.scene.add(this.keyLight);

    this.rimLight = new DirectionalLight("#ebd0a6", 1.24);
    this.rimLight.position.set(-3.8, 3.2, -4.0);
    this.scene.add(this.rimLight);

    this.hemiLight = new HemisphereLight("#9fb2c8", "#0a0908", 0.78);
    this.scene.add(this.hemiLight);

    this.emitterLight = new PointLight("#f6d496", 2.2, 6.6, 1.75);
    this.emitterLight.position.set(0, -1.16, 0);
    this.scene.add(this.emitterLight);

    this.surface = createSurfaceMaterials();
    this.sculpt = new SculptMesh(preset, this.surface.hologram);
    this.sculpt.mesh.renderOrder = 3;

    this.hologramBack = new Mesh(
      this.sculpt.currentGeometry,
      this.surface.hologramBack,
    );
    this.hologramBack.name = "holographic-inner-glass-depth";
    this.hologramBack.renderOrder = 1;

    this.wireframe = new Mesh(
      this.sculpt.currentGeometry,
      this.surface.wireframe,
    );
    this.wireframe.name = "holographic-wire-overlay";
    this.wireframe.scale.setScalar(1.0025);
    this.wireframe.renderOrder = 4;

    const ghostBundle = createGhostCompareMaterial();
    this.ghostUniforms = ghostBundle.uniforms;
    this.ghostMesh = new Mesh(
      this.sculpt.createBaselineGeometryCopy(),
      ghostBundle.material,
    );
    this.ghostMesh.name = "baseline-ghost-mesh";
    this.ghostMesh.scale.setScalar(1.006);
    this.ghostMesh.renderOrder = 5;
    this.ghostMesh.visible = false;

    this.compareBaselineMesh = new Mesh(
      this.ghostMesh.geometry,
      new MeshStandardMaterial({
        color: "#98a9be",
        roughness: 0.34,
        metalness: 0.58,
        emissive: "#0c1118",
        emissiveIntensity: 0.35,
      }),
    );
    this.compareBaselineMesh.name = "compare-baseline-solid";
    this.compareBaselineMesh.renderOrder = 3;
    this.compareBaselineMesh.visible = false;

    const pinGeo = new SphereGeometry(0.032, 18, 14);
    const pinMatA = new MeshBasicMaterial({ color: "#48d6ff" });
    const pinMatB = new MeshBasicMaterial({ color: "#f6c26b" });
    this.caliperPinA = new Mesh(pinGeo, pinMatA);
    this.caliperPinB = new Mesh(pinGeo.clone(), pinMatB);
    this.caliperPinA.visible = false;
    this.caliperPinB.visible = false;
    this.caliperPinA.renderOrder = 12;
    this.caliperPinB.renderOrder = 12;

    const beamGeo = new BufferGeometry();
    beamGeo.setAttribute(
      "position",
      new Float32BufferAttribute(new Float32Array(6), 3),
    );
    const beamMat = new LineBasicMaterial({
      color: "#7be2ff",
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.caliperBeam = new Line(beamGeo, beamMat);
    this.caliperBeam.visible = false;
    this.caliperBeam.renderOrder = 12;
    this.caliperGroup.name = "laser-caliper-group";
    this.caliperGroup.add(this.caliperPinA, this.caliperPinB, this.caliperBeam);

    this.wingSkeleton = new WingSkeleton(preset);

    this.modelGroup.name = "holoforge-model-group";
    this.modelGroup.add(this.hologramBack);
    this.modelGroup.add(this.wingSkeleton.group);
    this.modelGroup.add(this.sculpt.mesh);
    this.modelGroup.add(this.ghostMesh);
    this.modelGroup.add(this.compareBaselineMesh);
    this.modelGroup.add(this.caliperGroup);
    this.sculpt.mesh.add(this.wireframe);
    this.scene.add(this.modelGroup);

    const wakeBundle = createWakeSlicerMaterial();
    this.wakeSlicerUniforms = wakeBundle.uniforms;
    this.wakeSlicerMesh = new Mesh(
      new PlaneGeometry(3.5, 2.3),
      wakeBundle.material,
    );
    this.wakeSlicerMesh.name = "wake-cross-section-plane";
    this.wakeSlicerMesh.rotation.y = Math.PI / 2;
    this.wakeSlicerMesh.position.set(0.85, 0.02, 0);
    this.wakeSlicerMesh.renderOrder = 6;
    this.wakeSlicerMesh.visible = false;
    this.scene.add(this.wakeSlicerMesh);

    const gridBundle = createFloorGridMaterial();
    this.floorUniforms = gridBundle.uniforms;
    this.floor = new Mesh(
      new PlaneGeometry(14, 14),
      gridBundle.material,
    );
    this.floor.name = "dark-obsidian-mirror-floor";
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -1.42;
    this.floor.renderOrder = 0;
    this.scene.add(this.floor);

    this.floorDatum = this.createFloorDatum();
    this.scene.add(this.floorDatum);

    this.projectorStage = new HoloProjectorStage(this.microTextures);
    this.scene.add(this.projectorStage.group);
    this.applyOpticalAppearance();
    this.setStudioMood(this.studioMood);
    this.setStageStyle(this.stageStyle);

    const symmetryBundle = createSymmetryPlaneMaterial();
    this.symmetryUniforms = symmetryBundle.uniforms;
    this.symmetryPlane = new Mesh(
      new PlaneGeometry(4.2, 4.2),
      symmetryBundle.material,
    );
    this.symmetryPlane.name = "bilateral-symmetry-plane";
    this.symmetryPlane.rotation.y =
      PRESET_BY_ID[this.preset].symmetryAxis === "z" ? 0 : Math.PI / 2;
    this.symmetryPlane.visible = false;
    this.scene.add(this.symmetryPlane);

    this.brushRing = new Mesh(
      new RingGeometry(0.82, 1, 72),
      new MeshBasicMaterial({
        color: "#e2b464",
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
      }),
    );
    this.brushRing.name = "sculpt-brush-ring";
    this.brushRing.visible = false;
    this.brushRing.renderOrder = 10;
    this.scene.add(this.brushRing);

    this.handReticles = {
      left: this.createHandReticle("#3ec98a"),
      right: this.createHandReticle("#e59a3c"),
    };
    this.scene.add(this.handReticles.left.mesh);
    this.scene.add(this.handReticles.right.mesh);

    this.dust = this.createDustField();
    this.scene.add(this.dust);

    this.windTunnel = new WindTunnel(this.pixelRatio);
    this.scene.add(this.windTunnel.group);

    AeroMetrics.windVector(this.wind.angleOfAttackDeg, this.windDirection);
    this.surface.uniforms.uWindDirection.value.copy(this.windDirection);

    const mediumSpec =
      TEST_MEDIUMS.find((m) => m.id === this.testMedium) ?? TEST_MEDIUMS[0];
    this.currentMetrics = this.metrics.compute({
      geometry: this.sculpt.currentGeometry,
      windDirection: this.windDirection,
      realWidthMm: this.activeRealWidthMm,
      speedKmh: this.wind.speedKmh,
      angleOfAttackDeg: this.wind.angleOfAttackDeg,
      displayScale: this.currentDisplayScale,
      densityKgM3: mediumSpec.densityKgM3,
    });
    this.baselineMetrics = {
      dragCoefficient: this.currentMetrics.dragCoefficient,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
    };

    this.spatialField.build(this.sculpt.currentGeometry);
    this.syncSpecimenStageBounds();

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.host);

    this.addEvents();
    this.handleResize();

    this.callbacks.onMetrics(this.currentMetrics);
    this.emitHistoryState();
    this.callbacks.onRendererStatus("ready");

    this.animationFrame = requestAnimationFrame(this.animate);
  }

  private get activeRealWidthMm(): number {
    return this.customModelMeta
      ? this.customModelMeta.realWidthMm
      : PRESET_BY_ID[this.preset].realWidthMm;
  }

  private get pixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const base = Math.min(window.devicePixelRatio || 1, 1.75);
    return Math.max(1, base * this.adaptiveDprScale);
  }

  private createFloorDatum(): LineSegments<BufferGeometry, LineBasicMaterial> {
    const verts: number[] = [];
    const pushSeg = (x1: number, z1: number, x2: number, z2: number): void => {
      verts.push(x1, 0, z1, x2, 0, z2);
    };

    // Subtle wind-tunnel floor ruler ticks every 0.45m (≈10 cm real scale)
    for (let i = -4; i <= 4; i += 1) {
      const x = i * 0.45;
      const tick = i % 2 === 0 ? 0.14 : 0.075;
      pushSeg(x, 1.55, x, 1.55 + tick);
      pushSeg(x, -1.55, x, -1.55 - tick);
    }

    // Minimalist corner registration bracketsframing the specimen bay
    const bx = 2.0;
    const bz = 1.65;
    const bl = 0.28;
    const corners: Array<[number, number, number, number]> = [
      [bx, bz, -1, -1],
      [-bx, bz, 1, -1],
      [bx, -bz, -1, 1],
      [-bx, -bz, 1, 1],
    ];
    for (const [cx, cz, sx, sz] of corners) {
      pushSeg(cx, cz, cx + sx * bl, cz);
      pushSeg(cx, cz, cx, cz + sz * bl);
    }

    // Subtle longitudinal center datum rail ticks
    pushSeg(-2.25, 0, -1.9, 0);
    pushSeg(1.9, 0, 2.25, 0);

    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(verts, 3));
    const mat = new LineBasicMaterial({
      color: "#cbd5e1",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const lines = new LineSegments(geo, mat);
    lines.name = "floor-datum-brackets";
    lines.position.y = -1.414;
    lines.renderOrder = 1;
    return lines;
  }

  private handleUserCameraInteract = (): void => {
    this.introAnim.active = false;
    this.cameraTween.active = false;
    if (this.turntableActive) {
      this.turntableActive = false;
      this.callbacks.onTurntableChange(false);
    }
  };

  private scheduleAfterDraw(callback: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let attempts = 0;
      const poll = (): void => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        attempts += 1;
        const status = sync
          ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
          : gl.SIGNALED;
        if (status === gl.UNSIGNALED && attempts < 24) {
          this.softwareTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.softwareTimer = window.setTimeout(callback, 80);
        }
      };
      this.softwareTimer = window.setTimeout(poll, 5);
    } else {
      this.softwareTimer = window.setTimeout(callback, 80);
    }
  }

  private createDustField(): Points<BufferGeometry, PointsMaterial> {
    const count = 900;
    const positions = new Float32Array(count * 3);
    const random = mulberry32(0x51a7f00d);

    for (let i = 0; i < count; i += 1) {
      const radius = 3 + random() * 11;
      const angle = random() * Math.PI * 2;
      const elevation = (random() * 2 - 1) * 5;

      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = elevation;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(positions, 3),
    );

    const material = new PointsMaterial({
      color: "#9ca1ab",
      size: 0.015,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: AdditiveBlending,
      sizeAttenuation: true,
    });

    const points = new Points(geometry, material);
    points.name = "holographic-dust";
    points.frustumCulled = false;
    return points;
  }

  private createHandReticle(color: string): HandReticle {
    const bundle = createReticleMaterial(color);
    const mesh = new Mesh(
      new PlaneGeometry(0.15, 0.15),
      bundle.material,
    );
    mesh.visible = false;
    mesh.renderOrder = 20;
    return { mesh, uniforms: bundle.uniforms };
  }

  private addEvents(): void {
    const canvas = this.renderer.domElement;

    canvas.addEventListener("pointerdown", this.handlePointerDown, true);
    canvas.addEventListener("pointermove", this.handlePointerMove, true);
    canvas.addEventListener("pointerup", this.handlePointerUp, true);
    canvas.addEventListener("pointercancel", this.handlePointerUp, true);
    canvas.addEventListener("pointerleave", this.handlePointerLeave);
    canvas.addEventListener("contextmenu", this.preventContextMenu);
    canvas.addEventListener(
      "webglcontextlost",
      this.handleContextLost as EventListener,
    );
    canvas.addEventListener(
      "webglcontextrestored",
      this.handleContextRestored as EventListener,
    );
  }

  private removeEvents(): void {
    const canvas = this.renderer.domElement;

    canvas.removeEventListener(
      "pointerdown",
      this.handlePointerDown,
      true,
    );
    canvas.removeEventListener(
      "pointermove",
      this.handlePointerMove,
      true,
    );
    canvas.removeEventListener("pointerup", this.handlePointerUp, true);
    canvas.removeEventListener(
      "pointercancel",
      this.handlePointerUp,
      true,
    );
    canvas.removeEventListener(
      "pointerleave",
      this.handlePointerLeave,
    );
    canvas.removeEventListener("contextmenu", this.preventContextMenu);
    canvas.removeEventListener(
      "webglcontextlost",
      this.handleContextLost as EventListener,
    );
    canvas.removeEventListener(
      "webglcontextrestored",
      this.handleContextRestored as EventListener,
    );
  }

  private preventContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private handleContextLost = (event: WebGLContextEvent): void => {
    event.preventDefault();
    this.callbacks.onRendererStatus("lost");
    this.callbacks.onContextLost();
  };

  private handleContextRestored = (): void => {
    this.callbacks.onRendererStatus("restored");
    this.callbacks.onContextRestored();
  };

  private handleResize = (): void => {
    if (this.disposed) {
      return;
    }

    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);

    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(width, height);
      this.bloomPass.resolution.set(width, height);
    }

    this.windTunnel.setPixelRatio(this.pixelRatio);

    if (this.isSoftwareGl) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private pointerToNdc(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();

    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private raycastModel(
    ndcX: number,
    ndcY: number,
  ): {
    worldPoint: Vector3;
    localPoint: Vector3;
    localNormal: Vector3;
  } | null {
    this.pointer.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const intersections = this.raycaster.intersectObject(
      this.sculpt.mesh,
      false,
    );

    const slicerOn = this.surface.uniforms.uSlicerActive.value > 0.5;
    const slicerY = this.surface.uniforms.uSlicerHeight.value;
    const hit = intersections.find(
      (item) => item.face && (!slicerOn || item.point.y <= slicerY + 0.015),
    );
    if (!hit || !hit.face) {
      return null;
    }

    const worldPoint = hit.point.clone();
    const localPoint = this.sculpt.mesh.worldToLocal(hit.point.clone());
    const localNormal = hit.face.normal.clone().normalize();

    return { worldPoint, localPoint, localNormal };
  }

  private hitFromPointer(event: PointerEvent): ReturnType<
    HoloEngine["raycastModel"]
  > {
    this.pointerToNdc(event);
    return this.raycastModel(this.pointer.x, this.pointer.y);
  }

  private showBrushHit(
    result: NonNullable<ReturnType<HoloEngine["raycastModel"]>>,
  ): void {
    this.scratchWorldNormal
      .copy(result.localNormal)
      .transformDirection(this.sculpt.mesh.matrixWorld)
      .normalize();

    this.brushRing.visible = true;
    this.brushRing.position
      .copy(result.worldPoint)
      .addScaledVector(this.scratchWorldNormal, 0.008);
    this.brushRing.quaternion.setFromUnitVectors(
      this.scratchUnitZ,
      this.scratchWorldNormal,
    );
    this.brushRing.scale.setScalar(this.brush.radius);

    const ringMaterial = this.brushRing.material;
    ringMaterial.opacity = this.pointerSculpting ? 0.9 : 0.52;

    this.surface.uniforms.uBrushActive.value = 1;
    this.surface.uniforms.uBrushPoint.value.copy(result.worldPoint);
    this.surface.uniforms.uBrushRadius.value =
      this.brush.radius * this.modelGroup.scale.x;
    this.floorUniforms.uBrushActive.value = 1;
    this.floorUniforms.uBrushPoint.value.copy(result.worldPoint);

    const hit: BrushHit = {
      point: result.worldPoint.clone(),
      normal: this.scratchWorldNormal.clone(),
      distance: this.camera.position.distanceTo(result.worldPoint),
    };
    this.callbacks.onBrushHit(hit);
  }

  private hideBrushHit(): void {
    this.brushRing.visible = false;
    this.surface.uniforms.uBrushActive.value = 0;
    this.floorUniforms.uBrushActive.value = 0;
    this.callbacks.onBrushHit(null);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (!this.mouseStudioEnabled || this.disposed) {
      return;
    }
    this.introAnim.active = false;

    const orbiting =
      event.button === 2 || (event.button === 0 && event.altKey);

    if (orbiting) {
      this.controls.enabled = true;
      return;
    }

    if (event.button !== 0) {
      return;
    }

    this.controls.enabled = false;

    const hit = this.hitFromPointer(event);
    if (!hit) {
      this.controls.enabled = true;
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    // If 3D Laser Caliper mode is active, place optical measurement pin instead of sculpting
    if (this.caliperState.enabled) {
      this.placeCaliperPin(hit.localPoint);
      this.controls.enabled = true;
      return;
    }

    this.pointerSculpting = true;
    this.activePointerId = event.pointerId;
    this.lastStrokeTime = performance.now();
    this.renderer.domElement.setPointerCapture(event.pointerId);

    this.sculpt.beginStroke();
    this.showBrushHit(hit);
    this.applySculptHit(hit, 1);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.disposed || !this.mouseStudioEnabled) {
      return;
    }

    const hit = this.hitFromPointer(event);

    if (!this.pointerSculpting) {
      if (hit) {
        this.showBrushHit(hit);
      } else {
        this.hideBrushHit();
      }
      return;
    }

    if (event.pointerId !== this.activePointerId) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    if (!hit) {
      this.hideBrushHit();
      return;
    }

    this.showBrushHit(hit);
    this.applySculptHit(hit, event.pressure > 0 ? event.pressure : 1);
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (
      !this.pointerSculpting ||
      event.pointerId !== this.activePointerId
    ) {
      this.controls.enabled = true;
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    this.pointerSculpting = false;
    this.activePointerId = null;
    this.controls.enabled = true;

    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }

    this.sculpt.endStroke();
    this.sculpt.flush(performance.now(), true);
    this.afterGeometryChanged();
  };

  private handlePointerLeave = (): void => {
    if (!this.pointerSculpting) {
      this.hideBrushHit();
    }
  };

  private applySculptHit(
    hit: NonNullable<ReturnType<HoloEngine["raycastModel"]>>,
    pressure: number,
  ): void {
    const now = performance.now();
    const deltaSeconds = clamp(
      (now - this.lastStrokeTime) / 1000,
      1 / 120,
      1 / 20,
    );
    this.lastStrokeTime = now;

    this.sculpt.applyStroke({
      point: hit.localPoint,
      normal: hit.localNormal,
      brush: this.brush,
      intensity: clamp(pressure, 0.25, 1.25),
      deltaSeconds,
    });

    this.sculpt.flush(now, false);
    this.brushPulse = 1;
  }

  private syncSpecimenStageBounds(): void {
    const geometry = this.sculpt.currentGeometry;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) {
      return;
    }

    this.specimenMinY = box.min.y;
    this.specimenMaxY = box.max.y;
    this.specimenHalfSpan = Math.max(
      0.35,
      Math.max(Math.abs(box.min.z), Math.abs(box.max.z)),
    );
    this.specimenHalfChord = Math.max(
      0.28,
      (box.max.x - box.min.x) * 0.5,
    );
    this.specimenLocalMaxSpan = Math.max(
      1e-4,
      box.max.x - box.min.x,
      box.max.y - box.min.y,
      box.max.z - box.min.z,
    );

    this.projectorStage.setSpecimenBounds(
      this.specimenHalfSpan,
      this.specimenHalfChord,
      this.specimenMinY,
    );
  }

  private afterGeometryChanged(): void {
    this.spatialField.build(this.sculpt.currentGeometry);
    this.syncSpecimenStageBounds();
    this.updateSlicerHeight();
    this.refreshMetrics(true);
    this.emitHistoryState();
    this.callbacks.onGeometryChanged();
  }

  private emitHistoryState(): void {
    this.callbacks.onHistoryChange(
      this.sculpt.canUndo,
      this.sculpt.canRedo,
    );
  }

  private refreshMetrics(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastMetricRefresh < 90) {
      return;
    }

    this.lastMetricRefresh = now;
    const mediumSpec =
      TEST_MEDIUMS.find((m) => m.id === this.testMedium) ?? TEST_MEDIUMS[0];
    this.currentMetrics = this.metrics.compute({
      geometry: this.sculpt.currentGeometry,
      windDirection: this.windDirection,
      realWidthMm: this.activeRealWidthMm,
      speedKmh: this.wind.speedKmh,
      angleOfAttackDeg: this.wind.angleOfAttackDeg,
      displayScale: this.currentDisplayScale,
      densityKgM3: mediumSpec.densityKgM3,
    });

    this.callbacks.onMetrics(this.currentMetrics);
  }

  private animate = (timeMs: number): void => {
    if (this.disposed || this.renderingPaused) {
      return;
    }

    const deltaSeconds = Math.min(
      0.05,
      Math.max(0, (timeMs - this.previousFrameTime) / 1000),
    );
    this.previousFrameTime = timeMs;

    const timeSeconds = timeMs / 1000;

    if (this.introAnim.active) {
      this.introAnim.elapsed += deltaSeconds;
      const t = Math.min(1, this.introAnim.elapsed / this.introAnim.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(
        this.introStartCam,
        this.introEndCam,
        eased,
      );
      this.camera.lookAt(this.controls.target);
      if (t >= 1) {
        this.introAnim.active = false;
      }
    } else if (this.cameraTween.active) {
      this.cameraTween.elapsed += deltaSeconds;
      const t = Math.min(1, this.cameraTween.elapsed / this.cameraTween.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(
        this.cameraTween.startPos,
        this.cameraTween.endPos,
        eased,
      );
      this.controls.target.lerpVectors(
        this.cameraTween.startTarget,
        this.cameraTween.endTarget,
        eased,
      );
      this.camera.lookAt(this.controls.target);
      if (t >= 1) {
        this.cameraTween.active = false;
      }
    } else if (this.turntableActive && !this.pointerSculpting) {
      this.scratchOffset
        .copy(this.camera.position)
        .sub(this.controls.target);
      this.spherical.setFromVector3(this.scratchOffset);
      this.spherical.theta += deltaSeconds * 0.34;
      this.scratchOffset.setFromSpherical(this.spherical);
      this.camera.position
        .copy(this.controls.target)
        .add(this.scratchOffset);
      this.camera.lookAt(this.controls.target);
    }

    if (
      Math.abs(this.pendingOrbitTheta) > 1e-5 ||
      Math.abs(this.pendingOrbitPhi) > 1e-5 ||
      Math.abs(this.pendingZoomScale - 1) > 1e-4
    ) {
      this.introAnim.active = false;
      const step = 1 - Math.pow(0.00018, deltaSeconds);
      const zoomStep = 1 - Math.pow(0.0004, deltaSeconds);
      const dTheta = this.pendingOrbitTheta * step;
      const dPhi = this.pendingOrbitPhi * step;
      const dZoom = 1 + (this.pendingZoomScale - 1) * zoomStep;

      this.pendingOrbitTheta -= dTheta;
      this.pendingOrbitPhi -= dPhi;
      this.pendingZoomScale = this.pendingZoomScale / dZoom;

      this.scratchOffset
        .copy(this.camera.position)
        .sub(this.controls.target);
      this.spherical.setFromVector3(this.scratchOffset);
      this.spherical.theta += dTheta;
      this.spherical.phi = clamp(
        this.spherical.phi + dPhi,
        0.24,
        Math.PI - 0.24,
      );
      this.spherical.radius = clamp(
        this.spherical.radius / dZoom,
        this.controls.minDistance,
        this.controls.maxDistance,
      );
      this.scratchOffset.setFromSpherical(this.spherical);
      this.camera.position
        .copy(this.controls.target)
        .add(this.scratchOffset);
      this.camera.lookAt(this.controls.target);
    }

    if (Math.abs(this.targetDisplayScale - this.currentDisplayScale) > 1e-4) {
      this.currentDisplayScale = damp(
        this.currentDisplayScale,
        this.targetDisplayScale,
        0.002,
        deltaSeconds,
      );
      this.modelGroup.scale.setScalar(this.currentDisplayScale);
      this.updateSlicerHeight();
      this.refreshMetrics(false);
    }

    this.controls.update();

    this.floorUniforms.uTime.value = timeSeconds;
    this.symmetryUniforms.uTime.value = timeSeconds;
    this.surface.uniforms.uTime.value = timeSeconds;

    this.brushPulse = damp(
      this.brushPulse,
      0,
      0.015,
      deltaSeconds,
    );
    this.surface.uniforms.uPulse.value = this.brushPulse;

    this.dissolve = damp(this.dissolve, 0, 0.008, deltaSeconds);
    this.surface.uniforms.uDissolve.value = this.dissolve;

    const symmetryTarget = this.brush.symmetry ? 1 : 0;
    this.symmetryOpacity = damp(
      this.symmetryOpacity,
      symmetryTarget,
      0.025,
      deltaSeconds,
    );
    this.symmetryUniforms.uOpacity.value = this.symmetryOpacity;
    this.symmetryPlane.visible = this.symmetryOpacity > 0.01;

    this.handReticles.left.uniforms.uTime.value = timeSeconds;
    this.handReticles.right.uniforms.uTime.value = timeSeconds;

    const reticleFollow = 1 - Math.pow(0.00005, deltaSeconds);
    for (const side of ["left", "right"] as const) {
      const reticle = this.handReticles[side];
      if (!reticle.mesh.visible) {
        continue;
      }
      reticle.mesh.position.lerp(this.reticleTargets[side], reticleFollow);
      reticle.mesh.quaternion.copy(this.camera.quaternion);
      const dist = reticle.mesh.position.distanceTo(this.camera.position);
      reticle.mesh.scale.setScalar(clamp(dist / 4.8, 0.75, 1.8));
    }

    this.dust.rotation.y += deltaSeconds * 0.008;

    if (this.sculpt.isOptimizing) {
      const update = this.sculpt.updateOptimize(deltaSeconds);
      this.sculpt.flush(timeMs, update.done);
      this.callbacks.onOptimizeProgress(
        update.progress,
        !update.done,
      );
      this.refreshMetrics(false);

      if (update.done) {
        this.spatialField.build(this.sculpt.currentGeometry);
        this.refreshMetrics(true);
        this.emitHistoryState();
        this.callbacks.onGeometryChanged();
      }
    }

    const windOverlayTarget =
      this.wind.enabled && this.visualMode !== "heatmap" ? 1 : 0;
    this.windOverlay = damp(
      this.windOverlay,
      windOverlayTarget,
      0.015,
      deltaSeconds,
    );
    this.surface.uniforms.uWindOverlay.value = this.windOverlay;

    this.aeroPhysics.update({
      deltaSeconds,
      timeSeconds,
      enabled: this.wind.enabled,
      sculpting: this.pointerSculpting || this.externalStroke,
      speedKmh: this.wind.speedKmh,
      angleOfAttackDeg: this.wind.angleOfAttackDeg,
      windDirection: this.windDirection,
      dragCoefficient: this.currentMetrics.dragCoefficient,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
      dragForceNewtons: this.currentMetrics.dragForceNewtons,
      turbulenceIndex: this.currentMetrics.turbulenceIndex,
      stabilityScore: this.currentMetrics.stabilityScore,
      frontalAreaCm2: this.currentMetrics.frontalAreaCm2,
      massGrams: this.currentMetrics.massGrams,
      asymmetrySigned: this.currentMetrics.asymmetrySigned,
      balanceScore: this.currentMetrics.balanceScore,
      dragDelta: this.currentMetrics.dragDelta,
      reducedMotion: this.reducedMotion,
    });

    this.modelGroup.position.copy(this.aeroPhysics.position);
    this.modelGroup.rotation.copy(this.aeroPhysics.rotation);
    this.modelGroup.updateMatrixWorld(false);

    const holoState = this.wingAnimator.update({
      deltaSeconds,
      timeSeconds,
      preset: this.preset,
      windEnabled: this.wind.enabled,
      speedKmh: this.wind.speedKmh,
      angleOfAttackDeg: this.wind.angleOfAttackDeg,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
      sculpting: this.pointerSculpting || this.externalStroke,
      visualMode: this.visualMode,
      reducedMotion: this.reducedMotion,
      minY: this.specimenMinY,
      maxY: this.specimenMaxY,
      halfSpan: this.specimenHalfSpan,
    });

    this.surface.uniforms.uFlexAmount.value = holoState.flexAmount;
    this.surface.uniforms.uFlexSpan.value = holoState.flexSpan;
    this.surface.uniforms.uBuildActive.value = holoState.buildActive;
    this.surface.uniforms.uBuildY.value = holoState.skinBuildY;

    this.ghostUniforms.uTime.value = timeSeconds;
    this.ghostUniforms.uFlexAmount.value = holoState.flexAmount;
    this.ghostUniforms.uFlexSpan.value = holoState.flexSpan;

    if (this.wakeSlicerMesh.visible) {
      const stationWorldX =
        this.aeroPhysics.position.x +
        this.wakeSlicer.station * (this.specimenHalfChord * 2.2 + 0.65);
      this.wakeSlicerMesh.position.set(
        stationWorldX,
        this.aeroPhysics.position.y + 0.02,
        this.aeroPhysics.position.z,
      );
      this.wakeSlicerUniforms.uTime.value = timeSeconds;
      this.wakeSlicerUniforms.uStationX.value = this.wakeSlicer.station;
      this.wakeSlicerUniforms.uHalfSpan.value =
        this.specimenHalfSpan * this.currentDisplayScale;
      this.wakeSlicerUniforms.uWindSpeed.value = clamp(
        (this.wind.speedKmh - 20) / 280,
        0.1,
        1.2,
      );
      this.wakeSlicerUniforms.uAoARad.value =
        (this.wind.angleOfAttackDeg * Math.PI) / 180 +
        (this.aeroPhysics.rotation.z ?? 0) * 0.5;
      this.wakeSlicerUniforms.uWakeIntensity.value = clamp(
        this.currentMetrics.wakeIntensity +
          Math.abs(this.currentMetrics.asymmetrySigned) * 0.35 +
          Math.max(0, this.currentMetrics.dragDelta) * 0.9,
        0.08,
        1.25,
      );
      this.wakeSlicerUniforms.uModelCenter.value.copy(this.aeroPhysics.position);
    }

    const targetExplode = this.exploded ? 1 : 0;
    this.explodeFactor = this.reducedMotion
      ? targetExplode
      : damp(this.explodeFactor, targetExplode, 0.0025, deltaSeconds);
    if (Math.abs(this.explodeFactor - targetExplode) < 0.002) {
      this.explodeFactor = targetExplode;
    }
    this.sculpt.mesh.position.y = this.explodeFactor * 0.56;
    this.hologramBack.position.y = this.explodeFactor * 0.56;
    this.ghostMesh.position.y = this.explodeFactor * 0.56;
    this.compareBaselineMesh.position.y = this.explodeFactor * 0.56;
    this.wingSkeleton.group.position.y = -this.explodeFactor * 0.24;

    this.wingSkeleton.update({
      timeSeconds,
      flexAmount: holoState.flexAmount,
      flexSpan: holoState.flexSpan,
      flapAngleRad: holoState.flapAngleRad + (this.drsOpen ? -0.24 : 0),
      buildActive: holoState.buildActive,
      ribBuildY: holoState.ribBuildY,
      skinBuildY: holoState.skinBuildY,
      skeletonOpacity: Math.max(
        holoState.skeletonOpacity * this.skeletonVisibilityMult,
        this.explodeFactor * 0.94,
      ),
      slicerActive: this.surface.uniforms.uSlicerActive.value,
      slicerHeight: this.surface.uniforms.uSlicerHeight.value,
      groupMatrixWorld: this.modelGroup.matrixWorld,
    });

    this.projectorStage.update({
      timeSeconds,
      beamIntensity: holoState.beamIntensity,
      buildActive: holoState.buildActive,
      stageOpacity: holoState.stageOpacity,
      gimbalOuterAngle: holoState.gimbalOuterAngle,
      gimbalInnerAngle: holoState.gimbalInnerAngle,
      modelOffset: this.aeroPhysics.position,
    });
    this.floorUniforms.uModelOffset.value.copy(this.aeroPhysics.position);
    this.floorUniforms.uModelSpan.value =
      this.specimenHalfSpan * this.currentDisplayScale;
    this.floorDatum.scale.setScalar(
      clamp(0.75 + this.currentDisplayScale * 0.25, 0.72, 1.35),
    );
    this.floorUniforms.uBeamIntensity.value = holoState.beamIntensity;
    this.floorUniforms.uWindActive.value = this.windOverlay;
    this.emitterLight.intensity =
      this.moodEmitterBaseIntensity + holoState.beamIntensity * 1.15;

    if (
      (this.wind.enabled || this.aeroPhysics.position.lengthSq() > 1e-5) &&
      timeMs - this.lastDynamicsEmit >= 60
    ) {
      this.lastDynamicsEmit = timeMs;
      this.callbacks.onDynamics(this.aeroPhysics.getSnapshot());
    }

    this.windTunnel.update({
      deltaSeconds,
      timeSeconds,
      enabled: this.wind.enabled,
      speedKmh: this.wind.speedKmh,
      windDirection: this.windDirection,
      rakeMode: this.wind.rakeMode,
      rakeOffset: this.wind.rakeOffset,
      smokeDensity: this.wind.smokeDensity,
      wakeIntensity: this.currentMetrics.wakeIntensity,
      dragCoefficient: this.currentMetrics.dragCoefficient,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
      field: this.spatialField,
      modelOffset: this.aeroPhysics.position,
    });

    this.surface.uniforms.uWindStrength.value =
      0.25 + ((this.wind.speedKmh - 20) / 280) * 1.35;

    this.fpsFrames += 1;
    this.fpsElapsed += deltaSeconds;

    if (this.fpsElapsed >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsElapsed);
      this.callbacks.onFps(fps);
      this.fpsFrames = 0;
      this.fpsElapsed = 0;
    }

    // Adaptive Quality Governor: step DPR gently down if sustained FPS < 42 on real GPUs
    if (!this.isSoftwareGl) {
      this.adaptiveFrames += 1;
      this.adaptiveElapsed += deltaSeconds;
      if (this.adaptiveElapsed >= 2.0) {
        const avgFps = this.adaptiveFrames / this.adaptiveElapsed;
        let nextScale = this.adaptiveDprScale;
        if (avgFps < 42 && this.adaptiveDprScale > 0.62) {
          nextScale = Math.max(0.62, this.adaptiveDprScale - 0.14);
        } else if (avgFps > 56 && this.adaptiveDprScale < 1) {
          nextScale = Math.min(1, this.adaptiveDprScale + 0.1);
        }
        if (Math.abs(nextScale - this.adaptiveDprScale) > 0.01) {
          this.adaptiveDprScale = nextScale;
          this.handleResize();
        }
        this.adaptiveFrames = 0;
        this.adaptiveElapsed = 0;
      }
    }

    if (this.compareActive) {
      this.renderCompareSplitFrame();
      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(() => {
          if (!this.disposed) {
            this.animationFrame = requestAnimationFrame(this.animate);
          }
        });
      } else {
        this.animationFrame = requestAnimationFrame(this.animate);
      }
    } else if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      this.scheduleAfterDraw(() => {
        if (!this.disposed) {
          this.animationFrame = requestAnimationFrame(this.animate);
        }
      });
    } else {
      this.composer.render(deltaSeconds);
      this.animationFrame = requestAnimationFrame(this.animate);
    }
  };

  private renderCompareSplitFrame(): void {
    this.renderer.getSize(this.scratchRenderSize);
    const width = Math.max(1, Math.floor(this.scratchRenderSize.x));
    const height = Math.max(1, Math.floor(this.scratchRenderSize.y));
    const splitX = Math.max(1, Math.min(width - 1, Math.round(width * this.compareSplit01)));

    const prevSculpt = this.sculpt.mesh.visible;
    const prevBack = this.hologramBack.visible;
    const prevGhost = this.ghostMesh.visible;
    const prevBase = this.compareBaselineMesh.visible;

    this.renderer.setScissorTest(true);

    // Left pass: Baseline geometry silhouette
    this.renderer.setScissor(0, 0, splitX, height);
    this.renderer.setViewport(0, 0, width, height);
    this.sculpt.mesh.visible = false;
    this.hologramBack.visible = false;
    this.ghostMesh.visible = false;
    this.compareBaselineMesh.visible = true;
    this.renderer.render(this.scene, this.camera);

    // Right pass: Current sculpted specimen
    this.renderer.setScissor(splitX, 0, width - splitX, height);
    this.renderer.setViewport(0, 0, width, height);
    this.compareBaselineMesh.visible = false;
    this.sculpt.mesh.visible = prevSculpt;
    this.hologramBack.visible = prevBack;
    this.ghostMesh.visible = false;
    this.renderer.render(this.scene, this.camera);

    // Always restore scissor & visibility cleanly
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
    this.sculpt.mesh.visible = prevSculpt;
    this.hologramBack.visible = prevBack;
    this.ghostMesh.visible = prevGhost;
    this.compareBaselineMesh.visible = prevBase;
  }

  /**
   * Suspends the WebGL render loop while a full-screen video intro covers the viewport
   * so the browser devotes 100% of GPU/main-thread headroom to stutter-free video playback.
   */
  public setRenderingPaused(paused: boolean): void {
    if (this.disposed || this.renderingPaused === paused) {
      return;
    }
    this.renderingPaused = paused;
    if (paused) {
      if (this.animationFrame) {
        cancelAnimationFrame(this.animationFrame);
        this.animationFrame = 0;
      }
      if (this.softwareTimer) {
        window.clearTimeout(this.softwareTimer);
        this.softwareTimer = 0;
      }
      return;
    }
    this.previousFrameTime = performance.now();
    this.animationFrame = requestAnimationFrame(this.animate);
  }

  /**
   * Synchronized visual reveal sweep triggered when the opening curtain clears.
   * Preserves geometry state and yields immediately on manual camera interaction.
   */
  public playIntroSequence(): void {
    if (this.disposed) {
      return;
    }
    this.dissolve = 0;
    this.wingAnimator.triggerBuild(1.15, this.reducedMotion);
    if (this.reducedMotion || this.isSoftwareGl) {
      this.introAnim.active = false;
      this.camera.position.copy(this.introEndCam);
      this.controls.target.set(0, -0.06, 0);
      this.camera.lookAt(this.controls.target);
      this.controls.update();
      return;
    }
    this.introAnim = { active: true, elapsed: 0, duration: 2.3 };
    this.camera.position.copy(this.introStartCam);
    this.controls.target.set(0, -0.06, 0);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  public setPreset(preset: PresetId): void {
    if ((preset === this.preset && !this.customModelMeta) || this.disposed) {
      return;
    }

    this.preset = preset;
    this.customModelMeta = null;
    this.dissolve = 0;

    this.sculpt.loadPreset(preset);
    this.hologramBack.geometry = this.sculpt.currentGeometry;
    this.wireframe.geometry = this.sculpt.currentGeometry;
    this.refreshGhostBaselineGeometry();
    this.wingSkeleton.loadPreset(preset);
    this.wingSkeleton.setEnabled(true);
    this.symmetryPlane.rotation.y =
      PRESET_BY_ID[preset].symmetryAxis === "z" ? 0 : Math.PI / 2;
    this.syncSpecimenStageBounds();
    this.wingAnimator.triggerBuild(1.05, this.reducedMotion);
    this.clearCaliper();

    this.targetDisplayScale = 1;
    this.currentDisplayScale = 1;
    this.pendingOrbitTheta = 0;
    this.pendingOrbitPhi = 0;
    this.pendingZoomScale = 1;
    this.modelGroup.scale.setScalar(1);
    this.aeroPhysics.softenImpulse();
    this.spatialField.build(this.sculpt.currentGeometry);
    this.metrics.reset();

    this.updateSlicerHeight();
    this.refreshMetrics(true);
    this.baselineMetrics = {
      dragCoefficient: this.currentMetrics.dragCoefficient,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
    };
    this.callbacks.onDynamics(this.aeroPhysics.getSnapshot());
    this.emitHistoryState();
    this.callbacks.onGeometryChanged();
  }

  /** Swaps in a user-imported STL/OBJ BufferGeometry wrapped in the live studio optical finish. */
  public loadCustomGeometry(
    geometry: BufferGeometry,
    meta: CustomModelMeta,
  ): void {
    if (this.disposed) {
      geometry.dispose();
      return;
    }

    this.customModelMeta = { ...meta };
    this.dissolve = 0;

    this.sculpt.loadCustomGeometry(geometry);
    this.hologramBack.geometry = this.sculpt.currentGeometry;
    this.wireframe.geometry = this.sculpt.currentGeometry;
    this.refreshGhostBaselineGeometry();
    this.wingSkeleton.setEnabled(false);
    this.symmetryPlane.rotation.y = Math.PI / 2;
    this.syncSpecimenStageBounds();
    this.wingAnimator.triggerBuild(1.05, this.reducedMotion);
    this.clearCaliper();

    this.targetDisplayScale = 1;
    this.currentDisplayScale = 1;
    this.modelGroup.scale.setScalar(1);
    this.aeroPhysics.softenImpulse();
    this.spatialField.build(this.sculpt.currentGeometry);
    this.metrics.reset();

    this.updateSlicerHeight();
    this.refreshMetrics(true);
    this.baselineMetrics = {
      dragCoefficient: this.currentMetrics.dragCoefficient,
      liftToDragRatio: this.currentMetrics.liftToDragRatio,
    };
    this.callbacks.onDynamics(this.aeroPhysics.getSnapshot());
    this.emitHistoryState();
    this.callbacks.onGeometryChanged();
  }

  private refreshGhostBaselineGeometry(): void {
    const oldGeo = this.ghostMesh.geometry;
    const nextGeo = this.sculpt.createBaselineGeometryCopy();
    this.ghostMesh.geometry = nextGeo;
    this.compareBaselineMesh.geometry = nextGeo;
    oldGeo.dispose();
  }

  private applyOpticalAppearance(): void {
    const resolved = resolveOpticalSurface(
      this.opticalFinish,
      this.customSurface,
    );
    const u = this.surface.uniforms;

    u.uCoreDark.value.set(resolved.coreDark);
    u.uCoreLit.value.set(resolved.coreLit);
    u.uRimBase.value.set(resolved.rimBase);
    u.uRimAccent.value.set(resolved.rimAccent);
    u.uRimHot.value.set(resolved.rimHot);
    u.uBackAbsorb.value.set(resolved.backAbsorb);
    u.uEdgeColor.value.set(resolved.rimAccent);
    u.uCoreOpacity.value = resolved.coreOpacity;
    u.uFrostStrength.value = resolved.frostStrength;
    u.uWeaveStrength.value = resolved.weaveStrength;
    u.uAnisoStrength.value = resolved.anisoStrength;
    u.uForgedStrength.value = resolved.forgedStrength;
    u.uMetallic.value = resolved.metallic;
    u.uIridescenceStrength.value = resolved.iridescenceStrength;
    u.uClearcoatStrength.value = resolved.clearcoatStrength;
    u.uDispersionStrength.value = resolved.dispersionStrength;
    u.uGlowStrength.value = resolved.glowStrength;
    this.skeletonVisibilityMult = resolved.skeletonVisibility;
    const isSolidShell = resolved.coreOpacity >= 0.88;
    this.surface.hologram.depthWrite = isSolidShell;
    this.surface.hologram.needsUpdate = true;
  }

  public setOpticalFinish(finishId: OpticalFinishId): void {
    if (this.disposed) return;
    this.opticalFinish = finishId;
    this.applyOpticalAppearance();
  }

  public setCustomSurface(custom: StudioCustomSurface): void {
    if (this.disposed) return;
    this.customSurface = { ...custom };
    this.applyOpticalAppearance();
  }

  public setStageStyle(style: StageStyleId): void {
    if (this.disposed) return;
    this.stageStyle = style;
    this.projectorStage.setStageStyle(style);
  }

  public setStudioMood(moodId: StudioMoodId): void {
    if (this.disposed) return;
    this.studioMood = moodId;
    const palette = STUDIO_MOOD_PALETTES[moodId];

    let env = this.envTargets.get(moodId);
    if (!env) {
      env = createStudioEnvironmentMap(this.renderer, moodId);
      this.envTargets.set(moodId, env);
    }
    this.scene.environment = env.texture;

    if (this.scene.fog instanceof FogExp2) {
      this.scene.fog.color.set(palette.fogColor);
      this.scene.fog.density = palette.fogDensity;
    }
    if (palette.backgroundHex) {
      this.scene.background = new Color(palette.backgroundHex);
    } else {
      this.scene.background = null;
    }
    this.renderer.toneMappingExposure = palette.exposure;

    this.keyLight.color.set(palette.keyColor);
    this.keyLight.intensity = palette.keyIntensity;
    this.rimLight.color.set(palette.rimColor);
    this.rimLight.intensity = palette.rimIntensity;
    this.hemiLight.color.set(palette.hemiSky);
    this.hemiLight.groundColor.set(palette.hemiGround);
    this.hemiLight.intensity = palette.hemiIntensity;
    this.emitterLight.color.set(palette.emitterColor);
    this.moodEmitterBaseIntensity = palette.emitterBaseIntensity;

    this.surface.uniforms.uMoodKeyTint.value.set(palette.softboxKeyTint);
    this.surface.uniforms.uMoodRimTint.value.set(palette.softboxRimTint);
    this.floorUniforms.uMirrorAccent.value.set(palette.mirrorAccent);
    this.floorUniforms.uFloorColor.value.set(palette.floorBase ?? "#06070a");
    if (this.bloomPass) {
      this.bloomPass.strength = 0.22;
      this.bloomPass.threshold = 0.84;
    }
    if (this.cinemaPass) {
      this.cinemaPass.uniforms.uVignetteStrength.value = 0.28;
      this.cinemaPass.uniforms.uChromaticAmount.value = 0.0012;
    }
    this.projectorStage.setMoodPalette(palette);
  }

  public setCameraPreset(presetId: CameraPresetId): void {
    if (this.disposed) return;
    const spec = CAMERA_PRESET_VIEWS[presetId];
    this.introAnim.active = false;
    this.turntableActive = false;
    this.callbacks.onTurntableChange(false);

    if (this.reducedMotion || this.isSoftwareGl) {
      this.camera.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      this.controls.target.set(spec.target[0], spec.target[1], spec.target[2]);
      this.camera.lookAt(this.controls.target);
      this.controls.update();
      return;
    }

    this.cameraTween.active = true;
    this.cameraTween.elapsed = 0;
    this.cameraTween.startPos.copy(this.camera.position);
    this.cameraTween.endPos.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    this.cameraTween.startTarget.copy(this.controls.target);
    this.cameraTween.endTarget.set(
      spec.target[0],
      spec.target[1],
      spec.target[2],
    );
  }

  public setTurntable(enabled: boolean): void {
    this.turntableActive = enabled;
    if (enabled) {
      this.introAnim.active = false;
      this.cameraTween.active = false;
    }
    this.callbacks.onTurntableChange(enabled);
  }

  public setGhostCompare(enabled: boolean): void {
    this.ghostMesh.visible = enabled;
  }

  public setFlowVizMode(mode: FlowVizMode): void {
    this.flowVizMode = mode;
    this.windTunnel.setFlowVizMode(mode);
  }

  public getFlowVizMode(): FlowVizMode {
    return this.flowVizMode;
  }

  public setExplodedView(enabled: boolean): void {
    this.exploded = enabled;
    if (this.reducedMotion) {
      this.explodeFactor = enabled ? 1 : 0;
    }
  }

  public setCompareSplit(active: boolean, split01 = this.compareSplit01): void {
    this.compareActive = active;
    this.compareSplit01 = clamp(split01, 0.08, 0.92);
  }

  public setTestMedium(medium: TestMediumId): void {
    this.testMedium = medium;
    this.refreshMetrics(true);
  }

  public setDrsOpen(open: boolean): void {
    this.drsOpen = open;
    this.refreshMetrics(true);
  }

  public getCurrentGeometry(): BufferGeometry {
    return this.sculpt.currentGeometry;
  }

  public getDisplayScale(): number {
    return this.currentDisplayScale;
  }

  public getRawPositionsCopy(): Float32Array {
    const pos = this.sculpt.currentGeometry.getAttribute("position");
    return new Float32Array(pos.array as Float32Array);
  }

  public applyPositionsSnapshot(snapshot: Float32Array): boolean {
    const pos = this.sculpt.currentGeometry.getAttribute("position");
    if (!pos || pos.array.length !== snapshot.length) {
      return false;
    }
    (pos.array as Float32Array).set(snapshot);
    pos.needsUpdate = true;
    this.sculpt.currentGeometry.computeVertexNormals();
    this.sculpt.currentGeometry.computeBoundingBox();
    this.refreshMetrics(true);
    this.callbacks.onGeometryChanged();
    return true;
  }

  public exportObj(): string {
    const label = this.customModelMeta
      ? this.customModelMeta.name
      : PRESET_BY_ID[this.preset].name;
    return exportObjFile(this.sculpt.currentGeometry, label);
  }

  public async exportGlb(): Promise<string> {
    const label = this.customModelMeta
      ? this.customModelMeta.name
      : PRESET_BY_ID[this.preset].name;
    return exportGlbFile(this.sculpt.mesh, label);
  }

  public exportSvgRibs(): string {
    const label = this.customModelMeta
      ? this.customModelMeta.name
      : PRESET_BY_ID[this.preset].name;
    return exportAirfoilRibsSvg(
      this.sculpt.currentGeometry,
      label,
      this.activeRealWidthMm * this.currentDisplayScale,
    );
  }

  public getRenderDiagnostics(): {
    drawCalls: number;
    triangles: number;
    dpr: number;
    reynolds: number;
    mach: number;
  } {
    const medium =
      TEST_MEDIUMS.find((m) => m.id === this.testMedium) ?? TEST_MEDIUMS[0];
    const vMs = Math.max(1, this.wind.speedKmh / 3.6);
    const charLenM = Math.max(0.05, (this.activeRealWidthMm * this.currentDisplayScale) / 1000 * 0.35);
    const reynolds = (vMs * charLenM) / medium.kinematicViscosity;
    const mach = vMs / medium.speedOfSoundMs;
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.currentMetrics.triangleCount,
      dpr: this.pixelRatio,
      reynolds,
      mach,
    };
  }

  public panCameraBy(dx: number, dy: number): void {
    const forward = this.scratchOffset
      .copy(this.controls.target)
      .sub(this.camera.position)
      .normalize();
    const right = this.scratchWorldNormal
      .crossVectors(forward, this.camera.up)
      .normalize();
    const up = new Vector3().crossVectors(right, forward).normalize();

    const shift = right.multiplyScalar(dx).addScaledVector(up, dy);
    this.controls.target.add(shift);
    this.camera.position.add(shift);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  public focusRegion(
    region: "left" | "right" | "nose" | "tail" | "center",
  ): void {
    const half = this.specimenHalfSpan * this.currentDisplayScale * 0.72;
    const targets: Record<
      "left" | "right" | "nose" | "tail" | "center",
      { pos: [number, number, number]; target: [number, number, number] }
    > = {
      left: { pos: [1.5, 0.95, -half - 2.0], target: [0, 0, -half] },
      right: { pos: [1.5, 0.95, half + 2.0], target: [0, 0, half] },
      nose: { pos: [-2.7, 0.72, 1.8], target: [-0.65, 0, 0] },
      tail: { pos: [2.85, 0.86, 1.9], target: [0.65, 0, 0] },
      center: { pos: [4.15, 2.02, 4.62], target: [0, 0, 0] },
    };
    const spec = targets[region];
    this.introAnim.active = false;
    this.turntableActive = false;
    this.callbacks.onTurntableChange(false);

    if (this.reducedMotion || this.isSoftwareGl) {
      this.camera.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      this.controls.target.set(spec.target[0], spec.target[1], spec.target[2]);
      this.camera.lookAt(this.controls.target);
      this.controls.update();
      return;
    }

    this.cameraTween.active = true;
    this.cameraTween.elapsed = 0;
    this.cameraTween.startPos.copy(this.camera.position);
    this.cameraTween.endPos.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    this.cameraTween.startTarget.copy(this.controls.target);
    this.cameraTween.endTarget.set(
      spec.target[0],
      spec.target[1],
      spec.target[2],
    );
  }

  public setWakeSlicer(settings: WakeSlicerSettings): void {
    this.wakeSlicer = { ...settings };
    this.wakeSlicerMesh.visible = settings.enabled;
  }

  public setCaliperEnabled(enabled: boolean): void {
    this.caliperState = {
      ...this.caliperState,
      enabled,
    };
    this.caliperGroup.visible =
      enabled || this.caliperState.pointA !== null;
    if (enabled) {
      this.hideBrushHit();
    }
    this.callbacks.onCaliperChange({ ...this.caliperState });
  }

  public clearCaliper(): void {
    this.caliperPinA.visible = false;
    this.caliperPinB.visible = false;
    this.caliperBeam.visible = false;
    this.caliperState = {
      enabled: this.caliperState.enabled,
      pointA: null,
      pointB: null,
      distanceMm: null,
      deltaMm: null,
    };
    this.callbacks.onCaliperChange({ ...this.caliperState });
  }

  private placeCaliperPin(localPoint: Vector3): void {
    const pt: [number, number, number] = [
      localPoint.x,
      localPoint.y,
      localPoint.z,
    ];

    // If no A yet or both A & B already placed, start a fresh measurement at A
    if (!this.caliperState.pointA || this.caliperState.pointB) {
      this.caliperPinA.position.copy(localPoint);
      this.caliperPinA.visible = true;
      this.caliperPinB.visible = false;
      this.caliperBeam.visible = false;
      this.caliperGroup.visible = true;

      this.caliperState = {
        enabled: true,
        pointA: pt,
        pointB: null,
        distanceMm: null,
        deltaMm: null,
      };
      this.callbacks.onCaliperChange({ ...this.caliperState });
      return;
    }

    // Place B and compute real-world mm distance & axis deltas
    this.caliperPinB.position.copy(localPoint);
    this.caliperPinB.visible = true;

    const a = this.caliperState.pointA;
    const posAttr = this.caliperBeam.geometry.getAttribute(
      "position",
    ) as BufferAttribute;
    const arr = posAttr.array as Float32Array;
    arr[0] = a[0];
    arr[1] = a[1];
    arr[2] = a[2];
    arr[3] = pt[0];
    arr[4] = pt[1];
    arr[5] = pt[2];
    posAttr.needsUpdate = true;
    this.caliperBeam.visible = true;

    const measurement = computeCaliperMeasurement(
      a,
      pt,
      this.specimenLocalMaxSpan,
      this.activeRealWidthMm,
      this.currentDisplayScale,
    );

    this.caliperState = {
      enabled: true,
      pointA: a,
      pointB: pt,
      distanceMm: measurement.distanceMm,
      deltaMm: measurement.deltaMm,
    };
    this.callbacks.onCaliperChange({ ...this.caliperState });
  }

  public runPolarSweep(): PolarSweepResult {
    return runAoAPolarSweep(
      this.sculpt.currentGeometry,
      this.activeRealWidthMm,
      this.wind.speedKmh,
      this.currentDisplayScale,
    );
  }

  public getBaselineMetrics(): BaselineMetrics {
    return { ...this.baselineMetrics };
  }

  /** Synchronously renders the live frame and returns its PNG data URL without downloading. */
  public captureRawViewportDataUrl(): string {
    if (this.compareActive) {
      this.renderCompareSplitFrame();
    } else if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render(0.016);
    }
    return this.renderer.domElement.toDataURL("image/png");
  }

  /** Renders synchronously and downloads a studio-grade PNG snapshot of the live 3D frame. */
  public captureStudioSnapshot(): string {
    const dataUrl = this.captureRawViewportDataUrl();

    const label = this.customModelMeta
      ? this.customModelMeta.name
      : PRESET_BY_ID[this.preset].name;
    const filename = `HoloForge_${sanitiseFilename(label)}_${this.opticalFinish}.png`;

    const anchor = document.createElement("a");
    anchor.href = dataUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return filename;
  }

  /** Records a smooth 5-second turntable WebM showreel clip directly from the WebGL canvas. */
  public recordTurntableClip(durationMs = 5000): Promise<string> {
    const canvas = this.renderer.domElement as HTMLCanvasElement & {
      captureStream?: (fps?: number) => MediaStream;
    };
    if (
      typeof canvas.captureStream !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      return Promise.reject(
        new Error("Canvas video recording is unavailable in this browser."),
      );
    }

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4_500_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    const wasTurntable = this.turntableActive;
    this.setTurntable(true);
    this.activeRecorder = recorder;

    return new Promise<string>((resolve, reject) => {
      recorder.onerror = () => {
        this.activeRecorder = null;
        window.clearTimeout(this.activeRecorderTimeout);
        stream.getTracks().forEach((t) => t.stop());
        if (!wasTurntable) this.setTurntable(false);
        reject(new Error("Turntable capture encountered a recording error."));
      };

      recorder.onstop = () => {
        this.activeRecorder = null;
        window.clearTimeout(this.activeRecorderTimeout);
        stream.getTracks().forEach((t) => t.stop());
        if (!wasTurntable) this.setTurntable(false);
        if (this.disposed) {
          reject(new Error("Studio disposed during turntable recording."));
          return;
        }

        const blob = new Blob(chunks, { type: "video/webm" });
        const label = this.customModelMeta
          ? this.customModelMeta.name
          : PRESET_BY_ID[this.preset].name;
        const filename = `HoloForge_${sanitiseFilename(label)}_Turntable.webm`;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve(filename);
      };

      recorder.start(250);
      this.activeRecorderTimeout = window.setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, durationMs);
    });
  }

  public setBrush(brush: BrushSettings): void {
    this.brush = { ...brush };
    this.surface.uniforms.uBrushRadius.value =
      brush.radius * this.modelGroup.scale.x;
  }

  public setSymmetry(enabled: boolean): void {
    this.brush = {
      ...this.brush,
      symmetry: enabled,
    };
  }

  public setVisualMode(mode: VisualMode): void {
    this.visualMode = mode;

    if (mode === "heatmap") {
      this.sculpt.setMaterial(this.surface.heatmap);
      this.hologramBack.visible = false;
      this.wireframe.visible = false;
    } else {
      this.sculpt.setMaterial(this.surface.hologram);
      this.hologramBack.visible = true;
      this.wireframe.visible = true;
    }

    // Explicitly synchronize slicer flag: exiting Slicer to Holo or Thermal ALWAYS disengages clipping
    this.slicer = {
      ...this.slicer,
      enabled: mode === "slicer",
    };

    const slicerOn = this.slicer.enabled;
    this.surface.uniforms.uSlicerActive.value = slicerOn ? 1 : 0;
    this.surface.hologram.side = slicerOn ? DoubleSide : FrontSide;
    if (mode !== "heatmap") {
      this.hologramBack.visible = !slicerOn;
    }
    this.updateSlicerHeight();
  }

  public setWind(settings: WindSettings): void {
    this.wind = { ...settings };

    AeroMetrics.windVector(
      settings.angleOfAttackDeg,
      this.windDirection,
    );

    this.surface.uniforms.uWindDirection.value.copy(
      this.windDirection,
    );

    this.refreshMetrics(true);
    this.callbacks.onDynamics(this.aeroPhysics.getSnapshot());
  }

  public setSlicer(settings: SlicerSettings): void {
    this.slicer = { ...settings };
    if (!settings.enabled && this.visualMode === "slicer") {
      this.visualMode = "hologram";
    }
    const slicerOn = settings.enabled || this.visualMode === "slicer";
    this.surface.uniforms.uSlicerActive.value = slicerOn ? 1 : 0;
    this.surface.hologram.side = slicerOn ? DoubleSide : FrontSide;
    if (this.visualMode !== "heatmap") {
      this.hologramBack.visible = !slicerOn;
    }
    this.updateSlicerHeight();
  }

  private updateSlicerHeight(): void {
    const geometry = this.sculpt.currentGeometry;
    geometry.computeBoundingBox();

    const box = geometry.boundingBox;
    if (!box) {
      return;
    }

    const fraction = clamp(this.slicer.layerPercent / 100, 0, 1);
    const localHeight = box.min.y + (box.max.y - box.min.y) * fraction;
    const worldHeight =
      localHeight * this.modelGroup.scale.y + this.modelGroup.position.y;

    this.surface.uniforms.uSlicerHeight.value = worldHeight;
    this.surface.clippingPlane.constant = worldHeight;
  }

  public setMouseStudioEnabled(enabled: boolean): void {
    this.mouseStudioEnabled = enabled;
    this.controls.enabled = true;

    if (!enabled) {
      this.pointerSculpting = false;
      this.activePointerId = null;
      this.hideBrushHit();
    }
  }

  public undo(): boolean {
    const changed = this.sculpt.undo();
    if (changed) {
      this.callbacks.onOptimizeProgress(0, false);
      this.afterGeometryChanged();
    }
    return changed;
  }

  public redo(): boolean {
    const changed = this.sculpt.redo();
    if (changed) {
      this.callbacks.onOptimizeProgress(0, false);
      this.afterGeometryChanged();
    }
    return changed;
  }

  public reset(): void {
    this.sculpt.resetToBase();
    this.callbacks.onOptimizeProgress(0, false);
    this.aeroPhysics.softenImpulse();
    this.afterGeometryChanged();
  }

  public optimize(): boolean {
    if (this.sculpt.isOptimizing) {
      return false;
    }

    this.sculpt.startOptimize(this.windDirection, 1.2);
    this.callbacks.onOptimizeProgress(0, true);
    this.emitHistoryState();
    return true;
  }

  public cancelOptimize(): void {
    this.sculpt.cancelOptimize();
    this.callbacks.onOptimizeProgress(0, false);
  }

  public beginExternalStroke(): void {
    if (this.externalStroke) {
      return;
    }
    this.externalStroke = true;
    this.lastStrokeTime = performance.now();
    this.sculpt.beginStroke();
  }

  public sculptAtNdc(
    ndcX: number,
    ndcY: number,
    pressure = 1,
  ): boolean {
    const hit = this.raycastModel(ndcX, ndcY);
    if (!hit) {
      this.hideBrushHit();
      return false;
    }

    if (!this.externalStroke) {
      this.beginExternalStroke();
    }

    this.showBrushHit(hit);
    this.applySculptHit(hit, pressure);
    return true;
  }

  public endExternalStroke(): void {
    if (!this.externalStroke) {
      return;
    }

    this.externalStroke = false;
    this.sculpt.endStroke();
    this.sculpt.flush(performance.now(), true);
    this.hideBrushHit();
    this.afterGeometryChanged();
  }

  /**
   * Orbits the camera from hand motion without touching OrbitControls'
   * internal private methods.
   */
  public previewAtNdc(ndcX: number, ndcY: number): void {
    if (this.externalStroke || this.pointerSculpting) {
      return;
    }
    const hit = this.raycastModel(ndcX, ndcY);
    if (hit) {
      this.showBrushHit(hit);
    } else {
      this.hideBrushHit();
    }
  }

  public clearHoverPreview(): void {
    if (!this.externalStroke && !this.pointerSculpting) {
      this.hideBrushHit();
    }
  }

  public orbitBy(deltaX: number, deltaY: number): void {
    this.pendingOrbitTheta = clamp(
      this.pendingOrbitTheta - clamp(deltaX, -0.16, 0.16) * 3.6,
      -1.6,
      1.6,
    );
    this.pendingOrbitPhi = clamp(
      this.pendingOrbitPhi + clamp(deltaY, -0.16, 0.16) * 2.7,
      -1.1,
      1.1,
    );
  }

  /** High-sensitivity direct voice/keyboard camera turn (radians, intuitive screen direction). */
  public turnCameraBy(yawRad: number, pitchRad: number): void {
    this.introAnim.active = false;
    this.cameraTween.active = false;
    this.turntableActive = false;
    this.callbacks.onTurntableChange(false);

    this.pendingOrbitTheta = clamp(
      this.pendingOrbitTheta - yawRad,
      -2.4,
      2.4,
    );
    this.pendingOrbitPhi = clamp(
      this.pendingOrbitPhi + pitchRad,
      -1.2,
      1.2,
    );
  }

  public clearPendingCameraMotion(): void {
    this.pendingOrbitTheta = 0;
    this.pendingOrbitPhi = 0;
    this.pendingZoomScale = 1;
  }

  public zoomBy(factor: number): void {
    const safeFactor = clamp(factor, 0.62, 1.6);
    this.pendingZoomScale = clamp(
      this.pendingZoomScale * safeFactor,
      0.55,
      1.85,
    );
  }

  public setDisplayScale(scale: number): void {
    this.targetDisplayScale = clamp(scale, 0.55, 1.8);
  }

  public setHandReticleNdc(
    hand: "left" | "right",
    ndcX: number,
    ndcY: number,
    active: boolean,
    charge: number,
  ): void {
    const reticle = this.handReticles[hand];
    const hit = this.raycastModel(ndcX, ndcY);

    this.pointer.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const target = this.reticleTargets[hand];
    if (hit) {
      target.copy(hit.worldPoint);
    } else {
      const planeDistance = this.camera.position.distanceTo(
        this.controls.target,
      );
      target
        .copy(this.raycaster.ray.origin)
        .addScaledVector(this.raycaster.ray.direction, planeDistance);
    }

    if (!this.reticleReady[hand] || !reticle.mesh.visible) {
      reticle.mesh.position.copy(target);
      this.reticleReady[hand] = true;
    }

    reticle.mesh.visible = true;
    reticle.uniforms.uActive.value = active ? 1 : 0;
    reticle.uniforms.uCharge.value = clamp(charge, 0, 1);
  }

  public hideHandReticle(hand: "left" | "right"): void {
    this.handReticles[hand].mesh.visible = false;
    this.reticleReady[hand] = false;
  }

  public getMetrics(): AeroMetricsSnapshot {
    return this.currentMetrics;
  }

  public getSparkline(): readonly number[] {
    return this.metrics.sparkline;
  }

  public async toggleFullscreen(): Promise<boolean> {
    if (this.fullscreenRequested) {
      return document.fullscreenElement !== null;
    }

    this.fullscreenRequested = true;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return false;
      }

      await this.host.requestFullscreen();
      return true;
    } finally {
      this.fullscreenRequested = false;
    }
  }

  public exportStl(): ExportSummary {
    const geometry = this.sculpt.currentGeometry.clone();
    geometry.computeBoundingBox();

    const bounds = geometry.boundingBox;
    if (!bounds) {
      geometry.dispose();
      throw new Error("Unable to calculate STL export bounds.");
    }

    bounds.getSize(this.scratchSize);
    const maxDimension = Math.max(
      this.scratchSize.x,
      this.scratchSize.y,
      this.scratchSize.z,
    );

    if (!Number.isFinite(maxDimension) || maxDimension <= 1e-7) {
      geometry.dispose();
      throw new Error("The current geometry has invalid dimensions.");
    }

    const exportName = this.customModelMeta
      ? this.customModelMeta.name
      : PRESET_BY_ID[this.preset].name;
    const millimetresPerUnit = this.activeRealWidthMm / maxDimension;

    geometry.scale(
      millimetresPerUnit,
      millimetresPerUnit,
      millimetresPerUnit,
    );
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();

    const material = new MeshBasicMaterial();
    const exportMesh = new Mesh(geometry, material);
    exportMesh.updateMatrixWorld(true);

    const exporter = new STLExporter();
    const result = exporter.parse(exportMesh, { binary: true });

    if (!(result instanceof DataView) || result.byteLength <= 84) {
      material.dispose();
      geometry.dispose();
      throw new Error("STLExporter returned an empty binary file.");
    }

    const filename = `HoloForge_${sanitiseFilename(exportName)}.stl`;
    const byteLength = downloadArrayBuffer(
      filename,
      result,
      "model/stl",
    );

    const scaledBounds = geometry.boundingBox;
    const scaledSize = new Vector3();

    if (scaledBounds) {
      scaledBounds.getSize(scaledSize);
    }

    const summary: ExportSummary = {
      filename,
      byteLength,
      triangleCount: this.sculpt.triangleCount,
      massGrams: this.currentMetrics.massGrams,
      boundsMm: {
        width: scaledSize.x,
        height: scaledSize.y,
        depth: scaledSize.z,
      },
    };

    material.dispose();
    geometry.dispose();

    return summary;
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    window.clearTimeout(this.softwareTimer);
    window.clearTimeout(this.activeRecorderTimeout);
    if (this.activeRecorder && this.activeRecorder.state !== "inactive") {
      this.activeRecorder.stop();
    }

    this.resizeObserver.disconnect();
    this.removeEvents();
    this.controls.removeEventListener("start", this.handleUserCameraInteract);
    this.controls.dispose();

    this.sculpt.dispose();
    this.ghostMesh.geometry.dispose();
    this.ghostMesh.material.dispose();
    this.compareBaselineMesh.material.dispose();
    this.floorDatum.geometry.dispose();
    this.floorDatum.material.dispose();
    this.wakeSlicerMesh.geometry.dispose();
    this.wakeSlicerMesh.material.dispose();
    this.caliperPinA.geometry.dispose();
    this.caliperPinA.material.dispose();
    this.caliperPinB.geometry.dispose();
    this.caliperPinB.material.dispose();
    this.caliperBeam.geometry.dispose();
    this.caliperBeam.material.dispose();
    this.wingSkeleton.dispose();
    this.projectorStage.dispose();

    this.surface.hologram.dispose();
    this.surface.hologramBack.dispose();
    this.surface.heatmap.dispose();
    this.surface.wireframe.dispose();

    this.floor.geometry.dispose();
    this.floor.material.dispose();

    this.symmetryPlane.geometry.dispose();
    this.symmetryPlane.material.dispose();

    this.brushRing.geometry.dispose();
    this.brushRing.material.dispose();

    this.handReticles.left.mesh.geometry.dispose();
    this.handReticles.left.mesh.material.dispose();
    this.handReticles.right.mesh.geometry.dispose();
    this.handReticles.right.mesh.material.dispose();

    this.dust.geometry.dispose();
    this.dust.material.dispose();

    this.windTunnel.dispose();
    for (const target of this.envTargets.values()) {
      target.dispose();
    }
    this.envTargets.clear();
    this.microTextures.dispose();

    this.renderPass?.dispose();
    this.bloomPass?.dispose();
    this.cinemaPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.host) {
      this.host.removeChild(this.renderer.domElement);
    }

    this.scene.clear();
  }
}
