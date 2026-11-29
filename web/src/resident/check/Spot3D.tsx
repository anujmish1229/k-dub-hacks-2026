// Your spot in 3D: the real ground around a spot check (Copernicus GLO-30 elevation from the model data, relief
// exaggerated so a flat wetland reads), about 4 km across, coloured with the water the satellite saw on the latest
// view (open water, water under plants) or where water usually is (JRC 50%+), with a pin at the spot. The camera
// circles slowly (still with reduced motion); drag to turn it. No water depth or level is shown: Town Lens measures
// where water is, not how deep it is. three.js loads only here.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { figures, passes } from "../../data";
import { pixels } from "../../lib/frames";
import { bounds, dataUrl } from "../../lib/site";
import type { Lang } from "../../i18n";

type Meta = { width: number; height: number; bounds: [number, number, number, number]; cellDeg: number; elevationScale: number };
let gridP: Promise<{ meta: Meta; elev: Float32Array; occ: Uint8Array; water: Uint8ClampedArray | null; ww: number } | null> | null = null;
function loadGrid() {
  gridP ??= (async () => {
    const meta: Meta = await (await fetch(dataUrl("model/meta.json?v=full-22m"))).json();
    const [eb, ob] = await Promise.all([fetch(dataUrl("model/elevation.bin?v=full-22m")).then((r) => r.arrayBuffer()), fetch(dataUrl("model/occurrence.bin?v=full-22m")).then((r) => r.arrayBuffer())]);
    const raw = new Uint16Array(eb);
    const elev = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) elev[i] = raw[i] * meta.elevationScale;
    const pass = passes[passes.length - 1];
    const url = pass ? figures(pass).overlay : null;
    const px = url ? await pixels(url).catch(() => null) : null;
    return { meta, elev, occ: new Uint8Array(ob), water: px && px.w === meta.width ? px.data : null, ww: px?.w ?? 0 };
  })().catch(() => null);
  return gridP;
}

const HALF = 90; // cells each side: about 2 km
const SIZE = 10; // world units across

export default function Spot3D({ at, lang }: { at: [number, number]; lang: Lang }) {
  const es = lang === "es";
  const box = useRef<HTMLDivElement>(null);
  const pinLabel = useRef<HTMLSpanElement>(null);
  const north = useRef<HTMLSpanElement>(null);
  const [show, setShow] = useState<"now" | "usual">("now");
  const [state, setState] = useState<"loading" | "ok" | "nogl" | "fail">("loading");
  const showRef = useRef(show);
  showRef.current = show;
  const recolour = useRef<(() => void) | null>(null);

  useEffect(() => {
    recolour.current?.();
  }, [show]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};
    loadGrid().then((G) => {
      if (disposed) return;
      if (!G) return setState("fail");
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return setState("nogl");
      }
      const { meta, elev, occ, water } = G;
      const b = bounds();
      const W = meta.width, H = meta.height;
      const cx = Math.round(((at[0] - b.w) / (b.e - b.w)) * W), cy = Math.round(((b.n - at[1]) / (b.n - b.s)) * H);
      const x0 = Math.max(0, Math.min(W - 2 * HALF - 1, cx - HALF)), y0 = Math.max(0, Math.min(H - 2 * HALF - 1, cy - HALF));
      const N = 2 * HALF + 1;
      // metres per cell, and the vertical exaggeration that makes a few metres of relief readable
      const mPerCell = meta.cellDeg * 111320 * Math.cos((at[1] * Math.PI) / 180);
      const unit = SIZE / (N * mPerCell);
      const EXAG = 22;
      let lo = Infinity;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) lo = Math.min(lo, elev[(y0 + y) * W + x0 + x]);
      const geo = new THREE.PlaneGeometry(SIZE, SIZE, N - 1, N - 1);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const e = elev[(y0 + y) * W + x0 + x];
          pos.setY(y * N + x, (e - lo) * unit * EXAG);
        }
      geo.computeVertexNormals();
      const colors = new Float32Array(N * N * 3);
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const land = (h: number) => {
        // low, wet ground greener; higher ground drier
        const t = Math.min(1, h / 6);
        return [0.36 + 0.22 * t, 0.47 + 0.1 * t, 0.27 + 0.12 * t];
      };
      const paint = () => {
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const i = (y0 + y) * W + x0 + x, v = y * N + x;
            let c = land(elev[i] - lo);
            if (showRef.current === "now" && water) {
              const a = water[i * 4 + 3], r = water[i * 4];
              if (a > 0) c = r > 100 ? [0.5, 0.69, 1] : [0.18, 0.54, 0.84];
            } else if (showRef.current === "usual" && occ[i] >= 50) c = [0.44, 0.64, 0.85];
            colors.set(c, v * 3);
          }
        (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      };
      paint();
      recolour.current = paint;

      const scene = new THREE.Scene();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
      scene.add(mesh);
      // a skirt under the edges, so the block reads as a slice of ground
      const base = new THREE.Mesh(new THREE.BoxGeometry(SIZE, 0.25, SIZE), new THREE.MeshStandardMaterial({ color: 0x5b4a36, roughness: 1 }));
      base.position.y = -0.125;
      scene.add(base);
      scene.add(new THREE.HemisphereLight(0xdfefff, 0x3b3226, 1.05));
      const sun = new THREE.DirectionalLight(0xffffff, 1.5);
      sun.position.set(-6, 9, 4);
      scene.add(sun);

      // the pin at the spot
      const px = ((cx - x0) / (N - 1) - 0.5) * SIZE, pz = ((cy - y0) / (N - 1) - 0.5) * SIZE;
      const ground = (elev[cy * W + cx] - lo) * unit * EXAG;
      const pin = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 12), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      stick.position.y = 0.7;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshStandardMaterial({ color: 0xb7791f, emissive: 0x3a2400 }));
      head.position.y = 1.45;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 48), new THREE.MeshBasicMaterial({ color: 0xf2b544, transparent: true, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      pin.add(stick, head, ring);
      pin.position.set(px, ground, pz);
      scene.add(pin);

      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      el.appendChild(renderer.domElement);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "pan-y";
      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        renderer.setSize(w, h);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);

      // the camera circles; drag turns it; reduced motion holds still
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let angle = 0.75, drag: number | null = null, idleUntil = 0, raf = 0, last = performance.now();
      const down = (e: PointerEvent) => {
        drag = e.clientX;
        idleUntil = Infinity;
      };
      const move = (e: PointerEvent) => {
        if (drag === null) return;
        angle -= (e.clientX - drag) * 0.01;
        drag = e.clientX;
      };
      const up = () => {
        drag = null;
        idleUntil = performance.now() + 2500;
      };
      renderer.domElement.addEventListener("pointerdown", down);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      const v = new THREE.Vector3();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!still && drag === null && now > idleUntil) angle += dt * 0.18;
        const r = 8.6;
        camera.position.set(px + Math.sin(angle) * r, 5.4, pz + Math.cos(angle) * r);
        camera.lookAt(px * 0.6, 0.3, pz * 0.6);
        const s = 1 + ((now / 1000) % 1.6) / 1.6;
        ring.scale.set(s, s, s);
        (ring.material as THREE.MeshBasicMaterial).opacity = still ? 0.8 : 1 - (s - 1);
        renderer.render(scene, camera);
        // the pin's label and the north arrow follow the camera
        v.set(px, ground + 1.75, pz).project(camera);
        if (pinLabel.current) pinLabel.current.style.transform = `translate(${((v.x + 1) / 2) * el.clientWidth}px, ${((1 - v.y) / 2) * el.clientHeight}px) translate(-50%, -100%)`;
        if (north.current) north.current.style.transform = `rotate(${(angle * 180) / Math.PI}deg)`;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      setState("ok");
      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        renderer.domElement.removeEventListener("pointerdown", down);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        geo.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    });
    return () => {
      disposed = true;
      recolour.current = null;
      cleanup();
    };
  }, [at[0], at[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl" style={{ background: "radial-gradient(120% 90% at 50% 0%, #2B5E6E 0%, #0E2A33 70%)" }}>
      <div ref={box} className="absolute inset-0" role="img" aria-label={es ? "Modelo 3D del terreno alrededor de su punto, con el agua" : "3D model of the ground around your spot, with the water"} />
      {state === "ok" && (
        <span ref={pinLabel} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full bg-[#B7791F] px-2.5 py-0.5 text-[13px] font-bold text-white shadow">
          {es ? "Su foto" : "Your photo"}
        </span>
      )}
      {state === "loading" && <p className="absolute inset-0 grid place-items-center text-[15px] text-white/80">{es ? "Armando el terreno…" : "Building the ground…"}</p>}
      {(state === "nogl" || state === "fail") && (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-[15px] text-white/85">
          {es ? "El 3D no está disponible en este teléfono. El mapa de al lado muestra lo mismo." : "3D isn't available on this phone. The map beside it shows the same thing."}
        </p>
      )}
      {state === "ok" && (
        <>
          <div className="absolute left-3 top-3 flex overflow-hidden rounded-full bg-white/95 p-0.5 text-[13px] font-bold shadow" role="radiogroup" aria-label={es ? "Agua" : "Water"}>
            {(["now", "usual"] as const).map((k) => (
              <button key={k} role="radio" aria-checked={show === k} onClick={() => setShow(k)} className={`min-h-[34px] rounded-full px-3 ${show === k ? "bg-action text-white" : "text-foreground"}`}>
                {k === "now" ? (es ? "Agua ahora" : "Water now") : es ? "Lo usual" : "Usual"}
              </button>
            ))}
          </div>
          <span className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[11px] font-bold text-foreground shadow" aria-hidden>
            <span ref={north} className="flex flex-col items-center leading-none">
              <span className="text-[#C0392B]">▲</span>N
            </span>
          </span>
          <p className="absolute bottom-2 left-3 right-3 text-[12px] text-white/80">
            {es ? "Unos 4 km de lado · relieve exagerado · arrastre para girar" : "About 4 km across · relief exaggerated · drag to turn"}
          </p>
        </>
      )}
    </div>
  );
}
