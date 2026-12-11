import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Points,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mulberry32, TAU } from "../utils/math";
import {
  createCausticsMaterial,
  createEmitterLensMaterial,
  createPhotonDustMaterial,
  createProjectorBeamMaterial,
  type CausticsUniforms,
  type EmitterLensUniforms,
  type PhotonDustUniforms,
  type ProjectorBeamUniforms,
} from "./shaders";
import type { StageStyleId } from "../types";
import type { HardwareMicroTextures, StudioMoodPalette } from "./StudioEnvironment";

const FLOOR_Y = -1.42;

/**
 * Composite multi-part machined PBR 3D Holo-Projector Emitter Stage with 3 switchable architectures:
 * - "emitter": Signature machined titanium plinth, cooling fins, sapphire dome & counter-rotating gimbals
 * - "monolith": Beveled obsidian museum plinth with recessed glowing halo light slit & brushed trim
 * - "halo-ring": Minimal floating dark-chrome & optical-glass ring maximizing mirror floor reflections
 */
export class HoloProjectorStage {
  public readonly group = new Group();

  private readonly emitterStyleGroup = new Group();
  private readonly monolithStyleGroup = new Group();
  private readonly haloRingStyleGroup = new Group();
  private stageStyle: StageStyleId = "halo-ring";

  private readonly gimbalOuter = new Group();
  private readonly gimbalInner = new Group();
  private readonly haloFloatGroup = new Group();
  private readonly chordArcGroup = new Group();

  private readonly outerBeam: {
    mesh: Mesh<CylinderGeometry, ShaderMaterial>;
    uniforms: ProjectorBeamUniforms;
  };
  private readonly innerBeam: {
    mesh: Mesh<CylinderGeometry, ShaderMaterial>;
    uniforms: ProjectorBeamUniforms;
  };
  private readonly emitterLens: {
    mesh: Mesh<CircleGeometry, ShaderMaterial>;
    uniforms: EmitterLensUniforms;
  };
  private readonly photonDust: {
    points: Points<BufferGeometry, ShaderMaterial>;
    uniforms: PhotonDustUniforms;
  };
  private readonly caustics: {
    mesh: Mesh<CircleGeometry, ShaderMaterial>;
    uniforms: CausticsUniforms;
  };
  private readonly emitterRingMaterial: MeshBasicMaterial;
  private readonly arcPrimaryMaterial: LineBasicMaterial;
  private readonly arcAccentMaterial: LineBasicMaterial;
  private readonly gimbalInnerMaterial: MeshBasicMaterial;
  private readonly tungstenNodeMaterial: MeshBasicMaterial;
  private readonly monolithSlitMaterial: MeshBasicMaterial;
  private readonly haloFilamentMaterial: MeshBasicMaterial;
  private moodCausticGain = 0.85;

  private chordArcPrimary: LineSegments<BufferGeometry, LineBasicMaterial> | null =
    null;
  private chordArcAccent: LineSegments<BufferGeometry, LineBasicMaterial> | null =
    null;

  private readonly disposableGeometries: BufferGeometry[] = [];
  private readonly disposableMaterials: Array<{ dispose(): void }> = [];

  public constructor(microTextures?: HardwareMicroTextures) {
    this.group.name = "holo-projector-stage";
    this.emitterStyleGroup.name = "stage-style-emitter";
    this.monolithStyleGroup.name = "stage-style-monolith";
    this.haloRingStyleGroup.name = "stage-style-halo-ring";
    this.emitterStyleGroup.visible = false;
    this.monolithStyleGroup.visible = false;
    this.haloRingStyleGroup.visible = true;
    this.group.add(
      this.emitterStyleGroup,
      this.monolithStyleGroup,
      this.haloRingStyleGroup,
    );

    // Macro-grade bead-blasted matte obsidian & lathe-turned brushed bronze PBR hardware
    const mattePlinthMat = new MeshPhysicalMaterial({
      color: new Color("#11100e"),
      roughness: 0.82,
      metalness: 0.46,
      roughnessMap: microTextures?.beadBlastedRoughness ?? null,
      bumpMap: microTextures?.beadBlastedBump ?? null,
      bumpScale: 0.0045,
      clearcoat: 0.14,
      clearcoatRoughness: 0.58,
      envMapIntensity: 1.15,
    });
    const machinedCollarMat = new MeshPhysicalMaterial({
      color: new Color("#3c3329"),
      roughness: 0.34,
      metalness: 0.92,
      roughnessMap: microTextures?.brushedCollarRoughness ?? null,
      bumpMap: microTextures?.brushedCollarBump ?? null,
      bumpScale: 0.0032,
      clearcoat: 0.48,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.45,
    });
    const finMetalMat = new MeshPhysicalMaterial({
      color: new Color("#1d1a17"),
      roughness: 0.46,
      metalness: 0.82,
      roughnessMap: microTextures?.linearBrushedRoughness ?? null,
      clearcoat: 0.22,
      clearcoatRoughness: 0.36,
      envMapIntensity: 1.25,
    });
    const lensWellMat = new MeshStandardMaterial({
      color: new Color("#050403"),
      roughness: 0.50,
      metalness: 0.14,
    });
    const sapphireCoverMat = new MeshPhysicalMaterial({
      color: new Color("#1a1612"),
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      envMapIntensity: 1.85,
    });
    this.tungstenNodeMaterial = new MeshBasicMaterial({
      color: new Color("#e8b666"),
    });
    const tungstenNodeMat = this.tungstenNodeMaterial;
    const gimbalOuterMat = new MeshPhysicalMaterial({
      color: new Color("#342d26"),
      roughness: 0.32,
      metalness: 0.90,
      roughnessMap: microTextures?.linearBrushedRoughness ?? null,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.35,
    });
    this.gimbalInnerMaterial = new MeshBasicMaterial({
      color: new Color("#dfb470"),
      transparent: true,
      opacity: 0.36,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const gimbalInnerMat = this.gimbalInnerMaterial;

    this.emitterRingMaterial = new MeshBasicMaterial({
      color: new Color("#e8c182"),
      transparent: true,
      opacity: 0.50,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.arcPrimaryMaterial = new LineBasicMaterial({
      color: new Color("#b89564"),
      transparent: true,
      opacity: 0.34,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.arcAccentMaterial = new LineBasicMaterial({
      color: new Color("#f0be6e"),
      transparent: true,
      opacity: 0.58,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.monolithSlitMaterial = new MeshBasicMaterial({
      color: new Color("#f6d496"),
      transparent: true,
      opacity: 0.78,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.haloFilamentMaterial = new MeshBasicMaterial({
      color: new Color("#f6d496"),
      transparent: true,
      opacity: 0.82,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.disposableMaterials.push(
      mattePlinthMat,
      machinedCollarMat,
      finMetalMat,
      lensWellMat,
      sapphireCoverMat,
      tungstenNodeMat,
      gimbalOuterMat,
      gimbalInnerMat,
      this.emitterRingMaterial,
      this.arcPrimaryMaterial,
      this.arcAccentMaterial,
      this.monolithSlitMaterial,
      this.haloFilamentMaterial,
    );

    // 1. Primary stepped machined titanium base plinth resting flush at FLOOR_Y + 0.02
    const plinthProfile = [
      new Vector2(0.01, 0),
      new Vector2(1.58, 0),
      new Vector2(1.54, 0.045),
      new Vector2(1.34, 0.065),
      new Vector2(1.24, 0.115),
      new Vector2(0.86, 0.115),
      new Vector2(0.80, 0.065),
      new Vector2(0.01, 0.065),
    ];
    const plinthGeo = new LatheGeometry(plinthProfile, 48);
    this.disposableGeometries.push(plinthGeo);
    const plinthMesh = new Mesh(plinthGeo, mattePlinthMat);
    plinthMesh.position.y = FLOOR_Y + 0.02;
    plinthMesh.name = "projector-base-plinth";
    this.emitterStyleGroup.add(plinthMesh);

    // 2. Machined brushed-titanium optical bezel collar
    const collarProfile = [
      new Vector2(0.85, 0),
      new Vector2(1.18, 0),
      new Vector2(1.13, 0.055),
      new Vector2(0.92, 0.065),
      new Vector2(0.84, 0.03),
      new Vector2(0.85, 0),
    ];
    const collarGeo = new LatheGeometry(collarProfile, 48);
    this.disposableGeometries.push(collarGeo);
    const collarMesh = new Mesh(collarGeo, machinedCollarMat);
    collarMesh.position.y = FLOOR_Y + 0.135;
    collarMesh.name = "projector-aperture-collar";
    this.emitterStyleGroup.add(collarMesh);

    // 3. Recessed optical well + custom Fresnel diffraction aperture lens + emitter rim torus
    const wellGeo = new CircleGeometry(0.84, 64);
    wellGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(wellGeo);
    const wellMesh = new Mesh(wellGeo, lensWellMat);
    wellMesh.position.y = FLOOR_Y + 0.095;
    this.emitterStyleGroup.add(wellMesh);

    const lensGeo = new CircleGeometry(0.82, 64);
    lensGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(lensGeo);
    const emitterLensBundle = createEmitterLensMaterial();
    const lensMesh = new Mesh(lensGeo, emitterLensBundle.material);
    lensMesh.position.y = FLOOR_Y + 0.132;
    lensMesh.renderOrder = 2;
    lensMesh.name = "projector-optical-diffraction-lens";
    this.emitterStyleGroup.add(lensMesh);
    this.emitterLens = { mesh: lensMesh, uniforms: emitterLensBundle.uniforms };

    const emitterRingGeo = new TorusGeometry(0.85, 0.015, 12, 64);
    emitterRingGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(emitterRingGeo);
    const emitterRingMesh = new Mesh(emitterRingGeo, this.emitterRingMaterial);
    emitterRingMesh.position.y = FLOOR_Y + 0.195;
    emitterRingMesh.renderOrder = 2;
    this.emitterStyleGroup.add(emitterRingMesh);

    // Subtle domed optical sapphire crystal cover catching live studio softbox highlights
    const sapphireDomeGeo = new SphereGeometry(
      1.95,
      48,
      16,
      0,
      TAU,
      0,
      Math.asin(0.83 / 1.95),
    );
    this.disposableGeometries.push(sapphireDomeGeo);
    const sapphireDome = new Mesh(sapphireDomeGeo, sapphireCoverMat);
    sapphireDome.position.y = FLOOR_Y + 0.14 - Math.sqrt(1.95 * 1.95 - 0.83 * 0.83);
    sapphireDome.renderOrder = 3;
    sapphireDome.name = "projector-sapphire-lens-cover";
    this.emitterStyleGroup.add(sapphireDome);

    // Animated refractive optical caustics projected tightly around the obsidian plinth on the mirror floor
    const causticsGeo = new CircleGeometry(3.25, 72);
    causticsGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(causticsGeo);
    const causticsBundle = createCausticsMaterial();
    const causticsMesh = new Mesh(causticsGeo, causticsBundle.material);
    causticsMesh.position.y = FLOOR_Y + 0.014;
    causticsMesh.renderOrder = 1;
    causticsMesh.name = "projector-optical-caustics";
    this.group.add(causticsMesh);
    this.caustics = { mesh: causticsMesh, uniforms: causticsBundle.uniforms };

    // 4. 12 radial machined cooling fins + 3 tungsten azimuth beacons
    const finGeo = new BoxGeometry(0.36, 0.068, 0.055);
    const beaconGeo = new BoxGeometry(0.08, 0.022, 0.026);
    this.disposableGeometries.push(finGeo, beaconGeo);

    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * TAU;
      const fin = new Mesh(finGeo, finMetalMat);
      const r = 1.44;
      fin.position.set(
        Math.cos(angle) * r,
        FLOOR_Y + 0.085,
        Math.sin(angle) * r,
      );
      fin.rotation.y = -angle;
      this.emitterStyleGroup.add(fin);

      if (i % 4 === 0) {
        const beacon = new Mesh(beaconGeo, tungstenNodeMat);
        beacon.position.set(
          Math.cos(angle) * 1.56,
          FLOOR_Y + 0.128,
          Math.sin(angle) * 1.56,
        );
        beacon.rotation.y = -angle;
        this.emitterStyleGroup.add(beacon);
      }
    }

    // 5. Dual counter-rotating calibration gimbal rings
    this.gimbalOuter.position.y = FLOOR_Y + 0.27;
    this.gimbalInner.position.y = FLOOR_Y + 0.36;
    this.emitterStyleGroup.add(this.gimbalOuter, this.gimbalInner);

    // Outer segmented titanium gimbal ring (4 precision arcs)
    const outerArcGeo = new TorusGeometry(1.32, 0.016, 10, 28, Math.PI * 0.38);
    outerArcGeo.rotateX(Math.PI / 2);
    const pipGeo = new BoxGeometry(0.055, 0.018, 0.022);
    this.disposableGeometries.push(outerArcGeo, pipGeo);

    for (let i = 0; i < 4; i += 1) {
      const baseAngle = (i / 4) * TAU;
      const seg = new Mesh(outerArcGeo, gimbalOuterMat);
      seg.rotation.y = baseAngle + 0.18;
      this.gimbalOuter.add(seg);

      const pip = new Mesh(pipGeo, tungstenNodeMat);
      pip.position.set(
        Math.cos(baseAngle) * 1.32,
        0,
        Math.sin(baseAngle) * 1.32,
      );
      pip.rotation.y = -baseAngle;
      this.gimbalOuter.add(pip);
    }

    // Inner glowing vernier gimbal ring
    const innerRingGeo = new TorusGeometry(0.98, 0.0085, 8, 64);
    innerRingGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(innerRingGeo);
    const innerRingMesh = new Mesh(innerRingGeo, gimbalInnerMat);
    innerRingMesh.renderOrder = 2;
    this.gimbalInner.add(innerRingMesh);

    // 5B. MONOLITH STAGE STYLE: Architectural beveled dark-obsidian museum plinth + recessed halo slit
    const monolithBaseProfile = [
      new Vector2(0.01, 0),
      new Vector2(1.74, 0),
      new Vector2(1.66, 0.08),
      new Vector2(1.48, 0.08),
      new Vector2(1.46, 0.115),
      new Vector2(1.56, 0.125),
      new Vector2(1.50, 0.215),
      new Vector2(0.84, 0.215),
      new Vector2(0.80, 0.19),
      new Vector2(0.01, 0.19),
    ];
    const monolithGeo = new LatheGeometry(monolithBaseProfile, 8);
    monolithGeo.rotateY(Math.PI / 8);
    this.disposableGeometries.push(monolithGeo);
    const monolithMesh = new Mesh(monolithGeo, mattePlinthMat);
    monolithMesh.position.y = FLOOR_Y + 0.015;
    monolithMesh.name = "stage-monolith-plinth";
    this.monolithStyleGroup.add(monolithMesh);

    // Brushed metallic upper chamfered frame inlaid on top of the monolith
    const monolithTrimGeo = new TorusGeometry(1.06, 0.022, 8, 8);
    monolithTrimGeo.rotateX(Math.PI / 2);
    monolithTrimGeo.rotateY(Math.PI / 8);
    this.disposableGeometries.push(monolithTrimGeo);
    const monolithTrim = new Mesh(monolithTrimGeo, machinedCollarMat);
    monolithTrim.position.y = FLOOR_Y + 0.232;
    this.monolithStyleGroup.add(monolithTrim);

    // Recessed perimeter luminous light slit wrapping around the monolithic shoulder
    const monolithSlitGeo = new TorusGeometry(1.515, 0.012, 10, 8);
    monolithSlitGeo.rotateX(Math.PI / 2);
    monolithSlitGeo.rotateY(Math.PI / 8);
    this.disposableGeometries.push(monolithSlitGeo);
    const monolithSlit = new Mesh(monolithSlitGeo, this.monolithSlitMaterial);
    monolithSlit.position.y = FLOOR_Y + 0.116;
    monolithSlit.renderOrder = 2;
    this.monolithStyleGroup.add(monolithSlit);

    // Recessed dark glass top aperture plate
    const monolithPlateGeo = new CircleGeometry(0.81, 8);
    monolithPlateGeo.rotateX(-Math.PI / 2);
    monolithPlateGeo.rotateY(Math.PI / 8);
    this.disposableGeometries.push(monolithPlateGeo);
    const monolithPlate = new Mesh(monolithPlateGeo, sapphireCoverMat);
    monolithPlate.position.y = FLOOR_Y + 0.218;
    monolithPlate.renderOrder = 2;
    this.monolithStyleGroup.add(monolithPlate);

    // 5C. HALO RING STAGE STYLE: Minimal floating optical-glass & brushed-chrome ring over mirror floor
    this.haloFloatGroup.position.y = FLOOR_Y + 0.22;
    this.haloRingStyleGroup.add(this.haloFloatGroup);

    const haloOuterGeo = new TorusGeometry(1.36, 0.032, 18, 96);
    haloOuterGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(haloOuterGeo);
    const haloOuterMesh = new Mesh(haloOuterGeo, machinedCollarMat);
    haloOuterMesh.name = "stage-halo-outer-ring";
    this.haloFloatGroup.add(haloOuterMesh);

    const haloGlassGeo = new TorusGeometry(1.16, 0.055, 16, 96);
    haloGlassGeo.rotateX(Math.PI / 2);
    haloGlassGeo.scale(1, 0.24, 1);
    this.disposableGeometries.push(haloGlassGeo);
    const haloGlassMesh = new Mesh(haloGlassGeo, sapphireCoverMat);
    haloGlassMesh.renderOrder = 2;
    this.haloFloatGroup.add(haloGlassMesh);

    const haloFilamentGeo = new TorusGeometry(1.26, 0.009, 10, 96);
    haloFilamentGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(haloFilamentGeo);
    const haloFilamentMesh = new Mesh(
      haloFilamentGeo,
      this.haloFilamentMaterial,
    );
    haloFilamentMesh.renderOrder = 2;
    this.haloFloatGroup.add(haloFilamentMesh);

    const haloInnerFilamentGeo = new TorusGeometry(0.88, 0.006, 8, 96);
    haloInnerFilamentGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(haloInnerFilamentGeo);
    const haloInnerFilament = new Mesh(
      haloInnerFilamentGeo,
      this.gimbalInnerMaterial,
    );
    haloInnerFilament.position.y = -0.04;
    haloInnerFilament.renderOrder = 2;
    this.haloFloatGroup.add(haloInnerFilament);

    // 4 sleek cantilevered floor standoffs grounding the floating halo ring with shadow gap
    const standoffGeo = new BoxGeometry(0.14, 0.018, 0.028);
    this.disposableGeometries.push(standoffGeo);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const tab = new Mesh(standoffGeo, finMetalMat);
      tab.position.set(Math.cos(a) * 1.44, 0, Math.sin(a) * 1.44);
      tab.rotation.y = -a;
      this.haloFloatGroup.add(tab);
    }

    // 6. Whisper-soft champagne-bronze volumetric mist cone + sparse rising gold photon dust
    const outerConeGeo = new CylinderGeometry(1.74, 0.84, 1.88, 64, 1, true);
    this.disposableGeometries.push(outerConeGeo);
    const outerBeamBundle = createProjectorBeamMaterial({
      beamColor: "#e4be82",
      accentColor: "#f09c50",
    });
    const outerBeamMesh = new Mesh(outerConeGeo, outerBeamBundle.material);
    outerBeamMesh.position.y = FLOOR_Y + 0.2 + 1.88 * 0.5;
    outerBeamMesh.renderOrder = 0;
    outerBeamMesh.name = "projector-volumetric-cone";
    this.group.add(outerBeamMesh);
    this.outerBeam = { mesh: outerBeamMesh, uniforms: outerBeamBundle.uniforms };

    const innerConeGeo = new CylinderGeometry(0.90, 0.40, 1.50, 48, 1, true);
    this.disposableGeometries.push(innerConeGeo);
    const innerBeamBundle = createProjectorBeamMaterial({
      beamColor: "#f2d6a4",
      accentColor: "#f5ad64",
    });
    const innerBeamMesh = new Mesh(innerConeGeo, innerBeamBundle.material);
    innerBeamMesh.position.y = FLOOR_Y + 0.18 + 1.50 * 0.5;
    innerBeamMesh.renderOrder = 0;
    innerBeamMesh.name = "projector-core-beam";
    this.group.add(innerBeamMesh);
    this.innerBeam = { mesh: innerBeamMesh, uniforms: innerBeamBundle.uniforms };

    // Sparse, slow-drifting pearl & champagne photon dust inside the mist veil (100% GPU-animated)
    const photonCount = 86;
    const rng = mulberry32(90421);
    const baseY = FLOOR_Y + 0.16;
    const beamHeight = 1.68;
    const photonPositions = new Float32Array(photonCount * 3);
    const photonParams = new Float32Array(photonCount * 4);
    const photonSizes = new Float32Array(photonCount);
    const photonTints = new Float32Array(photonCount);

    for (let i = 0; i < photonCount; i += 1) {
      const angle = rng() * TAU;
      const radialFrac = 0.16 + Math.pow(rng(), 0.72) * 0.82;
      const phase = rng();
      const speed = 0.055 + rng() * 0.085;
      const r0 = (0.66 + 0.78 * phase) * radialFrac;

      photonPositions[i * 3] = Math.cos(angle) * r0;
      photonPositions[i * 3 + 1] = baseY + phase * beamHeight;
      photonPositions[i * 3 + 2] = Math.sin(angle) * r0;

      photonParams[i * 4] = angle;
      photonParams[i * 4 + 1] = radialFrac;
      photonParams[i * 4 + 2] = phase;
      photonParams[i * 4 + 3] = speed;

      photonSizes[i] = 0.048 + rng() * 0.072;
      photonTints[i] = rng();
    }

    const photonGeo = new BufferGeometry();
    photonGeo.setAttribute("position", new BufferAttribute(photonPositions, 3));
    photonGeo.setAttribute("aParams", new BufferAttribute(photonParams, 4));
    photonGeo.setAttribute("aSize", new BufferAttribute(photonSizes, 1));
    photonGeo.setAttribute("aTint", new BufferAttribute(photonTints, 1));
    this.disposableGeometries.push(photonGeo);

    const photonBundle = createPhotonDustMaterial({ baseY, beamHeight });
    const photonPoints = new Points(photonGeo, photonBundle.material);
    photonPoints.name = "projector-photon-dust";
    photonPoints.renderOrder = 2;
    photonPoints.frustumCulled = false;
    this.group.add(photonPoints);
    this.photonDust = { points: photonPoints, uniforms: photonBundle.uniforms };

    // 7. Floating 3D holographic wingspan & root-chord measurement arcs
    this.chordArcGroup.name = "holo-chord-measurement-arcs";
    this.group.add(this.chordArcGroup);
    this.setSpecimenBounds(1.35, 0.55, -0.22);
  }

  /** Resizes the floating 3D spanwise & chord measurement arcs to cleanly frame the active preset. */
  public setSpecimenBounds(
    halfSpan: number,
    halfChord: number,
    minY: number,
  ): void {
    if (this.chordArcPrimary) {
      this.chordArcGroup.remove(this.chordArcPrimary);
      this.chordArcPrimary.geometry.dispose();
      this.chordArcPrimary = null;
    }
    if (this.chordArcAccent) {
      this.chordArcGroup.remove(this.chordArcAccent);
      this.chordArcAccent.geometry.dispose();
      this.chordArcAccent = null;
    }

    const arcRadius = Math.max(1.22, halfSpan + 0.24);
    const arcY = Math.max(FLOOR_Y + 0.62, minY - 0.12);
    const chordExtent = Math.max(0.55, halfChord + 0.22);

    const primaryPts: number[] = [];
    const accentPts: number[] = [];

    // Port & starboard curved spanwise calibration arcs framing the wingtips
    const spanAngleHalf = 0.56; // ~32 deg sweep around each wingtip
    const arcSegments = 28;

    for (const centerAngle of [Math.PI * 0.5, -Math.PI * 0.5]) {
      for (let i = 0; i < arcSegments; i += 1) {
        const a0 =
          centerAngle - spanAngleHalf + (i / arcSegments) * (spanAngleHalf * 2);
        const a1 =
          centerAngle -
          spanAngleHalf +
          ((i + 1) / arcSegments) * (spanAngleHalf * 2);

        primaryPts.push(
          Math.cos(a0) * arcRadius,
          arcY,
          Math.sin(a0) * arcRadius,
          Math.cos(a1) * arcRadius,
          arcY,
          Math.sin(a1) * arcRadius,
        );

        // Graduated radial tick marks every 4 steps
        if (i % 4 === 0) {
          const isMajor = i === arcSegments / 2;
          const innerR = arcRadius - (isMajor ? 0.11 : 0.055);
          const target = isMajor ? accentPts : primaryPts;
          target.push(
            Math.cos(a0) * innerR,
            arcY,
            Math.sin(a0) * innerR,
            Math.cos(a0) * arcRadius,
            arcY,
            Math.sin(a0) * arcRadius,
          );
        }
      }

      // Precision tungsten end-cap ticks
      for (const endAngle of [
        centerAngle - spanAngleHalf,
        centerAngle + spanAngleHalf,
      ]) {
        accentPts.push(
          Math.cos(endAngle) * (arcRadius - 0.09),
          arcY,
          Math.sin(endAngle) * (arcRadius - 0.09),
          Math.cos(endAngle) * (arcRadius + 0.04),
          arcY,
          Math.sin(endAngle) * (arcRadius + 0.04),
        );
      }
    }

    // Subtle root-chord alignment rail below the airfoil with leading/trailing & quarter-chord ticks
    const railY = arcY - 0.04;
    primaryPts.push(-chordExtent, railY, 0, chordExtent, railY, 0);

    // Leading edge (-X), quarter-chord aerodynamic center, and trailing edge (+X) ticks
    const tickSpecs = [
      { x: -halfChord, len: 0.11, accent: true },
      { x: -halfChord * 0.5, len: 0.075, accent: false },
      { x: 0, len: 0.09, accent: true },
      { x: halfChord, len: 0.11, accent: true },
    ];
    for (const tick of tickSpecs) {
      const target = tick.accent ? accentPts : primaryPts;
      target.push(tick.x, railY, -tick.len, tick.x, railY, tick.len);
    }

    // Fine vertical wingtip drop datum lines connecting arc tips subtly down toward the projector gimbal
    for (const zSign of [-1, 1]) {
      const zTip = zSign * arcRadius;
      primaryPts.push(0, arcY, zTip, 0, arcY - 0.16, zTip);
    }

    const primaryGeo = new BufferGeometry();
    primaryGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(primaryPts), 3),
    );
    this.chordArcPrimary = new LineSegments(primaryGeo, this.arcPrimaryMaterial);
    this.chordArcPrimary.renderOrder = 2;
    this.chordArcGroup.add(this.chordArcPrimary);

    const accentGeo = new BufferGeometry();
    accentGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(accentPts), 3),
    );
    this.chordArcAccent = new LineSegments(accentGeo, this.arcAccentMaterial);
    this.chordArcAccent.renderOrder = 2;
    this.chordArcGroup.add(this.chordArcAccent);
  }

  public update(params: {
    timeSeconds: number;
    beamIntensity: number;
    buildActive: number;
    stageOpacity: number;
    gimbalOuterAngle: number;
    gimbalInnerAngle: number;
    modelOffset?: Vector3;
  }): void {
    this.gimbalOuter.rotation.y = params.gimbalOuterAngle;
    this.gimbalInner.rotation.y = params.gimbalInnerAngle;
    this.haloFloatGroup.position.y =
      FLOOR_Y + 0.22 + Math.sin(params.timeSeconds * 1.35) * 0.014;
    this.haloFloatGroup.rotation.y = params.gimbalOuterAngle * 0.35;

    const beamStyleGain =
      this.stageStyle === "halo-ring"
        ? 0.52
        : this.stageStyle === "monolith"
          ? 0.78
          : 1.0;

    this.outerBeam.uniforms.uTime.value = params.timeSeconds;
    this.outerBeam.uniforms.uIntensity.value =
      params.beamIntensity * 0.72 * beamStyleGain;
    this.outerBeam.uniforms.uBuildActive.value = params.buildActive;

    this.innerBeam.uniforms.uTime.value = params.timeSeconds * 1.12;
    this.innerBeam.uniforms.uIntensity.value =
      params.beamIntensity * 0.56 * beamStyleGain;
    this.innerBeam.uniforms.uBuildActive.value = params.buildActive;

    this.emitterLens.uniforms.uTime.value = params.timeSeconds;
    this.emitterLens.uniforms.uIntensity.value =
      Math.min(1.05, (0.72 + params.buildActive * 0.30) * params.beamIntensity);
    this.emitterLens.uniforms.uBuildActive.value = params.buildActive;

    this.photonDust.uniforms.uTime.value = params.timeSeconds;
    this.photonDust.uniforms.uIntensity.value =
      Math.min(0.95, params.beamIntensity * params.stageOpacity);
    this.photonDust.uniforms.uBuildActive.value = params.buildActive;

    this.caustics.uniforms.uTime.value = params.timeSeconds;
    this.caustics.uniforms.uIntensity.value =
      Math.min(
        1.15,
        (0.78 + params.buildActive * 0.34) *
          params.beamIntensity *
          params.stageOpacity *
          (this.moodCausticGain / 0.85),
      );
    this.caustics.uniforms.uBuildActive.value = params.buildActive;
    if (params.modelOffset) {
      this.caustics.uniforms.uModelOffset.value.copy(params.modelOffset);
    }

    const pulse = 0.90 + 0.10 * Math.sin(params.timeSeconds * 2.1);
    this.emitterRingMaterial.opacity = Math.min(
      0.78,
      (0.42 + params.buildActive * 0.24) * pulse,
    );
    this.monolithSlitMaterial.opacity = Math.min(
      0.92,
      (0.66 + params.buildActive * 0.22) * pulse,
    );
    this.haloFilamentMaterial.opacity = Math.min(
      0.95,
      (0.70 + params.buildActive * 0.24) * pulse,
    );

    this.arcPrimaryMaterial.opacity = 0.30 * params.stageOpacity;
    this.arcAccentMaterial.opacity = 0.54 * params.stageOpacity;
  }

  /** Switches the physical studio projector architecture cleanly between Emitter, Monolith, and Halo Ring. */
  public setStageStyle(style: StageStyleId): void {
    this.stageStyle = style;
    this.emitterStyleGroup.visible = style === "emitter";
    this.monolithStyleGroup.visible = style === "monolith";
    this.haloRingStyleGroup.visible = style === "halo-ring";
  }

  /** Synchronizes projector caustics, emitter rings, beams, and measurement arcs with the active studio mood. */
  public setMoodPalette(palette: StudioMoodPalette): void {
    this.moodCausticGain = palette.causticIntensity;
    this.caustics.uniforms.uCausticPrimary.value.set(palette.causticPrimary);
    this.caustics.uniforms.uCausticSecondary.value.set(palette.causticSecondary);

    this.outerBeam.uniforms.uBeamColor.value.set(palette.emitterColor);
    this.outerBeam.uniforms.uAccentColor.value.set(palette.causticSecondary);
    this.innerBeam.uniforms.uBeamColor.value.set(palette.softboxKeyTint);
    this.innerBeam.uniforms.uAccentColor.value.set(palette.causticPrimary);

    this.emitterRingMaterial.color.set(palette.emitterColor);
    this.monolithSlitMaterial.color.set(palette.emitterColor);
    this.haloFilamentMaterial.color.set(palette.emitterColor);
    this.gimbalInnerMaterial.color.set(palette.mirrorAccent);
    this.tungstenNodeMaterial.color.set(palette.causticPrimary);
    this.arcPrimaryMaterial.color.set(palette.mirrorAccent);
    this.arcAccentMaterial.color.set(palette.emitterColor);
  }

  public dispose(): void {
    if (this.chordArcPrimary) {
      this.chordArcPrimary.geometry.dispose();
    }
    if (this.chordArcAccent) {
      this.chordArcAccent.geometry.dispose();
    }
    for (const g of this.disposableGeometries) {
      g.dispose();
    }
    for (const m of this.disposableMaterials) {
      m.dispose();
    }
    this.outerBeam.mesh.material.dispose();
    this.innerBeam.mesh.material.dispose();
    this.emitterLens.mesh.material.dispose();
    this.photonDust.points.material.dispose();
    this.caustics.mesh.material.dispose();
  }
}
