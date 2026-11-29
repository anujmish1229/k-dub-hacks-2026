// The week in 3D: the whole refuge as real ground (Copernicus GLO-30, relief exaggerated), the water the latest
// radar pass saw, each job as a pin and each crew's day as a route from their base through their jobs in order.
// It shows what a list can't: which jobs sit out on the water (boat only), which are on the higher, drier ground,
// and how far apart a day's stops are. Pick a day to see that day's routes. three.js loads only here.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { figures, passes } from "../data";
import { pixels } from "../lib/frames";
import { dataUrl } from "../lib/site";
import { TEMPLATES, tr, type Lang, type PlanResult } from "./model";
import type { Board, Job } from "./types";
import { fmtDay, L } from "./ui";

type Meta = { width: number; height: number; bounds: [number, number, number, number]; cellDeg: number; elevationScale: number };
let gridP: Promise<{ meta: Meta; elev: Float32Array; water: Uint8ClampedArray | null } | null> | null = null;
function loadGrid() {
  gridP ??= (async () => {
    const meta: Meta = await (await fetch(dataUrl("model/meta.json?v=full-22m"))).json();
    const buf: ArrayBuffer = await fetch(dataUrl("model/elevation.bin?v=full-22m")).then((r) => r.arrayBuffer());
    const raw = new Uint16Array(buf);
    const elev = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) elev[i] = raw[i] * meta.elevationScale;
    const pass = passes[passes.length - 1];
    const url = pass ? figures(pass).overlay : null;
    const px = url ? await pixels(url).catch(() => null) : null;
    return { meta, elev, water: px && px.w === meta.width ? px.data : null };
  })().catch(() => null);
  return gridP;
}

const STEP = 4; // every 4th cell: about 90 m, plenty for a whole-refuge view
const SIZE = 16; // world units across (east-west)
const EXAG = 10;

type Stop = { job: Job; crewId: string; date: string; order: number; proposed: boolean };

export default function Week3D({ lang, board, plan, days }: { lang: Lang; board: Board; plan: PlanResult | null; days: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const [day, setDay] = useState<string | "all">("all");
  const [state, setState] = useState<"loading" | "ok" | "nogl" | "fail">("loading");

  const stops: Stop[] = useMemo(() => {
    const byId = new Map(board.jobs.map((j) => [j.id, j]));
    const list: Stop[] = plan
      ? [
          ...plan.items.map((it) => ({ job: byId.get(it.jobId)!, crewId: it.crewId, date: it.date, order: it.order, proposed: true })),
          ...board.jobs.filter((j) => j.status === "in_progress" && j.crewId && j.date).map((j) => ({ job: j, crewId: j.crewId!, date: j.date!, order: -1, proposed: false })),
        ]
      : board.jobs
          .filter((j) => j.crewId && j.date && days.includes(j.date) && ["offered", "scheduled", "in_progress"].includes(j.status))
          .map((j) => ({ job: j, crewId: j.crewId!, date: j.date!, order: j.startHour ?? 0, proposed: false }));
    return list.filter((s) => day === "all" || s.date === day);
  }, [board.jobs, plan, day, days]);

  // jobs nobody has yet, drawn as hollow pins so the picture shows what's still waiting
  const waiting = board.jobs.filter((j) => j.status === "open" || j.status === "draft");
  const pins = [...stops.map((s) => ({ job: s.job, kind: s.proposed ? "proposed" : s.job.status === "in_progress" ? "field" : "planned" })), ...(day === "all" ? waiting.map((j) => ({ job: j, kind: "waiting" })) : [])];
  const key = pins.map((p) => `${p.job.id}${p.kind}`).join("|") + stops.map((s) => `${s.crewId}${s.date}${s.order}`).join("|");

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
      const { meta, elev, water } = G;
      const [w, s, e, n] = meta.bounds;
      const NX = Math.floor(meta.width / STEP), NY = Math.floor(meta.height / STEP);
      const depth = (SIZE * NY) / NX;
      const mPerCell = meta.cellDeg * 111320 * Math.cos((10.88 * Math.PI) / 180) * STEP;
      const unit = SIZE / (NX * mPerCell);
      let lo = Infinity;
      for (let i = 0; i < elev.length; i += STEP) lo = Math.min(lo, elev[i]);
      const geo = new THREE.PlaneGeometry(SIZE, depth, NX - 1, NY - 1);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(NX * NY * 3);
      const hAt = (cx: number, cy: number) => (elev[Math.min(meta.height - 1, Math.max(0, cy)) * meta.width + Math.min(meta.width - 1, Math.max(0, cx))] - lo) * unit * EXAG;
      for (let y = 0; y < NY; y++)
        for (let x = 0; x < NX; x++) {
          const cx = x * STEP, cy = y * STEP, i = cy * meta.width + cx, v = y * NX + x;
          pos.setY(v, hAt(cx, cy));
          const t = Math.min(1, (elev[i] - lo) / 12);
          let c = [0.36 + 0.22 * t, 0.47 + 0.1 * t, 0.27 + 0.12 * t];
          if (water && water[i * 4 + 3] > 0) c = water[i * 4] > 100 ? [0.5, 0.69, 1] : [0.18, 0.54, 0.84];
          colors.set(c, v * 3);
        }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(SIZE, 0.3, depth), new THREE.MeshStandardMaterial({ color: 0x5b4a36, roughness: 1 }));
      skirt.position.y = -0.15;
      scene.add(skirt);
      scene.add(new THREE.HemisphereLight(0xdfefff, 0x3b3226, 1.05));
      const sun = new THREE.DirectionalLight(0xffffff, 1.5);
      sun.position.set(-6, 9, 4);
      scene.add(sun);

      const toWorld = ([lon, lat]: [number, number]) => {
        const cx = Math.round(((lon - w) / (e - w)) * meta.width), cy = Math.round(((n - lat) / (n - s)) * meta.height);
        return new THREE.Vector3(((lon - w) / (e - w) - 0.5) * SIZE, hAt(cx, cy), ((n - lat) / (n - s) - 0.5) * depth);
      };
      const tops: THREE.Vector3[] = [];
      const COLOR = { planned: 0x15201b, field: 0x1e5b45, proposed: 0xf2b544, waiting: 0xffffff } as const;
      for (const p of pins) {
        const at = toWorld(p.job.at);
        const g = new THREE.Group();
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
        stick.position.y = 0.45;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 20, 14),
          p.kind === "waiting" ? new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }) : new THREE.MeshStandardMaterial({ color: COLOR[p.kind as keyof typeof COLOR], emissive: 0x111111 }),
        );
        head.position.y = 0.95;
        g.add(stick, head);
        g.position.copy(at);
        scene.add(g);
        tops.push(at.clone().add(new THREE.Vector3(0, 1.15, 0)));
      }
      // each crew's day: base, then the stops in order, then back; lifted a little so it reads over the water
      const groups = new Map<string, Stop[]>();
      for (const st of stops) groups.set(`${st.crewId}|${st.date}`, [...(groups.get(`${st.crewId}|${st.date}`) ?? []), st]);
      for (const [k, list] of groups) {
        const crew = board.crews.find((c) => c.id === k.split("|")[0]);
        if (!crew) continue;
        // the route follows the ground: each leg sampled every ~200 m and lifted just above it
        const stopsLL = [crew.baseAt, ...list.sort((a, b) => a.order - b.order).map((x) => x.job.at), crew.baseAt] as [number, number][];
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < stopsLL.length - 1; i++) {
          const [a, b2] = [stopsLL[i], stopsLL[i + 1]];
          const n = Math.max(2, Math.round(Math.hypot(a[0] - b2[0], a[1] - b2[1]) / 0.002));
          for (let k = 0; k < n; k++) pts.push(toWorld([a[0] + ((b2[0] - a[0]) * k) / n, a[1] + ((b2[1] - a[1]) * k) / n]).add(new THREE.Vector3(0, 0.1, 0)));
        }
        pts.push(toWorld(stopsLL[stopsLL.length - 1]).add(new THREE.Vector3(0, 0.1, 0)));
        const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.1);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(2000, pts.length * 3), 0.03, 6), new THREE.MeshBasicMaterial({ color: list.some((x) => x.proposed) ? 0xf2b544 : 0xffffff, transparent: true, opacity: 0.9 }));
        scene.add(tube);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshStandardMaterial({ color: 0xffffff }));
        base.position.copy(toWorld(crew.baseAt).add(new THREE.Vector3(0, 0.1, 0)));
        scene.add(base);
      }

      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      el.appendChild(renderer.domElement);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "pan-y";
      const resize = () => {
        renderer.setSize(el.clientWidth, el.clientHeight);
        camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let angle = 0.5, drag: number | null = null, idleUntil = 0, raf = 0, last = performance.now();
      const down = (ev: PointerEvent) => ((drag = ev.clientX), (idleUntil = Infinity));
      const move = (ev: PointerEvent) => {
        if (drag === null) return;
        angle -= (ev.clientX - drag) * 0.008;
        drag = ev.clientX;
      };
      const up = () => ((drag = null), (idleUntil = performance.now() + 3000));
      renderer.domElement.addEventListener("pointerdown", down);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      const v = new THREE.Vector3();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!still && drag === null && now > idleUntil) angle += dt * 0.06;
        camera.position.set(Math.sin(angle) * 17.5, 12.5, Math.cos(angle) * 17.5);
        camera.lookAt(0, -0.6, 0);
        renderer.render(scene, camera);
        tops.forEach((t, i) => {
          const lab = labels.current[i];
          if (!lab) return;
          v.copy(t).project(camera);
          lab.style.transform = `translate(${((v.x + 1) / 2) * el.clientWidth}px, ${((1 - v.y) / 2) * el.clientHeight}px) translate(-50%, -100%)`;
          lab.style.opacity = v.z < 1 ? "1" : "0";
        });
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
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    });
    return () => {
      disposed = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt when the pins or routes change
  }, [key]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={L(lang, "Día", "Day")}>
        {(["all", ...days] as const).map((d) => (
          <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)} className={`min-h-[36px] rounded-full px-3.5 text-[14px] font-bold capitalize ${day === d ? "bg-foreground text-white" : "border border-border-strong"}`}>
            {d === "all" ? L(lang, "Toda la semana", "All week") : fmtDay(lang, d, { weekday: "short", day: "numeric" })}
          </button>
        ))}
      </div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl" style={{ background: "#173C46" }}>
        <div ref={box} className="absolute inset-0" role="img" aria-label={L(lang, "El refugio en 3D con los trabajos y las rutas del personal", "The refuge in 3D with the jobs and the crew's routes")} />
        {state === "ok" &&
          pins.map((p, i) => (
            <span key={`${p.job.id}${p.kind}`} ref={(r) => void (labels.current[i] = r)} className={`pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-bold shadow ${p.kind === "waiting" ? "bg-white/80 text-foreground" : p.kind === "proposed" ? "bg-[#F2B544] text-foreground" : p.kind === "field" ? "bg-action text-white" : "bg-foreground text-white"}`}>
              {p.job.code} {tr(lang, TEMPLATES[p.job.type].name).split(" ")[0]}
            </span>
          ))}
        {state === "loading" && <p className="absolute inset-0 grid place-items-center text-white/80">{L(lang, "Armando el terreno…", "Building the ground…")}</p>}
        {(state === "nogl" || state === "fail") && <p className="absolute inset-0 grid place-items-center px-6 text-center text-white/85">{L(lang, "El 3D no está disponible en este navegador. El calendario muestra lo mismo.", "3D isn't available in this browser. The calendar shows the same thing.")}</p>}
        <p className="absolute bottom-2 left-3 right-3 text-[12px] text-white/85">
          {L(lang, "Unos 17 km de lado, relieve exagerado 10 veces. Azul: el agua del último paso del radar. Cubos: la base de cada persona. Arrastre para girar.", "About 17 km across, relief exaggerated 10 times. Blue: the water on the latest radar pass. Cubes: each person's base. Drag to turn.")}
        </p>
      </div>
      <div className="flex flex-wrap gap-4 text-[13px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-foreground" /> {L(lang, "Programado u ofrecido", "Scheduled or offered")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-action" /> {L(lang, "En el campo", "In the field")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-[#F2B544]" /> {L(lang, "Propuesto por el plan", "Proposed by the plan")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full border border-foreground bg-white" /> {L(lang, "Esperando persona", "Waiting for someone")}
        </span>
      </div>
    </div>
  );
}
