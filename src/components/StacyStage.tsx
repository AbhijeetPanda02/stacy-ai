"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildStacy } from "@/three/character";
import { Director, type Mood } from "@/three/director";
import { level } from "@/lib/audio";

type Props = {
  mood: Mood;
  mic: () => AnalyserNode | undefined;
  speaker: () => AnalyserNode | undefined;
};

/** Full-screen transparent 3D layer where Stacy lives. Pointer events pass through to the UI. */
export default function StacyStage({ mood, mic, speaker }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0.25, 11);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a1030, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 5, 6);
    scene.add(key);
    const rimPink = new THREE.DirectionalLight(0xff2e88, 1.4);
    rimPink.position.set(-5, 2, -4);
    scene.add(rimPink);
    const rimTeal = new THREE.DirectionalLight(0x19e3c2, 1.1);
    rimTeal.position.set(5, -2, -3);
    scene.add(rimTeal);

    const rig = buildStacy();
    scene.add(rig.root, rig.thread, rig.fx);
    const dir = new Director(rig);
    const dirRef = dir;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __stacy: unknown }).__stacy = { rig, dir };

    // soft contact shadow under her
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    shadow.scale.set(1, 0.22, 1);
    scene.add(shadow);

    let halfW = 1, halfH = 1;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const compact = w < 1100;
      if (!new URLSearchParams(location.search).has("closeup")) camera.position.z = compact ? (w < 600 ? 17 : 14) : 11;
      if (dirRef) dirRef.compact = compact;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      halfW = halfH * camera.aspect;
    };
    // ?closeup = portrait view for checking her design
    const closeup = new URLSearchParams(location.search).has("closeup");
    if (closeup) camera.position.set(0, 0.3, 4.2);
    resize();
    window.addEventListener("resize", resize);
    if (closeup) { dir.nextWander = Infinity; dir.pos.set(0, 0.1, 0); dir.target.set(0, 0.1, 0); }
    else dir.swingIn(halfH, -halfW * 0.08);

    // pointer → normalized device coords (eyes + head follow it)
    const pointer = new THREE.Vector2(), pTarget = new THREE.Vector2();
    const onMove = (e: PointerEvent) => pTarget.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    window.addEventListener("pointermove", onMove);

    // screen point -> world point on z=0
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
    const toWorld = (sx: number, sy: number) => {
      ray.setFromCamera(new THREE.Vector2((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
      ray.ray.intersectPlane(plane, hit);
      return hit.clone();
    };
    const onVisit = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const box = document.getElementById(id)?.getBoundingClientRect();
      if (!box) return;
      const leftSide = box.left + box.width / 2 < innerWidth / 2;
      const p = toWorld(leftSide ? box.right + 70 : box.left - 70, box.top + Math.min(box.height / 2, 120));
      dir.visitPoint(p);
    };
    const onReact = (e: Event) => {
      const d = (e as CustomEvent<string>).detail;
      if (d === "wave") dir.doWave();
      else if (d === "swing") dir.swingIn(halfH, (Math.random() - 0.5) * halfW * 0.5);
      else if (d.startsWith("trick:")) dir.trick(d.slice(6) as never);
      else dir.react(d as never);
    };
    window.addEventListener("stacy:visit", onVisit);
    window.addEventListener("stacy:react", onReact);

    let raf = 0, last = performance.now(), lvl = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) { last = now; return; }
      const m = moodRef.current;
      // idle and not moving much -> 30 fps is plenty
      if (m === "idle" && now - last < 32) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pointer.lerp(pTarget, 1 - Math.pow(0.001, dt));
      const src = m === "speaking" ? speaker() : m === "listening" ? mic() : undefined;
      const target = src ? level(src) : 0;
      lvl += (target - lvl) * (target > lvl ? 0.5 : 0.15);
      dir.update(dt, m, lvl, pointer, halfW, halfH);
      shadow.position.set(rig.root.position.x, rig.root.position.y - 1.05 * rig.root.scale.x - 0.08, -0.5);
      shadow.scale.set(rig.root.scale.x * 1.2, rig.root.scale.x * 0.26, 1);
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.28 * rig.root.scale.x;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("stacy:visit", onVisit);
      window.removeEventListener("stacy:react", onReact);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [mic, speaker]);

  return <div ref={host} className="stage" aria-hidden />;
}
