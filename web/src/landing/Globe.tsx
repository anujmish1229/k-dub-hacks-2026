// The footer's globe: the continents as dots (sampled from a NASA land mask, public/globe-land.json), every wetland
// Town Lens watches as a blue point, and Caño Negro with a ring that keeps widening, like a radar pass. It turns
// slowly toward Costa Rica, can be dragged, pauses off screen, and holds still with reduced motion.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SITES } from "../lib/site";

const PAPER = 0xf5f2ea;
const WATER = 0x5da0e6;

function toXYZ(lat: number, lon: number, r = 1) {
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}

export default function Globe({ className = "", label }: { className?: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0, 5.3);
    const globe = new THREE.Group();
    scene.add(globe);

    // the dark body hides the dots on the far side
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(0.985, 64, 48), new THREE.MeshBasicMaterial({ color: 0x1c2a24 })));
    // a thin rim around it
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.006, 128), new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0.25 }));
    scene.add(rim);

    // round dots: a small canvas texture
    const dot = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(16, 16, 14, 0, Math.PI * 2);
      g.fill();
      return new THREE.CanvasTexture(c);
    })();

    fetch("/globe-land.json")
      .then((r) => r.json() as Promise<number[]>)
      .then((flat) => {
        if (!alive) return;
        const pos = new Float32Array((flat.length / 2) * 3);
        for (let i = 0; i < flat.length; i += 2) {
          const v = toXYZ(flat[i] / 10, flat[i + 1] / 10);
          pos.set([v.x, v.y, v.z], (i / 2) * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        globe.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: PAPER, size: 0.022, map: dot, transparent: true, opacity: 0.72, alphaTest: 0.3, depthWrite: false })));
      })
      .catch(() => {});

    // the watched wetlands
    const flagship = SITES.find((s) => s.flagship) ?? SITES[0];
    const sitePos = SITES.map((s) => toXYZ(s.center[1], s.center[0], 1.004));
    const sg = new THREE.BufferGeometry().setFromPoints(sitePos);
    globe.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: WATER, size: 0.06, map: dot, transparent: true, alphaTest: 0.3 })));
    // Caño Negro: a ring that widens and fades, over and over
    const home = toXYZ(flagship.center[1], flagship.center[0], 1.006);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: WATER, transparent: true, side: THREE.DoubleSide }));
    ring.position.copy(home);
    ring.lookAt(home.clone().multiplyScalar(2));
    globe.add(ring);
    // arcs from Caño Negro to the other wetlands: the method travels
    const arcMat = new THREE.LineBasicMaterial({ color: WATER, transparent: true, opacity: 0.35 });
    for (const p of sitePos) {
      if (p.distanceTo(home) < 0.02) continue;
      const mid = home.clone().add(p).multiplyScalar(0.5);
      mid.setLength(1 + home.distanceTo(p) * 0.35);
      const curve = new THREE.QuadraticBezierCurve3(home, mid, p);
      globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)), arcMat));
    }

    // face Costa Rica, tipped so it sits a little above the middle
    const [lon0, lat0] = flagship.center;
    let yaw = (-(lon0 + 90) * Math.PI) / 180 - 0.5;
    const pitch = (lat0 * Math.PI) / 180 * 0.9;
    globe.rotation.order = "XYZ";

    const size = () => {
      const w = el.clientWidth;
      renderer.setSize(w, w, false);
      // the canvas follows its box, never the other way round
      renderer.domElement.style.width = renderer.domElement.style.height = "100%";
      camera.aspect = 1;
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    // drag to turn it
    let drag: number | null = null;
    let spin = still ? 0 : 0.0016;
    const down = (e: PointerEvent) => {
      drag = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (drag === null) return;
      yaw += (e.clientX - drag) * 0.008;
      drag = e.clientX;
      if (still) draw(0);
    };
    const up = () => (drag = null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !still) frame = requestAnimationFrame(tick);
    });
    io.observe(el);

    const draw = (t: number) => {
      globe.rotation.set(pitch, yaw, 0);
      const k = still ? 0.5 : (t / 2200) % 1;
      const s = 0.02 + k * 0.09;
      ring.scale.setScalar(s);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      renderer.render(scene, camera);
    };
    let frame = 0;
    const tick = (t: number) => {
      if (!alive || !visible) return;
      if (drag === null) yaw += spin;
      // ease the spin back after a drag
      spin = still ? 0 : 0.0016;
      draw(t);
      frame = requestAnimationFrame(tick);
    };
    if (still) draw(0);
    else frame = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return <div ref={host} className={`aspect-square cursor-grab touch-pan-y select-none active:cursor-grabbing ${className}`} role="img" aria-label={label} />;
}
