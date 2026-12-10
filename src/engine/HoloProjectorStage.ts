import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { TAU } from "../utils/math";
import {
  createProjectorBeamMaterial,
  type ProjectorBeamUniforms,
} from "./shaders";

const FLOOR_Y = -1.42;

/**
 * Composite multi-part machined PBR 3D Holo-Projector Emitter Stage:
 * 1. Stepped bead-blasted titanium base plinth grounded flush on the studio floor
 * 2. Machined brushed-titanium optical aperture collar & recessed dark lens well
 * 3. 12 radial cooling fins & 3 calibrated tungsten orientation nodes
 * 4. Dual counter-rotating precision calibration gimbal rings
 * 5. Layered upward volumetric projection light cones & focused vertical laser filaments
 * 6. Floating 3D wingspan & root-chord measurement arcs dynamically scaled to the active preset
 */
export class HoloProjectorStage {
  public readonly group = new Group();

  private readonly gimbalOuter = new Group();
  private readonly gimbalInner = new Group();
  private readonly chordArcGroup = new Group();

  private readonly outerBeam: {
    mesh: Mesh<CylinderGeometry, ShaderMaterial>;
    uniforms: ProjectorBeamUniforms;
  };
  private readonly innerBeam: {
    mesh: Mesh<CylinderGeometry, ShaderMaterial>;
    uniforms: ProjectorBeamUniforms;
  };
  private readonly emitterRingMaterial: MeshBasicMaterial;
  private readonly emitterLensMaterial: MeshBasicMaterial;
  private readonly laserFilamentMaterial: LineBasicMaterial;
  private readonly arcPrimaryMaterial: LineBasicMaterial;
  private readonly arcAccentMaterial: LineBasicMaterial;

  private chordArcPrimary: LineSegments<BufferGeometry, LineBasicMaterial> | null =
    null;
  private chordArcAccent: LineSegments<BufferGeometry, LineBasicMaterial> | null =
    null;

  private readonly disposableGeometries: BufferGeometry[] = [];
  private readonly disposableMaterials: Array<{ dispose(): void }> = [];

  public constructor() {
    this.group.name = "holo-projector-stage";

    // Materials with deliberate roughness/metalness contrast (>= 0.32 spread)
    const mattePlinthMat = new MeshStandardMaterial({
      color: new Color("#151e2b"),
      roughness: 0.64,
      metalness: 0.72,
    });
    const machinedCollarMat = new MeshStandardMaterial({
      color: new Color("#556a86"),
      roughness: 0.24,
      metalness: 0.90,
    });
    const finMetalMat = new MeshStandardMaterial({
      color: new Color("#273548"),
      roughness: 0.34,
      metalness: 0.84,
    });
    const lensWellMat = new MeshStandardMaterial({
      color: new Color("#060b14"),
      roughness: 0.52,
      metalness: 0.18,
    });
    const tungstenNodeMat = new MeshBasicMaterial({
      color: new Color("#e59a3c"),
    });
    const gimbalOuterMat = new MeshStandardMaterial({
      color: new Color("#3a4e68"),
      roughness: 0.28,
      metalness: 0.88,
    });
    const gimbalInnerMat = new MeshBasicMaterial({
      color: new Color("#5cc4f5"),
      transparent: true,
      opacity: 0.65,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.emitterRingMaterial = new MeshBasicMaterial({
      color: new Color("#56c4f8"),
      transparent: true,
      opacity: 0.92,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.emitterLensMaterial = new MeshBasicMaterial({
      color: new Color("#2c9ad8"),
      transparent: true,
      opacity: 0.34,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });

    this.laserFilamentMaterial = new LineBasicMaterial({
      color: new Color("#74d2ff"),
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.arcPrimaryMaterial = new LineBasicMaterial({
      color: new Color("#7ebce0"),
      transparent: true,
      opacity: 0.42,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.arcAccentMaterial = new LineBasicMaterial({
      color: new Color("#e59a3c"),
      transparent: true,
      opacity: 0.62,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.disposableMaterials.push(
      mattePlinthMat,
      machinedCollarMat,
      finMetalMat,
      lensWellMat,
      tungstenNodeMat,
      gimbalOuterMat,
      gimbalInnerMat,
      this.emitterRingMaterial,
      this.emitterLensMaterial,
      this.laserFilamentMaterial,
      this.arcPrimaryMaterial,
      this.arcAccentMaterial,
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
    this.group.add(plinthMesh);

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
    this.group.add(collarMesh);

    // 3. Recessed optical well + glowing cyan lens core + primary emitter torus
    const wellGeo = new CircleGeometry(0.84, 48);
    wellGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(wellGeo);
    const wellMesh = new Mesh(wellGeo, lensWellMat);
    wellMesh.position.y = FLOOR_Y + 0.095;
    this.group.add(wellMesh);

    const lensGlowGeo = new CircleGeometry(0.76, 48);
    lensGlowGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(lensGlowGeo);
    const lensGlowMesh = new Mesh(lensGlowGeo, this.emitterLensMaterial);
    lensGlowMesh.position.y = FLOOR_Y + 0.125;
    lensGlowMesh.renderOrder = 1;
    this.group.add(lensGlowMesh);

    const emitterRingGeo = new TorusGeometry(0.85, 0.018, 12, 64);
    emitterRingGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(emitterRingGeo);
    const emitterRingMesh = new Mesh(emitterRingGeo, this.emitterRingMaterial);
    emitterRingMesh.position.y = FLOOR_Y + 0.195;
    emitterRingMesh.renderOrder = 2;
    this.group.add(emitterRingMesh);

    // Concentric internal optical emitter iris rings inside the dark lens chamber
    for (const r of [0.54, 0.30, 0.12]) {
      const irisGeo = new TorusGeometry(r, r < 0.2 ? 0.012 : 0.007, 8, 48);
      irisGeo.rotateX(Math.PI / 2);
      this.disposableGeometries.push(irisGeo);
      const irisMesh = new Mesh(
        irisGeo,
        r < 0.2 ? this.emitterRingMaterial : gimbalInnerMat,
      );
      irisMesh.position.y = FLOOR_Y + 0.138;
      irisMesh.renderOrder = 2;
      this.group.add(irisMesh);
    }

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
      this.group.add(fin);

      if (i % 4 === 0) {
        const beacon = new Mesh(beaconGeo, tungstenNodeMat);
        beacon.position.set(
          Math.cos(angle) * 1.56,
          FLOOR_Y + 0.128,
          Math.sin(angle) * 1.56,
        );
        beacon.rotation.y = -angle;
        this.group.add(beacon);
      }
    }

    // 5. Dual counter-rotating calibration gimbal rings
    this.gimbalOuter.position.y = FLOOR_Y + 0.27;
    this.gimbalInner.position.y = FLOOR_Y + 0.36;
    this.group.add(this.gimbalOuter, this.gimbalInner);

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

    // Inner glowing cyan vernier gimbal ring
    const innerRingGeo = new TorusGeometry(0.98, 0.0085, 8, 64);
    innerRingGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(innerRingGeo);
    const innerRingMesh = new Mesh(innerRingGeo, gimbalInnerMat);
    innerRingMesh.renderOrder = 2;
    this.gimbalInner.add(innerRingMesh);

    // 6. Layered upward volumetric projection light cone + focused optical filaments
    const outerConeGeo = new CylinderGeometry(1.78, 0.85, 1.92, 64, 1, true);
    this.disposableGeometries.push(outerConeGeo);
    const outerBeamBundle = createProjectorBeamMaterial({
      beamColor: "#3eaee8",
      accentColor: "#e59a3c",
    });
    const outerBeamMesh = new Mesh(outerConeGeo, outerBeamBundle.material);
    outerBeamMesh.position.y = FLOOR_Y + 0.2 + 1.92 * 0.5;
    outerBeamMesh.renderOrder = 0;
    outerBeamMesh.name = "projector-volumetric-cone";
    this.group.add(outerBeamMesh);
    this.outerBeam = { mesh: outerBeamMesh, uniforms: outerBeamBundle.uniforms };

    const innerConeGeo = new CylinderGeometry(0.94, 0.42, 1.56, 48, 1, true);
    this.disposableGeometries.push(innerConeGeo);
    const innerBeamBundle = createProjectorBeamMaterial({
      beamColor: "#6ecbff",
      accentColor: "#ffb85c",
    });
    const innerBeamMesh = new Mesh(innerConeGeo, innerBeamBundle.material);
    innerBeamMesh.position.y = FLOOR_Y + 0.18 + 1.56 * 0.5;
    innerBeamMesh.renderOrder = 0;
    innerBeamMesh.name = "projector-core-beam";
    this.group.add(innerBeamMesh);
    this.innerBeam = { mesh: innerBeamMesh, uniforms: innerBeamBundle.uniforms };

    // 6 crisp upward laser emitter filaments rising from aperture perimeter toward the wing
    const filamentPositions: number[] = [];
    const filamentTargets = [
      new Vector3(-0.35, -0.05, 0),
      new Vector3(0.35, -0.05, 0),
      new Vector3(0.05, 0.08, 1.05),
      new Vector3(0.05, 0.08, -1.05),
      new Vector3(-0.18, 0.02, 0.55),
      new Vector3(-0.18, 0.02, -0.55),
    ];
    for (let i = 0; i < filamentTargets.length; i += 1) {
      const a = (i / filamentTargets.length) * TAU + 0.35;
      filamentPositions.push(
        Math.cos(a) * 0.78,
        FLOOR_Y + 0.19,
        Math.sin(a) * 0.78,
      );
      const tgt = filamentTargets[i];
      filamentPositions.push(tgt.x, tgt.y, tgt.z);
    }
    const filamentGeo = new BufferGeometry();
    filamentGeo.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(filamentPositions), 3),
    );
    this.disposableGeometries.push(filamentGeo);
    const filaments = new LineSegments(filamentGeo, this.laserFilamentMaterial);
    filaments.name = "projector-laser-filaments";
    filaments.renderOrder = 1;
    this.group.add(filaments);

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
  }): void {
    this.gimbalOuter.rotation.y = params.gimbalOuterAngle;
    this.gimbalInner.rotation.y = params.gimbalInnerAngle;

    this.outerBeam.uniforms.uTime.value = params.timeSeconds;
    this.outerBeam.uniforms.uIntensity.value = params.beamIntensity;
    this.outerBeam.uniforms.uBuildActive.value = params.buildActive;

    this.innerBeam.uniforms.uTime.value = params.timeSeconds * 1.18;
    this.innerBeam.uniforms.uIntensity.value = params.beamIntensity * 0.86;
    this.innerBeam.uniforms.uBuildActive.value = params.buildActive;

    const pulse = 0.88 + 0.12 * Math.sin(params.timeSeconds * 2.6);
    this.emitterRingMaterial.opacity = Math.min(
      1,
      (0.74 + params.buildActive * 0.26) * pulse,
    );
    this.emitterLensMaterial.opacity = Math.min(
      0.72,
      (0.28 + params.buildActive * 0.34) * params.beamIntensity * 0.85,
    );
    this.laserFilamentMaterial.opacity = Math.min(
      0.62,
      (0.14 + params.buildActive * 0.42) * params.stageOpacity,
    );

    this.arcPrimaryMaterial.opacity = 0.38 * params.stageOpacity;
    this.arcAccentMaterial.opacity = 0.58 * params.stageOpacity;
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
  }
}
