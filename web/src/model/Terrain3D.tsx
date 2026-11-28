import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { bounds, dataUrl, isFlagship, KM_PER_DEG_LAT as SITE_KM_LAT, site } from "../lib/site";
import { pixels } from "../lib/frames";

export type Slice = { on: boolean; pos: number; angle: number };
export type ProfilePoint = { km: number; bed: number; land: number; water: number | null };
export type ModelStats = { floodedHa: number; level: number; lagoon: number };
export type Bounds = { w: number; s: number; e: number; n: number };
export type Skin = "photo" | "cover";

type Meta = {
  width: number;
  height: number;
  bounds: [number, number, number, number];
  cellDeg: number;
  elevationScale: number;
  minM: number;
  maxM: number;
  lagoonSurfaceM: number;
  maxEstimatedDepthM: number;
};

type Props = {
  section: Bounds;
  skin: Skin;
  exaggeration: number;
  waterOpacity: number;
  waterDelta: number;
  slice: Slice;
  onProfile?: (p: ProfilePoint[], lengthKm: number) => void;
  onStats?: (s: ModelStats) => void;
  onLoading?: (loading: boolean) => void;
  /** cut the model to this lon/lat ring (a lasso); without it the model is the whole rectangle */
  clip?: number[][] | null;
  /** a grid to model instead of the current site's files (the Americas map builds one from tiles) */
  source?: Full | null;
  /** a water map laid onto the land (the time machine in 3D): a transparent PNG covering the site's box, like a
   *  pass overlay, a monthly OPERA map or a change map. While one is shown, the flat simulated water is hidden. */
  drape?: string | null;
  /** seconds a drape takes to morph into the next one (shorter than the playback step) */
  drapeFade?: number;
  /** generated (data URL) drapes are water maps too and should morph, not cross-fade (the future's frames) */
  drapeMorph?: boolean;
  /** frames to get ready ahead of playback (the future's months), so each step shows on time */
  drapePreload?: string[] | null;
};

const MODEL_V = "full-22m";
const KM_PER_DEG_LAT = SITE_KM_LAT;
const MAX_CELLS = 420; // per side, keeps any section smooth to render

export type Full = { meta: Meta; elev: Float32Array; occ: Uint8Array; ring: number[][] };
let fullPromise: Promise<Full> | null = null;
function loadFull(): Promise<Full> {
  fullPromise ??= (async () => {
    const meta: Meta = await (await fetch(dataUrl(`model/meta.json?v=${MODEL_V}`))).json();
    const [eb, ob, outline] = await Promise.all([
      fetch(dataUrl(`model/elevation.bin?v=${MODEL_V}`)).then((r) => r.arrayBuffer()),
      fetch(dataUrl(`model/occurrence.bin?v=${MODEL_V}`)).then((r) => r.arrayBuffer()),
      fetch(dataUrl("osm-refuge.geojson"))
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    const raw = new Uint16Array(eb);
    const elev = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) elev[i] = raw[i] * meta.elevationScale;
    const b = bounds();
    // the site outline, or the whole box when the site has none
    const ring = outline?.features?.[0]?.geometry?.coordinates?.[0] ?? [[b.w, b.n], [b.e, b.n], [b.e, b.s], [b.w, b.s], [b.w, b.n]];
    return { meta, elev, occ: new Uint8Array(ob), ring };
  })();
  return fullPromise;
}

type Data = {
  meta: Meta;
  b: Bounds;
  w: number;
  h: number;
  cellDegX: number;
  cellDegY: number;
  elev: Float32Array;
  bed: Float32Array;
  occ: Uint8Array;
  inRefuge: Uint8Array;
  /** 1 inside the lasso (all ones without one) */
  inClip: Uint8Array;
  clipped: boolean;
  kmLon: number;
  W: number;
  H: number;
  base: number;
};

function pointIn(ring: number[][], lon: number, lat: number) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Crop the full grid to a section, thinning it if the section is large. */
function crop(f: Full, sec: Bounds, clip?: number[][] | null): Data {
  const m = f.meta;
  const [W0, , , N0] = m.bounds;
  const c0 = Math.max(0, Math.floor((sec.w - W0) / m.cellDeg));
  const c1 = Math.min(m.width - 1, Math.ceil((sec.e - W0) / m.cellDeg));
  const r0 = Math.max(0, Math.floor((N0 - sec.n) / m.cellDeg));
  const r1 = Math.min(m.height - 1, Math.ceil((N0 - sec.s) / m.cellDeg));
  const step = Math.max(1, Math.ceil(Math.max(c1 - c0, r1 - r0) / MAX_CELLS));
  const w = Math.floor((c1 - c0) / step) + 1;
  const h = Math.floor((r1 - r0) / step) + 1;
  const n = w * h;
  const elev = new Float32Array(n);
  const bed = new Float32Array(n);
  const occ = new Uint8Array(n);
  const inRefuge = new Uint8Array(n);
  const inClip = new Uint8Array(n);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const src = (r0 + r * step) * m.width + (c0 + c * step);
      const i = r * w + c;
      elev[i] = f.elev[src];
      occ[i] = f.occ[src];
      // the DEM records the water surface; estimate the bed from how often water was there
      bed[i] = occ[i] > 0 ? elev[i] - (occ[i] / 100) * m.maxEstimatedDepthM : elev[i];
      const lon = W0 + (c0 + c * step + 0.5) * m.cellDeg;
      const lat = N0 - (r0 + r * step + 0.5) * m.cellDeg;
      inRefuge[i] = pointIn(f.ring, lon, lat) ? 1 : 0;
      inClip[i] = !clip || pointIn(clip, lon, lat) ? 1 : 0;
    }
  }
  const b = { w: W0 + c0 * m.cellDeg, e: W0 + (c0 + (w - 1) * step) * m.cellDeg, n: N0 - r0 * m.cellDeg, s: N0 - (r0 + (h - 1) * step) * m.cellDeg };
  let minBed = Infinity;
  for (let i = 0; i < n; i++) if (inClip[i]) minBed = Math.min(minBed, bed[i]);
  if (!Number.isFinite(minBed)) for (let i = 0; i < n; i++) minBed = Math.min(minBed, bed[i]);
  // km per degree of longitude at this section's own latitude: sections can be anywhere in the Americas
  const kmLon = 111.32 * Math.cos((((b.n + b.s) / 2) * Math.PI) / 180);
  return {
    meta: m,
    b,
    w,
    h,
    cellDegX: m.cellDeg * step,
    cellDegY: m.cellDeg * step,
    elev,
    bed,
    occ,
    inRefuge,
    inClip,
    clipped: !!clip,
    kmLon,
    W: (b.e - b.w) * kmLon,
    H: (b.n - b.s) * KM_PER_DEG_LAT,
    base: Math.floor(minBed) - 6,
  };
}

/** Whether model coordinates (x, z) fall inside the lasso. */
function insideAt(d: Data, x: number, z: number) {
  const c = Math.round(((x + d.W / 2) / d.W) * (d.w - 1));
  const r = Math.round(((z + d.H / 2) / d.H) * (d.h - 1));
  return c >= 0 && r >= 0 && c < d.w && r < d.h && d.inClip[r * d.w + c] === 1;
}

function sample(d: Data, x: number, z: number, field: Float32Array) {
  const c = ((x + d.W / 2) / d.W) * (d.w - 1);
  const r = ((z + d.H / 2) / d.H) * (d.h - 1);
  const c0 = Math.max(0, Math.min(d.w - 2, Math.floor(c)));
  const r0 = Math.max(0, Math.min(d.h - 2, Math.floor(r)));
  const fx = Math.min(1, Math.max(0, c - c0));
  const fz = Math.min(1, Math.max(0, r - r0));
  const i = r0 * d.w + c0;
  const a = field[i] * (1 - fx) + field[i + 1] * fx;
  const bb = field[i + d.w] * (1 - fx) + field[i + d.w + 1] * fx;
  return a * (1 - fz) + bb * fz;
}

/* ---------- textures ---------- */

/**
 * A water map's signed distance to its shoreline, for morphing between frames: 0.5 on the edge, rising to 1 at
 * IN pixels inside the water, falling to 0 at OUT pixels outside. OUT is shorter on purpose: with a long outside
 * range, a thin arm of water with nothing nearby in the next frame vanished early in the transition; at 12 px it
 * shrinks away around the middle, while a shore that moves less than 12 px still slides continuously.
 * Two-pass chamfer distance (1 and √2 steps); rows flipped so the data texture lines up with the image textures
 * (whose first row is north).
 */
function edgeField(rgba: Uint8ClampedArray, w: number, h: number, IN = 32, OUT = 12): Uint8Array {
  const N = w * h;
  const wet = new Uint8Array(N);
  for (let i = 0; i < N; i++) wet[i] = rgba[i * 4 + 3] > 0 ? 1 : 0;
  const S2 = Math.SQRT2;
  const distTo = (target: number) => {
    const D = new Float32Array(N);
    for (let i = 0; i < N; i++) D[i] = wet[i] === target ? 0 : 1e9;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let v = D[i];
        if (v === 0) continue;
        if (x > 0) v = Math.min(v, D[i - 1] + 1);
        if (y > 0) {
          v = Math.min(v, D[i - w] + 1);
          if (x > 0) v = Math.min(v, D[i - w - 1] + S2);
          if (x < w - 1) v = Math.min(v, D[i - w + 1] + S2);
        }
        D[i] = v;
      }
    for (let y = h - 1; y >= 0; y--)
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        let v = D[i];
        if (v === 0) continue;
        if (x < w - 1) v = Math.min(v, D[i + 1] + 1);
        if (y < h - 1) {
          v = Math.min(v, D[i + w] + 1);
          if (x < w - 1) v = Math.min(v, D[i + w + 1] + S2);
          if (x > 0) v = Math.min(v, D[i + w - 1] + S2);
        }
        D[i] = v;
      }
    return D;
  };
  const toWater = distTo(1);
  const toDry = distTo(0);
  const out = new Uint8Array(N);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = wet[i] ? 0.5 + (0.5 * Math.min(IN, toDry[i] - 0.5)) / IN : 0.5 - (0.5 * Math.min(OUT, toWater[i] - 0.5)) / OUT;
      out[(h - 1 - y) * w + x] = Math.round(v * 255);
    }
  return out;
}

const lon2x = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

/** Real satellite photo (Esri World Imagery) stitched from tiles and cropped to the section. */
async function photoTexture(b: Bounds): Promise<HTMLCanvasElement> {
  let z = 17;
  while (z > 11 && (lon2x(b.e, z) - lon2x(b.w, z)) * 256 > 3072) z--;
  const x0 = Math.floor(lon2x(b.w, z)), x1 = Math.floor(lon2x(b.e, z));
  const y0 = Math.floor(lat2y(b.n, z)), y1 = Math.floor(lat2y(b.s, z));
  const mosaic = document.createElement("canvas");
  mosaic.width = (x1 - x0 + 1) * 256;
  mosaic.height = (y1 - y0 + 1) * 256;
  const g = mosaic.getContext("2d")!;
  const jobs: Promise<void>[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      jobs.push(
        new Promise((res) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            g.drawImage(img, (x - x0) * 256, (y - y0) * 256);
            res();
          };
          img.onerror = () => res();
          img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
        }),
      );
    }
  }
  await Promise.all(jobs);
  const sx = (lon2x(b.w, z) - x0) * 256, ex = (lon2x(b.e, z) - x0) * 256;
  const sy = (lat2y(b.n, z) - y0) * 256, ey = (lat2y(b.s, z) - y0) * 256;
  const out = document.createElement("canvas");
  out.width = Math.round(ex - sx);
  out.height = Math.round(ey - sy);
  const o = out.getContext("2d")!;
  o.filter = "saturate(1.08) contrast(1.06)";
  o.drawImage(mosaic, sx, sy, ex - sx, ey - sy, 0, 0, out.width, out.height);
  return out;
}

async function coverTexture(d: Data): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = dataUrl("landcover.png");
  await img.decode();
  const [W0, S0, E0, N0] = d.meta.bounds;
  const px = img.width / (E0 - W0), py = img.height / (N0 - S0);
  const cv = document.createElement("canvas");
  cv.width = Math.max(256, Math.round((d.b.e - d.b.w) * px));
  cv.height = Math.max(256, Math.round((d.b.n - d.b.s) * py));
  const g = cv.getContext("2d")!;
  g.fillStyle = "#4b4a44";
  g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(img, (d.b.w - W0) * px, (N0 - d.b.n) * py, (d.b.e - d.b.w) * px, (d.b.n - d.b.s) * py, 0, 0, cv.width, cv.height);
  return cv;
}

/** Tiling ripple normal map, generated once. */
function rippleNormals(): THREE.CanvasTexture {
  const S = 256;
  const h = new Float32Array(S * S);
  const waves = Array.from({ length: 9 }, (_, i) => ({ kx: Math.round(Math.cos(i * 1.7) * (2 + i)), ky: Math.round(Math.sin(i * 2.3) * (2 + i)), a: 1 / (1 + i * 0.6), p: i * 1.3 }));
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0;
      for (const w of waves) v += w.a * Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p);
      h[y * S + x] = v;
    }
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const nx = -dx, ny = -dy, nz = 2.0;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- component ---------- */

export function Terrain3D({ section, skin, exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats, onLoading, clip = null, source = null, drape = null, drapeFade = 0.9, drapeMorph = false, drapePreload = null }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const props = useRef({ exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats, onLoading, section, skin, clip, source, drape, drapeFade, drapeMorph });
  props.current = { exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats, onLoading, section, skin, clip, source, drape, drapeFade, drapeMorph };
  const ctl = useRef<{ build: () => Promise<void>; rebuild: () => void; setOpacity: (o: number) => void; setDrape: (url: string | null) => void; preload: (urls: string[]) => void } | null>(null);

  useEffect(() => {
    let disposed = false;
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.02, 400);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.48;

    // sky used only for lighting and reflections; the page stays black around the model
    const sky = new Sky();
    sky.scale.setScalar(1000);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(-140));
    const su = sky.material.uniforms;
    su.turbidity.value = 4;
    su.rayleigh.value = 1.6;
    su.mieCoefficient.value = 0.004;
    su.mieDirectionalG.value = 0.82;
    su.sunPosition.value.copy(sunDir);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const skyScene = new THREE.Scene();
    skyScene.add(sky);
    const envRT = pmrem.fromScene(skyScene, 0.02);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.75;

    const sun = new THREE.DirectionalLight(0xfff1d6, 3.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);
    scene.add(new THREE.HemisphereLight(0xcfe3f5, 0x1b1610, 0.35));

    // post-processing: ambient occlusion, a touch of bloom, SMAA
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(el.clientWidth, el.clientHeight);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, el.clientWidth, el.clientHeight);
    gtao.blendIntensity = 0.85;
    composer.addPass(gtao);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(el.clientWidth, el.clientHeight), 0.14, 0.55, 0.9));
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass());

    const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e6);
    const ripples = rippleNormals();
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b3f63,
      transparent: true,
      opacity: props.current.waterOpacity,
      roughness: 0.08,
      metalness: 0,
      ior: 1.333,
      envMapIntensity: 0.55,
      normalMap: ripples,
      normalScale: new THREE.Vector2(0.22, 0.22),
      clearcoat: 0.5,
      clearcoatRoughness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      clippingPlanes: [clip],
    });

    // the time machine's frame, draped on the land: same geometry as the land (so it follows every hill and the
    // exaggeration), drawn just in front of it, unlit so the water reads the same blue as on the flat map.
    // Frames don't swap: water maps morph (the shoreline moves, from each frame's edge-distance field) and the
    // change and how-often maps cross-fade, over drapeFade seconds (it follows the playback speed), eased.
    const clock = new THREE.Clock();
    const blend = {
      mapB: { value: null as THREE.Texture | null },
      sdfA: { value: null as THREE.Texture | null },
      sdfB: { value: null as THREE.Texture | null },
      mixT: { value: 1 },
      morph: { value: 0 },
      waterRGB: { value: new THREE.Color().setRGB(47 / 255, 138 / 255, 214 / 255, THREE.SRGBColorSpace) },
    };
    const drapeMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
      clippingPlanes: [clip],
    });
    drapeMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, blend);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform sampler2D mapB;
uniform sampler2D sdfA;
uniform sampler2D sdfB;
uniform float mixT;
uniform float morph;
uniform vec3 waterRGB;`,
        )
        .replace(
          "#include <map_fragment>",
          `#ifdef USE_MAP
  vec4 ca = texture2D( map, vMapUv );
  vec4 cb = texture2D( mapB, vMapUv );
  float wa = ca.a * ( 1.0 - mixT );
  float wb = cb.a * mixT;
  float a = wa + wb;
  vec3 c = ( ca.rgb * wa + cb.rgb * wb ) / max( 1e-4, a );
  if ( morph > 0.5 ) {
    // 0.5 is the shoreline: blend the two frames' signed distances and the edge moves instead of blinking
    float dd = mix( texture2D( sdfA, vMapUv ).r, texture2D( sdfB, vMapUv ).r, mixT );
    float aa = max( fwidth( dd ), 0.002 );
    float m = smoothstep( 0.5 - aa, 0.5 + aa, dd );
    c = a > 0.02 ? c : waterRGB;
    // the morph moves shorelines; thin arms of water can't shrink that way (they cross the edge value early),
    // so the frames also cross-fade underneath it: nothing pops in or out
    a = max( m * 0.92, a );
  }
  diffuseColor *= vec4( c, a );
#endif`,
        );
    };
    type DFrame = { tex: THREE.Texture; sdf: THREE.DataTexture | null };
    const frameCache = new Map<string, Promise<DFrame>>();
    const loader = new THREE.TextureLoader();
    const loadFrame = (url: string): Promise<DFrame> => {
      const hit = frameCache.get(url);
      if (hit) {
        // most recently used last
        frameCache.delete(url);
        frameCache.set(url, hit);
        return hit;
      }
      const p = (async () => {
        const tex = await loader.loadAsync(url);
        tex.colorSpace = THREE.SRGBColorSpace;
        // no mipmaps: averaged down, the change map's thin hatching and small ponds fade to a pale wash
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        // water maps (files) morph; the change and how-often maps (made in the browser) only cross-fade
        let sdf: THREE.DataTexture | null = null;
        if (!url.startsWith("data:") || props.current.drapeMorph) {
          const px = await pixels(url);
          sdf = new THREE.DataTexture(edgeField(px.data, px.w, px.h), px.w, px.h, THREE.RedFormat, THREE.UnsignedByteType);
          sdf.magFilter = sdf.minFilter = THREE.LinearFilter;
          sdf.unpackAlignment = 1;
          sdf.needsUpdate = true;
        }
        return { tex, sdf };
      })();
      frameCache.set(url, p);
      if (frameCache.size > 60) {
        const [oldest] = frameCache.keys();
        const old = frameCache.get(oldest)!;
        frameCache.delete(oldest);
        old.then((f) => {
          if (f !== shown) {
            f.tex.dispose();
            f.sdf?.dispose();
          }
        });
      }
      return p;
    };
    let drapeUrl: string | null = null;
    let shown: DFrame | null = null;
    let fadeFrom = 0;
    // frames are asked for in order (seq); one that finishes loading after a newer one was asked for still shows if
    // nothing newer has shown yet, so a playback faster than the loading keeps moving instead of freezing
    let askedSeq = 0, shownSeq = 0;
    const applyDrape = () => {
      if (!state || !d) return;
      const on = !!drapeUrl && !props.current.source;
      state.water.visible = !on;
      state.waterSide.visible = !on;
      if (!on || !drapeUrl) {
        state.drapeMesh.visible = false;
        shown = null;
        return;
      }
      const url = drapeUrl;
      const seq = ++askedSeq;
      loadFrame(url).then((f) => {
        if (seq < shownSeq || !state || !d || !drapeUrl) return; // a newer frame is already on screen
        shownSeq = seq;
        // frames cover the site's box; the model may be a smaller section (a lasso), so map the section onto it
        const B = bounds();
        for (const tx of [f.tex, shown?.tex]) {
          if (!tx) continue;
          tx.repeat.set((d.b.e - d.b.w) / (B.e - B.w), (d.b.n - d.b.s) / (B.n - B.s));
          tx.offset.set((d.b.w - B.w) / (B.e - B.w), (d.b.s - B.s) / (B.n - B.s));
        }
        // from what is on screen (the last frame) to the new one
        const prev = shown && state.drapeMesh.visible ? shown : f;
        const first = !drapeMat.map;
        drapeMat.map = prev.tex;
        blend.mapB.value = f.tex;
        blend.sdfA.value = prev.sdf ?? f.sdf ?? prev.tex;
        blend.sdfB.value = f.sdf ?? prev.sdf ?? f.tex;
        blend.morph.value = prev.sdf && f.sdf ? 1 : 0;
        blend.mixT.value = prev === f ? 1 : 0;
        fadeFrom = clock.getElapsedTime();
        if (first) drapeMat.needsUpdate = true;
        shown = f;
        state.drapeMesh.visible = true;
      });
    };

    let content = new THREE.Group();
    scene.add(content);
    let d: Data | null = null;
    let state: {
      pos: Float32Array;
      landGeo: THREE.BufferGeometry;
      sideGeo: THREE.BufferGeometry;
      waterSideGeo: THREE.BufferGeometry;
      water: THREE.Mesh;
      waterSide: THREE.Mesh;
      drapeMesh: THREE.Mesh;
      curtain: THREE.Group;
      /** pairs of grid vertices along the model's outer edge (the rectangle, or the lasso) */
      rim: Uint32Array;
    } | null = null;

    const setY = (m: number) => ((m - (d?.base ?? 0)) * props.current.exaggeration) / 1000;
    const level = () => (d ? d.meta.lagoonSurfaceM + props.current.waterDelta : 0);

    const rebuild = () => {
      if (!d || !state) return;
      const dd = d;
      const p = props.current;
      const { pos, landGeo, sideGeo, waterSideGeo, water, curtain, rim } = state;
      const n = dd.w * dd.h;
      for (let i = 0; i < n; i++) pos[i * 3 + 1] = setY(dd.bed[i]);
      landGeo.attributes.position.needsUpdate = true;
      landGeo.computeVertexNormals();

      const L = level();
      const ly = setY(L);
      const sv: number[] = [];
      const ws: number[] = [];
      // walls along the rim: the rectangle's edge, or the lasso's
      for (let k = 0; k < rim.length; k += 2) {
        const a = rim[k], b2 = rim[k + 1];
        const ax = pos[a * 3], az = pos[a * 3 + 2], ay = pos[a * 3 + 1];
        const bx = pos[b2 * 3], bz = pos[b2 * 3 + 2], by = pos[b2 * 3 + 1];
        sv.push(ax, ay, az, ax, 0, az, bx, by, bz, bx, by, bz, ax, 0, az, bx, 0, bz);
        if (ly > ay || ly > by) ws.push(ax, ly, az, ax, Math.min(ay, ly), az, bx, ly, bz, bx, ly, bz, ax, Math.min(ay, ly), az, bx, Math.min(by, ly), bz);
      }
      sideGeo.setAttribute("position", new THREE.Float32BufferAttribute(sv, 3));
      sideGeo.computeVertexNormals();
      waterSideGeo.setAttribute("position", new THREE.Float32BufferAttribute(ws, 3));
      waterSideGeo.computeVertexNormals();
      water.position.y = ly;
      waterMat.opacity = p.waterOpacity;

      const cellHa = dd.cellDegX * dd.kmLon * dd.cellDegY * KM_PER_DEG_LAT * 100;
      let cells = 0;
      // flooded hectares inside the lasso, or inside the site outline for the whole area
      const counted = dd.clipped ? dd.inClip : dd.inRefuge;
      for (let i = 0; i < n; i++) if (counted[i] && dd.bed[i] < L) cells++;
      p.onStats?.({ floodedHa: Math.round(cells * cellHa), level: L, lagoon: dd.meta.lagoonSurfaceM });

      // clipping plane and cut face. The cut position is how much of the model is kept, measured along the
      // orientation: 100% keeps all of it, 40% keeps the first 40%. It never depends on where the camera is.
      // (It used to keep whichever part was farther from the camera and re-pick that each time the mouse was
      // released, so orbiting past the cut with it at 95% flipped the model to a 5% sliver: "it disappears".)
      curtain.traverse((o) => {
        (o as THREE.Mesh).geometry?.dispose?.();
        ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.();
      });
      curtain.clear();
      const th = (p.slice.angle * Math.PI) / 180;
      const nrm = new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
      const R = Math.abs((dd.W / 2) * Math.cos(th)) + Math.abs((dd.H / 2) * Math.sin(th));
      const dpos = -R + 2 * R * p.slice.pos;
      // keep n·p <= dpos (three.js keeps the side where normal·p + constant >= 0)
      if (p.slice.on) clip.set(nrm.clone().negate(), dpos);
      else clip.set(new THREE.Vector3(1, 0, 0), 1e6);

      if (p.slice.on) {
        const u = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
        // the cut face sits a metre outside the kept part, so at 100% it covers the model's own edge without flicker
        const o = nrm.clone().multiplyScalar(dpos + 0.001);
        const ts: number[] = [];
        const consider = (t: number) => {
          const x = o.x + u.x * t, z = o.z + u.z * t;
          if (Math.abs(x) <= dd.W / 2 + 1e-6 && Math.abs(z) <= dd.H / 2 + 1e-6) ts.push(t);
        };
        for (const sx of [-dd.W / 2, dd.W / 2]) if (Math.abs(u.x) > 1e-9) consider((sx - o.x) / u.x);
        for (const sz of [-dd.H / 2, dd.H / 2]) if (Math.abs(u.z) > 1e-9) consider((sz - o.z) / u.z);
        if (ts.length >= 2) {
          const t0 = Math.min(...ts), t1 = Math.max(...ts);
          const N = 400;
          const landV: number[] = [], landC: number[] = [], waterV: number[] = [];
          const profile: ProfilePoint[] = [];
          const soil = new THREE.Color(0x7a6448), deep = new THREE.Color(0x15110d), clay = new THREE.Color(0x4a3b2c);
          for (let k = 0; k < N; k++) {
            const ta = t0 + ((t1 - t0) * k) / N, tb = t0 + ((t1 - t0) * (k + 1)) / N;
            const ax = o.x + u.x * ta, az = o.z + u.z * ta, bx = o.x + u.x * tb, bz = o.z + u.z * tb;
            if (dd.clipped && !(insideAt(dd, ax, az) && insideAt(dd, bx, bz))) continue;
            const abed = sample(dd, ax, az, dd.bed), bbed = sample(dd, bx, bz, dd.bed);
            const ay = setY(abed), by = setY(bbed);
            // banded strata: dark base, clay band, soil on top
            const lo = Math.min(ay, by);
            const bands = [0, lo * 0.35, lo * 0.8];
            const cols = [deep, clay, soil];
            for (let s = 0; s < 3; s++) {
              const y0 = bands[s];
              const ya = s === 2 ? ay : Math.min(ay, bands[s + 1]);
              const yb = s === 2 ? by : Math.min(by, bands[s + 1]);
              landV.push(ax, ya, az, ax, y0, az, bx, yb, bz, bx, yb, bz, ax, y0, az, bx, y0, bz);
              const c = cols[s];
              for (let q = 0; q < 6; q++) landC.push(c.r, c.g, c.b);
            }
            if (ly > ay || ly > by) waterV.push(ax, ly, az, ax, Math.min(ay, ly), az, bx, ly, bz, bx, ly, bz, ax, Math.min(ay, ly), az, bx, Math.min(by, ly), bz);
            profile.push({ km: ta - t0, bed: abed, land: sample(dd, ax, az, dd.elev), water: abed < L ? L : null });
          }
          const lg = new THREE.BufferGeometry();
          lg.setAttribute("position", new THREE.Float32BufferAttribute(landV, 3));
          lg.setAttribute("color", new THREE.Float32BufferAttribute(landC, 3));
          lg.computeVertexNormals();
          curtain.add(new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
          if (waterV.length) {
            const wg = new THREE.BufferGeometry();
            wg.setAttribute("position", new THREE.Float32BufferAttribute(waterV, 3));
            curtain.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x1f6fb0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })));
          }
          const edgePts = profile.map((q) => new THREE.Vector3(o.x + u.x * (t0 + q.km), setY(q.bed) + 0.004, o.z + u.z * (t0 + q.km)));
          curtain.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edgePts), new THREE.LineBasicMaterial({ color: 0xf2f0ea })));
          // inside a lasso the profile starts where the lasso does
          const k0 = profile.length ? profile[0].km : 0;
          const prof = profile.map((q) => ({ ...q, km: q.km - k0 }));
          p.onProfile?.(prof, prof.length ? prof[prof.length - 1].km : 0);
        }
      } else p.onProfile?.([], 0);
    };

    let buildId = 0;
    const build = async () => {
      const id = ++buildId;
      const p = props.current;
      p.onLoading?.(true);
      const full = p.source ?? (await loadFull());
      if (disposed || id !== buildId) return;
      const nd = crop(full, p.section, p.clip);
      // land cover exists for the flagship only
      const texCanvas = p.skin === "photo" || !isFlagship() ? await photoTexture(nd.b) : await coverTexture(nd);
      if (disposed || id !== buildId) return;
      d = nd;

      scene.remove(content);
      content.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
      content = new THREE.Group();
      scene.add(content);

      const tex = new THREE.CanvasTexture(texCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

      const n = nd.w * nd.h;
      const pos = new Float32Array(n * 3);
      const uv = new Float32Array(n * 2);
      for (let r = 0; r < nd.h; r++)
        for (let c = 0; c < nd.w; c++) {
          const i = r * nd.w + c;
          pos[i * 3] = -nd.W / 2 + (c / (nd.w - 1)) * nd.W;
          pos[i * 3 + 2] = -nd.H / 2 + (r / (nd.h - 1)) * nd.H;
          uv[i * 2] = c / (nd.w - 1);
          uv[i * 2 + 1] = 1 - r / (nd.h - 1);
        }
      // a quad is part of the model when all four corners are inside the lasso (every quad without one)
      const qw = nd.w - 1, qh = nd.h - 1;
      const quadIn = new Uint8Array(qw * qh);
      let nq = 0;
      for (let r = 0; r < qh; r++)
        for (let c = 0; c < qw; c++) {
          const a = r * nd.w + c;
          if (nd.inClip[a] && nd.inClip[a + 1] && nd.inClip[a + nd.w] && nd.inClip[a + nd.w + 1]) {
            quadIn[r * qw + c] = 1;
            nq++;
          }
        }
      const idx = new Uint32Array(nq * 6);
      let k = 0;
      const rimList: number[] = [];
      const q = (r: number, c: number) => r >= 0 && c >= 0 && r < qh && c < qw && quadIn[r * qw + c] === 1;
      for (let r = 0; r < qh; r++)
        for (let c = 0; c < qw; c++) {
          if (!q(r, c)) continue;
          const a = r * nd.w + c;
          idx.set([a, a + nd.w, a + 1, a + 1, a + nd.w, a + nd.w + 1], k);
          k += 6;
          // an edge with no neighbour quad across it is on the rim
          if (!q(r - 1, c)) rimList.push(a, a + 1);
          if (!q(r + 1, c)) rimList.push(a + nd.w, a + nd.w + 1);
          if (!q(r, c - 1)) rimList.push(a, a + nd.w);
          if (!q(r, c + 1)) rimList.push(a + 1, a + nd.w + 1);
        }
      const rim = new Uint32Array(rimList);
      const landGeo = new THREE.BufferGeometry();
      landGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      landGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      landGeo.setIndex(new THREE.BufferAttribute(idx, 1));
      const land = new THREE.Mesh(landGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0, envMapIntensity: 0.6, clippingPlanes: [clip], clipShadows: true }));
      land.castShadow = land.receiveShadow = true;
      content.add(land);

      const sideMat = new THREE.MeshStandardMaterial({ color: 0x2a221a, roughness: 1, side: THREE.DoubleSide, clippingPlanes: [clip] });
      const sideGeo = new THREE.BufferGeometry();
      content.add(new THREE.Mesh(sideGeo, sideMat));
      // a flat copy of the land's footprint: the base, and the water surface (cut to the lasso like the land)
      const flat = () => {
        const g = new THREE.BufferGeometry();
        const fp = new Float32Array(pos.length);
        for (let i = 0; i < n; i++) {
          fp[i * 3] = pos[i * 3];
          fp[i * 3 + 2] = pos[i * 3 + 2];
        }
        g.setAttribute("position", new THREE.BufferAttribute(fp, 3));
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        g.computeVertexNormals();
        return g;
      };
      const bottom = new THREE.Mesh(flat(), sideMat);
      content.add(bottom);

      const water = new THREE.Mesh(flat(), waterMat);
      water.renderOrder = 2;
      water.receiveShadow = true;
      content.add(water);
      ripples.repeat.set(nd.W * 1.5, nd.H * 1.5);
      const waterSideGeo = new THREE.BufferGeometry();
      const wsMesh = new THREE.Mesh(waterSideGeo, waterMat);
      wsMesh.renderOrder = 2;
      content.add(wsMesh);
      const drapeMesh = new THREE.Mesh(landGeo, drapeMat);
      drapeMesh.renderOrder = 1;
      drapeMesh.visible = false;
      content.add(drapeMesh);
      const curtain = new THREE.Group();
      content.add(curtain);

      // light, shadow box, fog and AO radius fitted to the section
      const span = Math.max(nd.W, nd.H);
      sun.position.copy(sunDir).multiplyScalar(span * 2.2);
      sun.target.position.set(0, 0, 0);
      const sc = sun.shadow.camera;
      sc.left = sc.bottom = -span * 0.8;
      sc.right = sc.top = span * 0.8;
      sc.near = 0.1;
      sc.far = span * 5;
      sc.updateProjectionMatrix();
      scene.fog = new THREE.FogExp2(0x000000, 0.16 / span);
      gtao.updateGtaoMaterial({ radius: span * 0.03, distanceExponent: 1.4, thickness: span * 0.05, scale: 1.1 });

      state = { pos, landGeo, sideGeo, waterSideGeo, water, waterSide: wsMesh, drapeMesh, curtain, rim };
      const target = new THREE.Vector3(0, setY(nd.meta.lagoonSurfaceM), 0);
      controls.target.copy(target);
      camera.position.copy(target).add(new THREE.Vector3(-0.5 * span, 0.62 * span, 0.95 * span));
      camera.near = span * 0.002;
      camera.far = span * 20;
      camera.updateProjectionMatrix();
      controls.minDistance = span * 0.15;
      controls.maxDistance = span * 4;
      controls.update();
      rebuild();
      drapeUrl = props.current.drape ?? null;
      applyDrape();
      p.onLoading?.(false);
    };

    // continuous loop: the water moves
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      ripples.offset.set(t * 0.012, t * 0.007);
      if (blend.mixT.value < 1) {
        const k = Math.min(1, (t - fadeFrom) / Math.max(0.05, props.current.drapeFade));
        blend.mixT.value = k * k * (3 - 2 * k); // ease in and out
      }
      controls.update();
      composer.render();
    };
    loop();

    ctl.current = {
      build,
      rebuild,
      setOpacity: (o) => {
        waterMat.opacity = o;
      },
      setDrape: (url) => {
        drapeUrl = url;
        applyDrape();
      },
      // warm the frame cache (texture + shoreline field) ahead of playback, one frame at a time between paints
      preload: (urls) => {
        let i = 0;
        const next = () => {
          if (i >= urls.length) return;
          loadFrame(urls[i++]).then(() => setTimeout(next, 30));
        };
        next();
      },
    };
    build();

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      frameCache.forEach((p) =>
        p.then((f) => {
          f.tex.dispose();
          f.sdf?.dispose();
        }),
      );
      drapeMat.dispose();
      composer.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clipKey = clip ? `${clip.length}:${clip[0]?.join(",")}:${clip[Math.floor(clip.length / 2)]?.join(",")}` : "";
  useEffect(() => {
    ctl.current?.build();
  }, [section.w, section.s, section.e, section.n, skin, clipKey, source]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    ctl.current?.rebuild();
  }, [exaggeration, waterDelta, slice.on, slice.pos, slice.angle]);

  useEffect(() => {
    ctl.current?.setOpacity(waterOpacity);
  }, [waterOpacity]);

  useEffect(() => {
    ctl.current?.setDrape(drape);
  }, [drape]);

  useEffect(() => {
    if (drapePreload?.length) ctl.current?.preload(drapePreload);
  }, [drapePreload]);

  return <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" aria-label={clip ? "3D model of the selected area" : `3D model of ${site.name}`} />;
}
