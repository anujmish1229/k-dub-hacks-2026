import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import refuge from "../../public/data/osm-refuge.geojson?raw";

export type Slice = { on: boolean; pos: number; angle: number };
export type ProfilePoint = { km: number; bed: number; land: number; water: number | null };
export type ModelStats = { floodedHa: number; level: number; lagoon: number };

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
  exaggeration: number;
  waterOpacity: number;
  waterDelta: number; // metres relative to today's lagoon surface
  slice: Slice;
  onProfile?: (p: ProfilePoint[], lengthKm: number) => void;
  onStats?: (s: ModelStats) => void;
  onReady?: (meta: Meta) => void;
};

const MODEL_V = "4076d175";
const LAT = 10.88;
const KM_PER_DEG_LON = 111.32 * Math.cos((LAT * Math.PI) / 180);
const KM_PER_DEG_LAT = 110.6;

type Data = {
  meta: Meta;
  w: number;
  h: number;
  elev: Float32Array; // m
  bed: Float32Array; // m, estimated under water
  occ: Uint8Array;
  inRefuge: Uint8Array;
  W: number; // km
  H: number;
  base: number; // m, bottom of the block
};

async function load(): Promise<Data> {
  const meta: Meta = await (await fetch(`/data/model/meta.json?v=${MODEL_V}`)).json();
  const [eb, ob] = await Promise.all([
    fetch(`/data/model/elevation.bin?v=${MODEL_V}`).then((r) => r.arrayBuffer()),
    fetch(`/data/model/occurrence.bin?v=${MODEL_V}`).then((r) => r.arrayBuffer()),
  ]);
  const raw = new Uint16Array(eb);
  const occ = new Uint8Array(ob);
  const n = meta.width * meta.height;
  const elev = new Float32Array(n);
  const bed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    elev[i] = raw[i] * meta.elevationScale;
    // the DEM records the water surface; estimate the bed from how often water was there
    bed[i] = occ[i] > 0 ? elev[i] - (occ[i] / 100) * meta.maxEstimatedDepthM : elev[i];
  }
  // refuge mask for hectare counts
  const poly: number[][] = JSON.parse(refuge).features[0].geometry.coordinates[0];
  const inRefuge = new Uint8Array(n);
  const [w0, , , n0] = meta.bounds;
  for (let r = 0; r < meta.height; r++) {
    const lat = n0 - (r + 0.5) * meta.cellDeg;
    for (let c = 0; c < meta.width; c++) {
      const lon = w0 + (c + 0.5) * meta.cellDeg;
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
      inRefuge[r * meta.width + c] = inside ? 1 : 0;
    }
  }
  let minBed = Infinity;
  for (let i = 0; i < n; i++) minBed = Math.min(minBed, bed[i]);
  return {
    meta,
    w: meta.width,
    h: meta.height,
    elev,
    bed,
    occ,
    inRefuge,
    W: meta.width * meta.cellDeg * KM_PER_DEG_LON,
    H: meta.height * meta.cellDeg * KM_PER_DEG_LAT,
    base: Math.floor(minBed) - 8,
  };
}

function sample(d: Data, x: number, z: number, field: Float32Array) {
  // x, z in km, origin at block centre; bilinear
  const c = ((x + d.W / 2) / d.W) * (d.w - 1);
  const r = ((z + d.H / 2) / d.H) * (d.h - 1);
  const c0 = Math.max(0, Math.min(d.w - 2, Math.floor(c)));
  const r0 = Math.max(0, Math.min(d.h - 2, Math.floor(r)));
  const fx = Math.min(1, Math.max(0, c - c0));
  const fz = Math.min(1, Math.max(0, r - r0));
  const i = r0 * d.w + c0;
  const a = field[i] * (1 - fx) + field[i + 1] * fx;
  const b = field[i + d.w] * (1 - fx) + field[i + d.w + 1] * fx;
  return a * (1 - fz) + b * fz;
}

async function texture(d: Data): Promise<THREE.CanvasTexture> {
  const img = new Image();
  img.src = "/data/landcover.png";
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#4b4a44";
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0);
  // under water: sediment, darker where deeper
  const sx = cv.width / d.w;
  const sy = cv.height / d.h;
  for (let r = 0; r < d.h; r++) {
    for (let c = 0; c < d.w; c++) {
      const o = d.occ[r * d.w + c];
      if (o < 5) continue;
      const t = o / 100;
      const R = Math.round(122 - 60 * t);
      const G = Math.round(104 - 50 * t);
      const B = Math.round(78 - 34 * t);
      g.fillStyle = `rgb(${R},${G},${B})`;
      g.fillRect(c * sx, r * sy, Math.ceil(sx), Math.ceil(sy));
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function Terrain3D({ exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    d: Data;
    setY: (m: number) => number;
    rebuild: () => void;
    water: THREE.Mesh;
    waterMat: THREE.MeshPhysicalMaterial;
    clip: THREE.Plane;
    landMats: THREE.Material[];
    curtain: THREE.Group;
    render: () => void;
  } | null>(null);
  const props = useRef({ exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats });
  props.current = { exaggeration, waterOpacity, waterDelta, slice, onProfile, onStats };

  useEffect(() => {
    let disposed = false;
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, el.clientWidth / el.clientHeight, 0.05, 400);
    camera.position.set(-13, 14, 20);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 4;
    controls.maxDistance = 80;
    controls.target.set(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1712, 0.9));
    const sun = new THREE.DirectionalLight(0xfff3e0, 2.4);
    sun.position.set(-14, 22, -10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -16;
    sc.right = 16;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 1;
    sc.far = 80;
    sun.shadow.bias = -0.0004;
    scene.add(sun);

    const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    let raf = 0;
    const render = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    let idle = 0;
    function loop() {
      const moved = controls.update();
      renderer.render(scene, camera);
      // keep animating while the damping settles, then sleep until something changes
      if (moved) idle = 0;
      if (idle++ < 30) raf = requestAnimationFrame(loop);
    }
    controls.addEventListener("change", render);
    let lastSide = 0;
    controls.addEventListener("end", () => {
      const a = api.current;
      if (!a || !props.current.slice.on) return;
      const th = (props.current.slice.angle * Math.PI) / 180;
      const side = Math.sign(camera.position.x * Math.cos(th) + camera.position.z * Math.sin(th));
      if (side !== lastSide) {
        lastSide = side;
        a.rebuild();
      }
    });

    (async () => {
      const d = await load();
      if (disposed) return;
      const tex = await texture(d);
      if (disposed) return;
      onReady?.(d.meta);

      const setY = (m: number) => ((m - d.base) * props.current.exaggeration) / 1000;

      // land surface
      const n = d.w * d.h;
      const pos = new Float32Array(n * 3);
      const uv = new Float32Array(n * 2);
      for (let r = 0; r < d.h; r++) {
        for (let c = 0; c < d.w; c++) {
          const i = r * d.w + c;
          pos[i * 3] = -d.W / 2 + (c / (d.w - 1)) * d.W;
          pos[i * 3 + 2] = -d.H / 2 + (r / (d.h - 1)) * d.H;
          uv[i * 2] = c / (d.w - 1);
          uv[i * 2 + 1] = 1 - r / (d.h - 1);
        }
      }
      const idx: number[] = [];
      for (let r = 0; r < d.h - 1; r++) {
        for (let c = 0; c < d.w - 1; c++) {
          const a = r * d.w + c;
          idx.push(a, a + d.w, a + 1, a + 1, a + d.w, a + d.w + 1);
        }
      }
      const landGeo = new THREE.BufferGeometry();
      landGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      landGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      landGeo.setIndex(idx);
      const landMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, clippingPlanes: [clip], clipShadows: true });
      const land = new THREE.Mesh(landGeo, landMat);
      land.castShadow = true;
      land.receiveShadow = true;
      scene.add(land);

      // block sides and bottom: strata
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 1, side: THREE.DoubleSide, clippingPlanes: [clip] });
      const sideGeo = new THREE.BufferGeometry();
      const sides = new THREE.Mesh(sideGeo, sideMat);
      scene.add(sides);
      const bottom = new THREE.Mesh(new THREE.PlaneGeometry(d.W, d.H), sideMat);
      bottom.rotation.x = Math.PI / 2;
      bottom.position.y = 0;
      scene.add(bottom);

      // water: one flat translucent surface at the chosen level; the land hides it wherever the land is higher
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x2f8ad6,
        transparent: true,
        opacity: props.current.waterOpacity,
        roughness: 0.12,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
        clippingPlanes: [clip],
      });
      const water = new THREE.Mesh(new THREE.PlaneGeometry(d.W, d.H), waterMat);
      water.rotation.x = -Math.PI / 2;
      water.renderOrder = 2;
      scene.add(water);
      const waterSideGeo = new THREE.BufferGeometry();
      const waterSides = new THREE.Mesh(waterSideGeo, waterMat);
      waterSides.renderOrder = 2;
      scene.add(waterSides);

      // cross-section face
      const curtain = new THREE.Group();
      curtain.renderOrder = 3;
      scene.add(curtain);

      // north label, drawn as a sprite so it always faces the viewer
      const ncv = document.createElement("canvas");
      ncv.width = ncv.height = 128;
      const ng = ncv.getContext("2d")!;
      ng.fillStyle = "#f2f0ea";
      ng.font = "italic 88px 'EB Garamond', Georgia, serif";
      ng.textAlign = "center";
      ng.textBaseline = "middle";
      ng.fillText("N", 64, 70);
      const nTex = new THREE.CanvasTexture(ncv);
      nTex.colorSpace = THREE.SRGBColorSpace;
      const nMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: nTex, transparent: true, depthTest: false }));
      nMark.scale.set(1.4, 1.4, 1);
      scene.add(nMark);

      const level = () => d.meta.lagoonSurfaceM + props.current.waterDelta;

      const rebuild = () => {
        const p = props.current;
        // surface heights
        for (let i = 0; i < n; i++) pos[i * 3 + 1] = setY(d.bed[i]);
        landGeo.attributes.position.needsUpdate = true;
        landGeo.computeVertexNormals();

        // sides: four edges, from the surface down to the block bottom
        const sv: number[] = [];
        const ws: number[] = [];
        const L = level();
        const edge = (cells: number[]) => {
          for (let k = 0; k < cells.length - 1; k++) {
            const a = cells[k];
            const b = cells[k + 1];
            const ax = pos[a * 3], az = pos[a * 3 + 2], ay = pos[a * 3 + 1];
            const bx = pos[b * 3], bz = pos[b * 3 + 2], by = pos[b * 3 + 1];
            sv.push(ax, ay, az, ax, 0, az, bx, by, bz, bx, by, bz, ax, 0, az, bx, 0, bz);
            const ly = setY(L);
            if (ly > ay || ly > by) {
              const at = Math.max(ay, Math.min(ly, ay)), bt = Math.max(by, Math.min(ly, by));
              ws.push(ax, ly, az, ax, at, az, bx, ly, bz, bx, ly, bz, ax, at, az, bx, bt, bz);
            }
          }
        };
        const top = Array.from({ length: d.w }, (_, c) => c);
        const bot = Array.from({ length: d.w }, (_, c) => (d.h - 1) * d.w + c);
        const left = Array.from({ length: d.h }, (_, r) => r * d.w);
        const right = Array.from({ length: d.h }, (_, r) => r * d.w + d.w - 1);
        [top, bot, left, right].forEach(edge);
        sideGeo.setAttribute("position", new THREE.Float32BufferAttribute(sv, 3));
        sideGeo.computeVertexNormals();
        waterSideGeo.setAttribute("position", new THREE.Float32BufferAttribute(ws, 3));
        waterSideGeo.computeVertexNormals();

        water.position.y = setY(L);
        waterMat.opacity = p.waterOpacity;
        nMark.position.set(0, setY(d.meta.lagoonSurfaceM), -d.H / 2 - 1.4);

        // hectares under water at this level, inside the refuge
        const cellHa = d.meta.cellDeg * KM_PER_DEG_LON * d.meta.cellDeg * KM_PER_DEG_LAT * 100;
        let cells = 0;
        for (let i = 0; i < n; i++) if (d.inRefuge[i] && d.bed[i] < L) cells++;
        p.onStats?.({ floodedHa: Math.round(cells * cellHa), level: L, lagoon: d.meta.lagoonSurfaceM });

        // clipping plane and cross-section
        curtain.clear();
        const th = (p.slice.angle * Math.PI) / 180;
        const nrm = new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
        // remove the half on the camera's side, so the cut face looks at the viewer
        const flip = camera.position.x * nrm.x + camera.position.z * nrm.z > 0;
        const R = Math.abs((d.W / 2) * Math.cos(th)) + Math.abs((d.H / 2) * Math.sin(th));
        const dpos = -R + 2 * R * p.slice.pos;
        if (p.slice.on) {
          if (flip) clip.set(nrm.clone().negate(), dpos);
          else clip.set(nrm, -dpos);
        }
        else clip.set(new THREE.Vector3(1, 0, 0), 1e6);

        if (p.slice.on) {
          const u = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
          const o = nrm.clone().multiplyScalar(dpos + (flip ? -0.002 : 0.002));
          // where the line crosses the block
          const ts: number[] = [];
          const consider = (t: number) => {
            const x = o.x + u.x * t, z = o.z + u.z * t;
            if (Math.abs(x) <= d.W / 2 + 1e-6 && Math.abs(z) <= d.H / 2 + 1e-6) ts.push(t);
          };
          for (const sx of [-d.W / 2, d.W / 2]) if (Math.abs(u.x) > 1e-9) consider((sx - o.x) / u.x);
          for (const sz of [-d.H / 2, d.H / 2]) if (Math.abs(u.z) > 1e-9) consider((sz - o.z) / u.z);
          if (ts.length >= 2) {
            const t0 = Math.min(...ts), t1 = Math.max(...ts);
            const N = 360;
            const landV: number[] = [], landC: number[] = [], waterV: number[] = [];
            const profile: ProfilePoint[] = [];
            const topC = new THREE.Color(0x6b5a44), deepC = new THREE.Color(0x1d1813);
            for (let k = 0; k < N; k++) {
              const ta = t0 + ((t1 - t0) * k) / N, tb = t0 + ((t1 - t0) * (k + 1)) / N;
              const ax = o.x + u.x * ta, az = o.z + u.z * ta, bx = o.x + u.x * tb, bz = o.z + u.z * tb;
              const abed = sample(d, ax, az, d.bed), bbed = sample(d, bx, bz, d.bed);
              const ay = setY(abed), by = setY(bbed);
              landV.push(ax, ay, az, ax, 0, az, bx, by, bz, bx, by, bz, ax, 0, az, bx, 0, bz);
              for (const yv of [ay, 0, by, by, 0, 0]) {
                const c = deepC.clone().lerp(topC, Math.min(1, yv / Math.max(0.001, setY(d.meta.maxM))));
                landC.push(c.r, c.g, c.b);
              }
              const ly = setY(L);
              if (ly > ay || ly > by) waterV.push(ax, ly, az, ax, Math.min(ay, ly), az, bx, ly, bz, bx, ly, bz, ax, Math.min(ay, ly), az, bx, Math.min(by, ly), bz);
              profile.push({ km: ta - t0, bed: abed, land: sample(d, ax, az, d.elev), water: abed < L ? L : null });
            }
            const lg = new THREE.BufferGeometry();
            lg.setAttribute("position", new THREE.Float32BufferAttribute(landV, 3));
            lg.setAttribute("color", new THREE.Float32BufferAttribute(landC, 3));
            curtain.add(new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
            if (waterV.length) {
              const wg = new THREE.BufferGeometry();
              wg.setAttribute("position", new THREE.Float32BufferAttribute(waterV, 3));
              curtain.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x2f8ad6, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })));
            }
            // a thin bone line along the cut's top edge
            const edgePts = profile.map((q) => new THREE.Vector3(o.x + u.x * (t0 + q.km), setY(q.bed) + 0.01, o.z + u.z * (t0 + q.km)));
            curtain.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edgePts), new THREE.LineBasicMaterial({ color: 0xf2f0ea })));
            p.onProfile?.(profile, t1 - t0);
          }
        } else {
          p.onProfile?.([], 0);
        }
        render();
      };

      api.current = { d, setY, rebuild, water, waterMat, clip, landMats: [landMat, sideMat], curtain, render };
      rebuild();
      // first view: look at the middle of the cut from the open side, a little above
      const th0 = (props.current.slice.angle * Math.PI) / 180;
      const n0 = new THREE.Vector3(Math.cos(th0), 0, Math.sin(th0));
      const R0 = Math.abs((d.W / 2) * Math.cos(th0)) + Math.abs((d.H / 2) * Math.sin(th0));
      const c0 = n0.clone().multiplyScalar(-R0 + 2 * R0 * props.current.slice.pos);
      c0.y = setY(d.meta.lagoonSurfaceM);
      controls.target.copy(c0);
      camera.position.copy(c0).add(n0.clone().multiplyScalar(13)).add(new THREE.Vector3(-6, 7, 0));
      controls.update();
      rebuild();
    })();

    const ro = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      render();
    });
    ro.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.rebuild();
  }, [exaggeration, waterDelta, slice.on, slice.pos, slice.angle]);

  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.waterMat.opacity = waterOpacity;
    a.render();
  }, [waterOpacity]);

  return <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" aria-label="3D model of the Caño Negro refuge" />;
}
