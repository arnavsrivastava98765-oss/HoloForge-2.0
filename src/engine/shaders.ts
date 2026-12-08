import {
  AdditiveBlending,
  Color,
  DoubleSide,
  NormalBlending,
  Plane,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";

/**
 * Shared chunk injected into both surface shaders.
 * Keeps the slicer clipping band identical between hologram and heatmap modes.
 */
const SURFACE_COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3  uBaseColor;
  uniform vec3  uEdgeColor;
  uniform float uFresnelPower;
  uniform float uScanDensity;
  uniform float uScanSpeed;
  uniform float uBrushRadius;
  uniform float uBrushActive;
  uniform vec3  uBrushPoint;
  uniform vec3  uBrushColor;
  uniform float uSlicerActive;
  uniform float uSlicerHeight;
  uniform float uBandWidth;
  uniform vec3  uBandColor;
  uniform float uPulse;
  uniform float uDissolve;

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;
  varying vec3 vLocalPosition;

  float fresnelTerm(vec3 normal, vec3 viewDir, float power) {
    float ndotv = clamp(dot(normalize(normal), normalize(viewDir)), 0.0, 1.0);
    return pow(max(1.0 - ndotv, 1e-5), power);
  }

  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
`;

const SURFACE_VERTEX = /* glsl */ `
  ${SURFACE_COMMON}

  void main() {
    vLocalPosition = position;

    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;

    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/** Glowing brush ring + slicer band shared by both surface materials. */
const SURFACE_OVERLAYS = /* glsl */ `
  vec3 applyOverlays(vec3 color, inout float alpha) {
    if (uBrushActive > 0.5) {
      float d = distance(vWorldPosition, uBrushPoint);
      float ring = 1.0 - smoothstep(uBrushRadius * 0.82, uBrushRadius, d);
      float inner = 1.0 - smoothstep(uBrushRadius * 0.52, uBrushRadius * 0.78, d);
      float band = clamp(ring - inner, 0.0, 1.0);
      float fill = (1.0 - smoothstep(0.0, uBrushRadius, d)) * 0.16;

      color += uBrushColor * (band * 1.5 + fill) * (0.75 + uPulse * 0.6);
      alpha += (band * 0.42 + fill * 0.3);
    }

    if (uSlicerActive > 0.5) {
      float d = abs(vWorldPosition.y - uSlicerHeight);
      float band = 1.0 - smoothstep(0.0, uBandWidth, d);
      color = mix(color, uBandColor, band * 0.92);
      alpha += band * 0.5;

      float below = step(vWorldPosition.y, uSlicerHeight);
      alpha *= mix(0.08, 1.0, below);
      color *= mix(0.35, 1.0, below);
    }

    return color;
  }
`;

const HOLOGRAM_FRAGMENT = /* glsl */ `
  ${SURFACE_COMMON}
  ${SURFACE_OVERLAYS}

  void main() {
    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }

    float fresnel = fresnelTerm(normal, vViewDirection, uFresnelPower);

    // Three-point aerospace studio lighting in linear space
    vec3 keyDir = normalize(vec3(0.45, 0.84, 0.36));
    vec3 fillDir = normalize(vec3(-0.72, 0.28, 0.62));
    vec3 rimDir = normalize(vec3(-0.45, 0.35, -0.82));

    float keyLight = clamp(dot(normal, keyDir), 0.0, 1.0);
    float fillLight = clamp(dot(normal, fillDir), 0.0, 1.0);
    float rimLight = clamp(dot(normal, rimDir), 0.0, 1.0);

    vec3 halfVec = normalize(keyDir + normalize(vViewDirection));
    float spec = pow(max(dot(normal, halfVec), 0.0), 48.0);
    float broadSpec = pow(max(dot(normal, halfVec), 0.0), 10.0);

    // Bead-blasted anodized titanium core with crisp ice-silver edge definition
    vec3 shadowMetal = uBaseColor * 0.55;
    vec3 litMetal = mix(uBaseColor * 1.45, vec3(0.11, 0.16, 0.24), keyLight);
    vec3 color = mix(shadowMetal, litMetal, 0.28 + keyLight * 0.72);
    color += vec3(0.055, 0.085, 0.135) * fillLight * 0.65;
    color += vec3(0.24, 0.32, 0.44) * broadSpec * 0.24;
    color += vec3(0.75, 0.84, 0.96) * spec * 0.52;

    // Sharp aerospace holographic Fresnel silhouette rim
    vec3 rimTint = mix(vec3(0.24, 0.36, 0.52), uEdgeColor, pow(fresnel, 1.4));
    color += rimTint * fresnel * 0.88;
    color += vec3(0.32, 0.44, 0.62) * pow(max(rimLight, 1e-5), 2.8) * 0.26;

    // Subtle CAD topographic iso-contour lines
    float contourWave = abs(fract(vLocalPosition.y * 10.0 + 0.5) - 0.5);
    float contourLine = 1.0 - smoothstep(0.0, 0.032, contourWave);
    color += uEdgeColor * contourLine * 0.055;

    // Calibrated tungsten horizontal laser calibration sweep
    float scan = sin((vWorldPosition.y * uScanDensity) - uTime * uScanSpeed);
    scan = smoothstep(0.68, 1.0, scan);
    color += uEdgeColor * scan * 0.035;

    float sweep = smoothstep(0.988, 1.0, sin(vWorldPosition.y * 1.6 - uTime * 0.85));
    color += mix(uEdgeColor, vec3(0.88, 0.42, 0.08), 0.55) * sweep * 0.38;

    float alpha = clamp(uOpacity + fresnel * 0.18, 0.0, 0.98);
    color = applyOverlays(color, alpha);

    if (uDissolve > 0.001) {
      float noise = hash13(vLocalPosition * 24.0);
      if (noise < uDissolve) {
        discard;
      }
      float edgeGlow = 1.0 - smoothstep(uDissolve, uDissolve + 0.085, noise);
      float hotEdge = 1.0 - smoothstep(uDissolve, uDissolve + 0.025, noise);
      color += vec3(0.88, 0.42, 0.08) * edgeGlow * 1.45 + vec3(0.95, 0.97, 1.0) * hotEdge * 1.05;
    }

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const HEATMAP_FRAGMENT = /* glsl */ `
  ${SURFACE_COMMON}
  ${SURFACE_OVERLAYS}

  uniform vec3  uWindDirection;
  uniform float uWindStrength;

  // Calibrated linear-space aerospace CFD pressure ramp
  vec3 pressureRamp(float t) {
    vec3 wake      = vec3(0.014, 0.022, 0.042); // deep obsidian-navy wake
    vec3 slate     = vec3(0.048, 0.125, 0.245); // anodized steel low-pressure
    vec3 laminar   = vec3(0.185, 0.345, 0.475); // cool titanium-slate laminar
    vec3 compress  = vec3(0.760, 0.340, 0.038); // calibrated tungsten compression
    vec3 hotspot   = vec3(0.820, 0.095, 0.095); // precision crimson stagnation

    vec3 color = mix(wake, slate, smoothstep(0.00, 0.28, t));
    color = mix(color, laminar,   smoothstep(0.28, 0.54, t));
    color = mix(color, compress,  smoothstep(0.54, 0.78, t));
    color = mix(color, hotspot,   smoothstep(0.78, 1.00, t));
    return color;
  }

  void main() {
    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }

    vec3 windDir = normalize(uWindDirection);
    float incidence = dot(normal, -windDir);
    // Combine windward stagnation incidence with airfoil camber/chord pressure distribution
    float chordLead = clamp(-dot(vLocalPosition, windDir) * 0.26, -0.28, 0.32);
    float camberLift = clamp(normal.y * 0.18, -0.14, 0.14);
    float rawPressure = incidence * 0.58 + 0.5 + chordLead - camberLift;
    float pressure = mix(0.46, rawPressure, clamp(uWindStrength, 0.45, 1.5));
    pressure = clamp(pressure, 0.0, 1.0);

    vec3 color = pressureRamp(pressure);

    // Preserve 3D surface readability with soft studio directional shading
    float keyLight = clamp(dot(normal, normalize(vec3(0.42, 0.85, 0.35))), 0.0, 1.0);
    color *= (0.76 + keyLight * 0.38);

    float fresnel = fresnelTerm(normal, vViewDirection, uFresnelPower);
    color += vec3(0.45, 0.58, 0.75) * fresnel * 0.24;

    float isobar = sin(pressure * 36.0 - uTime * 1.4);
    isobar = smoothstep(0.90, 1.0, isobar);
    color += vec3(0.85, 0.90, 0.98) * isobar * 0.08;

    float alpha = clamp(0.92 + fresnel * 0.08, 0.0, 1.0);
    color = applyOverlays(color, alpha);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface SurfaceUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uBaseColor: { value: Color };
  uEdgeColor: { value: Color };
  uFresnelPower: { value: number };
  uScanDensity: { value: number };
  uScanSpeed: { value: number };
  uBrushRadius: { value: number };
  uBrushActive: { value: number };
  uBrushPoint: { value: Vector3 };
  uBrushColor: { value: Color };
  uSlicerActive: { value: number };
  uSlicerHeight: { value: number };
  uBandWidth: { value: number };
  uBandColor: { value: Color };
  uPulse: { value: number };
  uDissolve: { value: number };
  uWindDirection: { value: Vector3 };
  uWindStrength: { value: number };
}

function createSurfaceUniforms(): SurfaceUniforms {
  return {
    uTime: { value: 0 },
    uOpacity: { value: 0.90 },
    uBaseColor: { value: new Color("#101724") },
    uEdgeColor: { value: new Color("#9cb6d6") },
    uFresnelPower: { value: 2.6 },
    uScanDensity: { value: 24 },
    uScanSpeed: { value: 1.25 },
    uBrushRadius: { value: 0.32 },
    uBrushActive: { value: 0 },
    uBrushPoint: { value: new Vector3() },
    uBrushColor: { value: new Color("#e59a3c") },
    uSlicerActive: { value: 0 },
    uSlicerHeight: { value: 0 },
    uBandWidth: { value: 0.018 },
    uBandColor: { value: new Color("#e59a3c") },
    uPulse: { value: 0 },
    uDissolve: { value: 0 },
    uWindDirection: { value: new Vector3(1, 0, 0) },
    uWindStrength: { value: 1 },
  };
}

export interface SurfaceMaterialBundle {
  hologram: ShaderMaterial;
  heatmap: ShaderMaterial;
  uniforms: SurfaceUniforms;
  clippingPlane: Plane;
}

/**
 * Both surface materials share one uniform object, so HUD changes apply
 * instantly regardless of which visual mode is currently bound.
 */
export function createSurfaceMaterials(): SurfaceMaterialBundle {
  const uniforms = createSurfaceUniforms();
  const clippingPlane = new Plane(new Vector3(0, -1, 0), 0);

  const shared = {
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    transparent: true,
    depthWrite: true,
    side: DoubleSide,
    blending: NormalBlending,
    clipping: true,
  };

  const hologram = new ShaderMaterial({
    ...shared,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: HOLOGRAM_FRAGMENT,
  });
  hologram.name = "holo-surface";

  const heatmap = new ShaderMaterial({
    ...shared,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: HEATMAP_FRAGMENT,
  });
  heatmap.name = "aero-heatmap";

  return { hologram, heatmap, uniforms, clippingPlane };
}

const PARTICLE_VERTEX = /* glsl */ `
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uOpacity;

  attribute float aSpeed;
  attribute float aPressure;
  attribute float aLife;

  varying float vPressure;
  varying float vAlpha;

  void main() {
    vPressure = aPressure;

    vec4 viewPosition = viewMatrix * modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;

    float speedScale = 0.55 + aSpeed * 0.9;
    float perspective = 300.0 / max(1.0, -viewPosition.z);

    gl_PointSize = uSize * speedScale * perspective * uPixelRatio;

    float fadeIn = smoothstep(0.0, 0.12, aLife);
    float fadeOut = 1.0 - smoothstep(0.84, 1.0, aLife);
    vAlpha = uOpacity * fadeIn * fadeOut * (0.4 + aSpeed * 0.75);
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  varying float vPressure;
  varying float vAlpha;

  vec3 flowRamp(float t) {
    vec3 laminar    = vec3(0.86, 0.90, 0.96); // luminous titanium laminar
    vec3 compress   = vec3(0.90, 0.60, 0.24); // calibrated tungsten compression
    vec3 stagnation = vec3(0.88, 0.32, 0.32); // crimson stagnation
    vec3 wake       = vec3(0.24, 0.79, 0.54); // emerald slipstream wake

    vec3 color = mix(laminar, compress, smoothstep(0.32, 0.64, t));
    color = mix(color, stagnation, smoothstep(0.64, 0.86, t));
    color = mix(color, wake, smoothstep(0.86, 1.00, t));
    return color;
  }

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) {
      discard;
    }

    float core = 1.0 - smoothstep(0.0, 0.20, d);
    float glow = 1.0 - smoothstep(0.0, 0.5, d);

    vec3 color = flowRamp(clamp(vPressure, 0.0, 1.0));
    color += vec3(0.95, 0.97, 1.0) * core * 0.65;

    float alpha = vAlpha * (glow * 0.78 + core * 0.95);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ParticleUniforms {
  uSize: { value: number };
  uPixelRatio: { value: number };
  uOpacity: { value: number };
}

export interface ParticleMaterialBundle {
  material: ShaderMaterial;
  uniforms: ParticleUniforms;
}

export function createParticleMaterial(
  pixelRatio: number,
): ParticleMaterialBundle {
  const uniforms: ParticleUniforms = {
    uSize: { value: 7.5 },
    uPixelRatio: { value: pixelRatio },
    uOpacity: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: PARTICLE_VERTEX,
    fragmentShader: PARTICLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  material.name = "airflow-particles";

  return { material, uniforms };
}

const GRID_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const GRID_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3  uColor;
  uniform float uRadius;
  uniform float uRingSpacing;
  uniform float uSpokeCount;
  uniform vec3  uBrushPoint;
  uniform float uBrushActive;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vec2 centered = vUv - 0.5;
    float radial = length(centered) * 2.0;
    if (radial > 1.0) {
      discard;
    }

    float angle = length(centered) > 1e-4 ? atan(centered.y, centered.x) : 0.0;
    float dist = radial * uRadius;

    float ringPhase = fract(dist / uRingSpacing - uTime * 0.045);
    float rings = smoothstep(0.93, 1.0, ringPhase) + smoothstep(0.07, 0.0, ringPhase);

    float spokePhase = fract((angle / 6.2831853) * uSpokeCount);
    float spokes = smoothstep(0.985, 1.0, spokePhase) + smoothstep(0.015, 0.0, spokePhase);
    spokes *= smoothstep(0.08, 0.45, radial);

    float cardinalPhase = fract((angle / 6.2831853) * 12.0);
    float cardinals = (smoothstep(0.98, 1.0, cardinalPhase) + smoothstep(0.02, 0.0, cardinalPhase))
      * smoothstep(0.28, 0.34, radial)
      * (1.0 - smoothstep(0.86, 0.94, radial));

    float pulse = smoothstep(0.02, 0.0, abs(fract(dist / uRadius - uTime * 0.1) - 0.5) - 0.48);

    float brushDist = length(vWorldPosition.xz - uBrushPoint.xz);
    float brushBeacon = uBrushActive * (1.0 - smoothstep(0.0, 1.65, brushDist)) * 0.58;

    float strength = rings * 0.52 + spokes * 0.26 + cardinals * 0.42 + pulse * 0.36 + brushBeacon;
    float falloff = 1.0 - smoothstep(0.24, 1.0, radial);

    vec3 tungsten = vec3(0.90, 0.60, 0.24);
    vec3 baseTint = mix(uColor, tungsten, clamp(cardinals * 0.55 + brushBeacon, 0.0, 0.85));
    vec3 color = baseTint * strength;
    float alpha = strength * falloff * 0.52;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface GridUniforms {
  uTime: { value: number };
  uColor: { value: Color };
  uRadius: { value: number };
  uRingSpacing: { value: number };
  uSpokeCount: { value: number };
  uBrushPoint: { value: Vector3 };
  uBrushActive: { value: number };
}

export function createFloorGridMaterial(): {
  material: ShaderMaterial;
  uniforms: GridUniforms;
} {
  const uniforms: GridUniforms = {
    uTime: { value: 0 },
    uColor: { value: new Color("#64748b") },
    uRadius: { value: 14 },
    uRingSpacing: { value: 0.72 },
    uSpokeCount: { value: 48 },
    uBrushPoint: { value: new Vector3() },
    uBrushActive: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: GRID_VERTEX,
    fragmentShader: GRID_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  material.name = "holo-floor-grid";

  return { material, uniforms };
}

const RETICLE_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RETICLE_FRAGMENT = /* glsl */ `
  uniform vec3  uColor;
  uniform float uTime;
  uniform float uCharge;
  uniform float uActive;

  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - 0.5;
    float radius = length(centered) * 2.0;
    if (radius > 1.0) {
      discard;
    }
    float rawAngle = length(centered) > 1e-4 ? atan(centered.y, centered.x) : 0.0;
    float angle = rawAngle / 6.2831853 + 0.5;

    float ring = smoothstep(0.86, 0.9, radius) - smoothstep(0.96, 1.0, radius);
    float inner = smoothstep(0.1, 0.14, radius) - smoothstep(0.2, 0.24, radius);

    float arcMask = step(angle, uCharge);
    float chargeRing = (smoothstep(0.7, 0.74, radius) - smoothstep(0.82, 0.86, radius)) * arcMask;

    float ticks = step(0.86, fract(angle * 12.0)) * ring;
    float spin = smoothstep(0.985, 1.0, sin(angle * 6.2831853 * 3.0 - uTime * 3.0)) * ring;

    float strength = ring * 0.48 + inner * 0.72 + chargeRing * 1.15 + ticks * 0.35 + spin * 0.55;
    strength *= mix(0.45, 0.95, uActive);

    gl_FragColor = vec4(uColor * clamp(strength, 0.0, 1.2), clamp(strength, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ReticleUniforms {
  uColor: { value: Color };
  uTime: { value: number };
  uCharge: { value: number };
  uActive: { value: number };
}

export function createReticleMaterial(color: string): {
  material: ShaderMaterial;
  uniforms: ReticleUniforms;
} {
  const uniforms: ReticleUniforms = {
    uColor: { value: new Color(color) },
    uTime: { value: 0 },
    uCharge: { value: 0 },
    uActive: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: RETICLE_VERTEX,
    fragmentShader: RETICLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });
  material.name = "hand-reticle";

  return { material, uniforms };
}

const SYMMETRY_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SYMMETRY_FRAGMENT = /* glsl */ `
  uniform vec3  uColor;
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    vec2 grid = abs(fract(vUv * 18.0) - 0.5);
    float lines = smoothstep(0.46, 0.5, max(grid.x, grid.y));

    float sweep = smoothstep(0.97, 1.0, sin(vUv.y * 10.0 - uTime * 1.2));
    float edgeFade = 1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5));

    float strength = (lines * 0.3 + sweep * 0.5) * edgeFade;

    gl_FragColor = vec4(uColor * strength, strength * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSymmetryPlaneMaterial(): {
  material: ShaderMaterial;
  uniforms: { uColor: { value: Color }; uTime: { value: number }; uOpacity: { value: number } };
} {
  const uniforms = {
    uColor: { value: new Color("#8fa7c7") },
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SYMMETRY_VERTEX,
    fragmentShader: SYMMETRY_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.name = "symmetry-plane";

  return { material, uniforms };
}

export const SHADER_RESOLUTION_HINT = new Vector2(1920, 1080);
