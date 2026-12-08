/** Brings the rig to life: roaming, looking, gestures, expressions, web-swinging, hanging, leaping,
 *  web shooters, finger-guns and boot jets. */
import * as THREE from "three";
import { splatTexture, type Expression, type Rig } from "./character";

export type Mood = "idle" | "connecting" | "listening" | "speaking" | "working" | "error";

const damp = THREE.MathUtils.damp;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (x: number) => x * x * (3 - 2 * x);

type Arm = Rig["armR"];
type Action =
  | { kind: "enter"; t: number; anchor: THREE.Vector3; len: number }
  | { kind: "swing"; t: number; anchor: THREE.Vector3; len: number; a0: number; dur: number }
  | { kind: "hang"; t: number; anchor: THREE.Vector3; from: THREE.Vector3; hangY: number }
  | { kind: "leap"; t: number; from: THREE.Vector3; to: THREE.Vector3; dur: number };

class WebShot {
  line: THREE.Line;
  splat: THREE.Mesh;
  t = 0;
  done = false;
  private tip = new THREE.Vector3();
  constructor(private fx: THREE.Group, private from: () => THREE.Vector3, public to: THREE.Vector3, public hold: number) {
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0x141414, transparent: true, opacity: 1, toneMapped: false }));
    this.splat = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5),
      new THREE.MeshBasicMaterial({ map: splatTexture(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    this.splat.position.copy(to);
    this.splat.rotation.z = Math.random() * Math.PI;
    fx.add(this.line, this.splat);
  }
  update(dt: number) {
    this.t += dt;
    const travel = 0.2;
    const a = this.from();
    const p = Math.min(1, this.t / travel);
    this.tip.copy(a).lerp(this.to, p);
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, this.tip.x, this.tip.y, this.tip.z);
    pos.needsUpdate = true;
    this.line.geometry.computeBoundingSphere();
    const lm = this.line.material as THREE.LineBasicMaterial;
    lm.opacity = this.t < this.hold ? 1 : Math.max(0, 1 - (this.t - this.hold) / 0.3);
    const sm = this.splat.material as THREE.MeshBasicMaterial;
    if (p >= 1) {
      const k = this.t - travel;
      this.splat.scale.setScalar(Math.min(1, 0.3 + k * 6));
      sm.opacity = Math.max(0, Math.min(1, 1.4 - k / 1.6));
    }
    if (this.t > Math.max(this.hold + 0.4, travel + 2.3)) {
      this.fx.remove(this.line, this.splat);
      this.line.geometry.dispose();
      this.splat.geometry.dispose();
      this.done = true;
    }
  }
}

export class Director {
  t = 0;
  pos = new THREE.Vector3(0, 0.2, 0);
  vel = new THREE.Vector3();
  target = new THREE.Vector3(0, 0.2, 0);
  nextWander = 2;
  scale = 0.6;
  /** phone / narrow layout: stay in the upper part of the screen */
  compact = false;
  private act: Action | null = null;
  private flip = -1;
  private wave = -1;
  private gun = -1;
  private nextGun = 4;
  private aimAt: { arm: Arm; p: THREE.Vector3; until: number } | null = null;
  private visit: { at: THREE.Vector3; until: number; zipAt: number } | null = null;
  private webs: WebShot[] = [];
  private nextIdleTrick = 7;
  private blinkAt = 2;
  private blinkT = -1;
  private exprOverride: { e: Expression; until: number } | null = null;
  private seed = Math.random() * 100;
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private halfW = 3;
  private halfH = 2;

  constructor(private rig: Rig) {}

  // ------------------------------------------------------------------ public triggers
  swingIn(halfH: number, x = rand(-1, 1)) {
    this.act = { kind: "enter", t: 0, anchor: new THREE.Vector3(x, halfH + 0.6, 0), len: halfH + 0.35 };
    this.pos.set(x, halfH + 2, 0);
    this.vel.set(0, 0, 0);
  }

  visitPoint(p: THREE.Vector3, secs = 2.8) {
    this.act = null;
    const arm = p.x >= this.pos.x ? this.rig.armR : this.rig.armL;
    this.shoot(arm, p, 0.55);
    this.visit = { at: p.clone(), until: this.t + secs, zipAt: this.t + 0.22 };
  }

  react(e: Expression, secs = 1.6) { this.exprOverride = { e, until: this.t + secs }; }
  doWave() { this.wave = 0; }
  trick(kind: "swing" | "hang" | "leap" | "flip" | "shoot" | "wave") { this.startTrick(kind); }

  // ------------------------------------------------------------------ helpers
  private nozzle(arm: Arm) { return () => arm.nozzle.getWorldPosition(new THREE.Vector3()); }

  private shoot(arm: Arm, p: THREE.Vector3, hold: number) {
    this.webs.push(new WebShot(this.rig.fx, this.nozzle(arm), p.clone(), hold));
    this.aimAt = { arm, p: p.clone(), until: this.t + Math.max(0.7, hold) };
  }

  /** rotation.z that points an arm (hanging along -Y) at a world point, in body space */
  private aimZ(arm: Arm, p: THREE.Vector3) {
    this.v1.copy(p);
    this.rig.body.worldToLocal(this.v1);
    const dx = this.v1.x - arm.shoulder.position.x, dy = this.v1.y - arm.shoulder.position.y;
    return Math.atan2(dx, -dy);
  }

  private startTrick(kind: string) {
    const hw = this.halfW, hh = this.halfH;
    if (kind === "flip") { this.flip = 0; return; }
    if (kind === "wave") { this.doWave(); return; }
    if (kind === "shoot") {
      const p = new THREE.Vector3(rand(-hw * 0.9, hw * 0.9), rand(hh * 0.2, hh * 0.85), 0);
      this.shoot(p.x > this.pos.x ? this.rig.armR : this.rig.armL, p, 0.4);
      this.react("listening", 1);
      return;
    }
    if (kind === "swing") {
      const dir = this.pos.x > 0 ? -1 : 1;
      const anchor = new THREE.Vector3(this.pos.x + dir * hw * 0.32, hh + 0.2, 0);
      const len = anchor.distanceTo(this.pos);
      const a0 = Math.atan2(this.pos.x - anchor.x, anchor.y - this.pos.y);
      this.shoot(dir > 0 ? this.rig.armR : this.rig.armL, anchor, 2.0);
      this.act = { kind: "swing", t: 0, anchor, len, a0, dur: 1.7 };
      return;
    }
    if (kind === "hang") {
      const x = THREE.MathUtils.clamp(this.pos.x, -hw * 0.3, hw * 0.3);
      this.act = { kind: "hang", t: 0, anchor: new THREE.Vector3(x, hh + 0.5, 0), from: this.pos.clone(), hangY: hh * 0.22 };
      return;
    }
    if (kind === "leap") {
      const to = new THREE.Vector3((this.pos.x > 0 ? -1 : 1) * rand(hw * 0.2, hw * 0.34), rand(-hh * 0.2, hh * 0.2), 0);
      this.act = { kind: "leap", t: 0, from: this.pos.clone(), to, dur: 1.35 };
    }
  }

  // ------------------------------------------------------------------ main update
  update(dt: number, mood: Mood, level: number, pointer: THREE.Vector2, halfW: number, halfH: number) {
    const r = this.rig;
    this.halfW = halfW; this.halfH = halfH;
    this.t += dt;
    const t = this.t;
    const active = mood !== "idle" && mood !== "error";
    if (active && this.act && this.act.kind !== "enter") this.act = null; // conversation takes priority

    // ================================================= position
    let moving = 0, upside = 0, leanZ = 0, threadAttach: THREE.Object3D | null = null, anchor: THREE.Vector3 | null = null;
    const prev = this.pos.clone();
    const a = this.act;
    if (a?.kind === "enter") {
      a.t += dt;
      const drop = Math.min(1, a.t / 1.1);
      const len = a.len * (1 - Math.pow(1 - drop, 3));
      const ang = 0.55 * Math.cos(a.t * 2.6) * Math.exp(-a.t * 0.9);
      this.pos.set(a.anchor.x + Math.sin(ang) * len, a.anchor.y - Math.cos(ang) * len, 0);
      anchor = a.anchor; threadAttach = r.armR.hand;
      if (a.t > 3.2) { this.act = null; this.target.copy(this.pos); this.react("happy", 1.4); this.doWave(); }
    } else if (a?.kind === "swing") {
      a.t += dt;
      const p = Math.min(1, a.t / a.dur);
      const ang = a.a0 * Math.cos(Math.PI * smooth(p));
      this.pos.set(a.anchor.x + Math.sin(ang) * a.len, a.anchor.y - Math.cos(ang) * a.len, 0);
      anchor = a.anchor; threadAttach = a.anchor.x > prev.x ? r.armR.hand : r.armL.hand;
      leanZ = -ang * 0.6;
      if (p >= 1) {
        this.act = null; this.flip = 0; this.react("happy", 1.5);
        this.target.set(this.pos.x + Math.sign(-a.a0) * 0.6, this.pos.y + 0.5, 0);
        this.nextWander = t + 2.5;
        for (const w of this.webs) w.hold = Math.min(w.hold, w.t);
      }
    } else if (a?.kind === "hang") {
      a.t += dt;
      const T = a.t;
      if (T < 0.9) { // rise up to the web while flipping over
        const p = smooth(T / 0.9);
        this.pos.set(THREE.MathUtils.lerp(a.from.x, a.anchor.x, p), THREE.MathUtils.lerp(a.from.y, a.hangY, p), 0);
        upside = p;
      } else if (T < 5.2) { // hang and sway
        this.pos.set(a.anchor.x + Math.sin((T - 0.9) * 1.8) * 0.12, a.hangY + Math.sin(T * 2.2) * 0.03, 0);
        upside = 1;
      } else { // let go, flip back, drop
        const p = smooth(Math.min(1, (T - 5.2) / 0.8));
        upside = 1 - p;
        this.pos.set(a.anchor.x, a.hangY - p * 0.9, 0);
        if (p >= 1) { this.act = null; this.target.copy(this.pos); this.react("happy", 1.2); this.nextWander = t + 2; }
      }
      if (T > 0.3 && T < 5.4) { anchor = a.anchor; threadAttach = r.legR.ankle; }
    } else if (a?.kind === "leap") {
      a.t += dt;
      const p = Math.min(1, a.t / a.dur);
      const e = smooth(p);
      this.pos.set(THREE.MathUtils.lerp(a.from.x, a.to.x, e), THREE.MathUtils.lerp(a.from.y, a.to.y, e) + Math.sin(Math.PI * p) * 0.9, 0);
      if (p >= 1) { this.act = null; this.target.copy(this.pos); this.nextWander = t + 3; this.react("happy", 1.2); }
    } else {
      if (this.visit && t > this.visit.until) this.visit = null;
      if (this.visit) {
        if (t > this.visit.zipAt) this.target.copy(this.visit.at);
      } else if (active) {
        this.target.set(0, this.compact ? halfH * 0.14 : -halfH * 0.06, 0);
      } else if (t > this.nextWander) {
        if (this.compact) this.target.set(rand(-halfW * 0.35, halfW * 0.35), rand(-halfH * 0.02, halfH * 0.26), 0);
        else this.target.set(rand(-halfW * 0.34, halfW * 0.34), rand(-halfH * 0.32, halfH * 0.28), 0);
        this.nextWander = t + rand(4.5, 9);
      }
      const speed = this.visit ? 6 : active ? 2.4 : 1.1;
      this.pos.x = damp(this.pos.x, this.target.x, speed, dt);
      this.pos.y = damp(this.pos.y, this.target.y, speed, dt);
    }
    this.vel.copy(this.pos).sub(prev).divideScalar(Math.max(dt, 1e-4));
    moving = Math.min(1, this.vel.length() / 1.4);

    // idle tricks
    if (!active && !this.act && !this.visit && this.flip < 0 && t > this.nextIdleTrick) {
      const pool = ["swing", "hang", "leap", "flip", "shoot", "wave", "swing", "leap"];
      this.startTrick(pool[Math.floor(Math.random() * pool.length)]);
      this.nextIdleTrick = t + rand(8, 14);
    }

    const bob = a ? 0 : Math.sin(t * 1.7) * 0.07 + (mood === "speaking" ? Math.sin(t * 5.2) * 0.015 * level : 0);
    r.root.position.set(this.pos.x, this.pos.y + bob, 0);
    this.scale = damp(this.scale, this.visit ? 0.46 : 0.6, 3, dt);
    r.root.scale.setScalar(this.scale);
    r.root.rotation.z = damp(r.root.rotation.z, upside * Math.PI, 8, dt);

    // ================================================= body orientation
    const leaping = a?.kind === "leap";
    const faceUser = active || !!this.visit || moving < 0.15 || a?.kind === "hang";
    const yaw = faceUser ? pointer.x * 0.25 : THREE.MathUtils.clamp(this.vel.x * 0.4, -0.8, 0.8);
    r.body.rotation.y = damp(r.body.rotation.y, yaw, 4, dt);
    let tiltZ = THREE.MathUtils.clamp(-this.vel.x * 0.18, -0.35, 0.35) + leanZ;
    if (leaping) tiltZ = -Math.sign(this.vel.x || 1) * 1.15; // superhero flying pose
    r.body.rotation.z = damp(r.body.rotation.z, tiltZ, leaping ? 7 : 4, dt);
    let pitch = THREE.MathUtils.clamp(this.vel.y * -0.06, -0.25, 0.25) + (mood === "listening" ? 0.12 : 0);
    if (this.flip >= 0) {
      this.flip += dt;
      const p = Math.min(1, this.flip / 0.9);
      pitch += -Math.PI * 2 * smooth(p);
      r.root.position.y += Math.sin(p * Math.PI) * 0.5;
      if (p >= 1) { this.flip = -1; this.react("happy", 1.2); }
      r.body.rotation.x = pitch;
    } else {
      r.body.rotation.x = damp(r.body.rotation.x, pitch, 5, dt);
    }
    r.root.updateMatrixWorld(true);

    // ================================================= head
    const lookX = THREE.MathUtils.clamp(pointer.x * 0.9 - r.body.rotation.y, -0.7, 0.7) * (upside > 0.5 ? -1 : 1);
    const lookY = THREE.MathUtils.clamp(-pointer.y * 0.45, -0.35, 0.4) * (upside > 0.5 ? -1 : 1);
    let nod = 0, tilt = 0;
    if (mood === "speaking") { nod = Math.sin(t * 6.3) * 0.06 * (0.3 + level); tilt = Math.sin(t * 1.3) * 0.12; }
    if (mood === "listening") tilt = 0.22 + Math.sin(t * 0.9) * 0.05;
    if (mood === "working") tilt = -0.1;
    if (mood === "idle") tilt = Math.sin(t * 0.5) * 0.1;
    if (this.gun >= 0) tilt = -0.18;
    r.head.rotation.y = damp(r.head.rotation.y, mood === "working" ? 0 : lookX, 6, dt);
    r.head.rotation.x = damp(r.head.rotation.x, (mood === "working" ? 0.32 : lookY) + nod, 6, dt);
    r.head.rotation.z = damp(r.head.rotation.z, tilt, 4, dt);

    // ================================================= arms
    const A = { rz: 0.32, rx: 0.1, ez: 0, ex: -0.35, lz: -0.32, lx: 0.1, lez: 0, lex: -0.35 };
    A.rz += Math.sin(t * 1.7) * 0.06; A.lz -= Math.sin(t * 1.7 + 0.6) * 0.06;
    A.rx += moving * 0.5; A.lx += moving * 0.5; A.rz += moving * 0.4; A.lz -= moving * 0.4;
    const g = (f: number, o: number) => Math.sin(t * f + this.seed + o);

    if (mood === "speaking") {
      const e = 0.35 + level * 1.1;
      A.rz = 0.45 + e * (0.35 + 0.25 * g(1.9, 0)); A.rx = -0.55 - e * (0.4 + 0.3 * g(2.6, 1));
      A.ex = -0.9 - e * 0.35 * (1 + g(3.4, 2)); A.ez = 0.25 * g(1.3, 3);
      A.lz = -0.4 - e * (0.3 + 0.25 * g(1.6, 4)); A.lx = -0.35 - e * (0.35 + 0.3 * g(2.2, 5));
      A.lex = -0.8 - e * 0.3 * (1 + g(2.9, 6)); A.lez = -0.25 * g(1.1, 7);
      // finger-guns every few seconds while talking
      if (this.gun < 0 && t > this.nextGun) { this.gun = 0; this.nextGun = t + rand(6, 11); }
    } else if (mood === "listening") {
      A.rz = 2.55; A.rx = -0.35; A.ez = 1.25; A.ex = -0.2;
      A.lz = -0.45; A.lx = -0.25; A.lex = -0.6;
    } else if (mood === "working" || mood === "connecting") {
      const tap = Math.sin(t * 17) * 0.1;
      A.rz = 0.32; A.rx = -1.15; A.ex = -0.65 + tap; A.ez = -0.35;
      A.lz = -0.32; A.lx = -1.15; A.lex = -0.65 - tap; A.lez = 0.35;
    } else if (mood === "error") {
      A.rz = 0.12; A.lz = -0.12; A.rx = 0.05; A.lx = 0.05;
    }
    if (mood !== "speaking") this.gun = -1;

    let pointR = false, pointL = false;
    if (this.gun >= 0) {
      this.gun += dt;
      const recoil = this.gun > 0.55 && this.gun < 0.75 ? -0.35 : 0;
      A.rz = 0.25; A.rx = -1.45 + recoil; A.ex = 0; A.ez = 0;
      A.lz = -0.9; A.lx = 0.2; A.lex = -1.4; A.lez = 0.6; // other hand on hip
      pointR = true;
      if (this.gun > 0.55 && this.gun < 0.6) this.react("wink", 0.9);
      if (this.gun > 1.5) this.gun = -1;
    }
    // hold the web while swinging in / across
    if (a?.kind === "enter" || a?.kind === "swing") {
      const arm = threadAttach === r.armL.hand ? "L" : "R";
      const z = this.aimZ(arm === "R" ? r.armR : r.armL, anchor!);
      if (arm === "R") { A.rz = z; A.rx = -0.05; A.ex = 0; A.ez = 0; A.lz = -0.9 - Math.sin(t * 2.6) * 0.3; A.lx = 0.3; }
      else { A.lz = z; A.lx = -0.05; A.lex = 0; A.lez = 0; A.rz = 0.9 + Math.sin(t * 2.6) * 0.3; A.rx = 0.3; }
    }
    if (a?.kind === "hang" && upside > 0.5) { // arms dangle toward the floor, one waves
      A.rz = Math.PI - 0.35 + Math.sin(t * 2) * 0.12; A.rx = 0; A.ex = 0; A.ez = Math.sin(t * 9) * 0.4;
      A.lz = -Math.PI + 0.3 - Math.sin(t * 2 + 1) * 0.12; A.lx = 0; A.lex = 0; A.lez = 0;
    }
    if (leaping) { // one fist forward, one arm back
      A.rz = Math.PI - 0.05; A.rx = 0; A.ex = 0; A.ez = 0;
      A.lz = -0.35; A.lx = 0.35; A.lex = -0.2; A.lez = 0;
      if (this.vel.x < 0) { [A.rz, A.lz] = [0.35, -(Math.PI - 0.05)]; [A.rx, A.lx] = [0.35, 0]; }
    }
    if (this.wave >= 0) {
      this.wave += dt;
      A.rz = 2.45; A.rx = -0.2; A.ex = 0; A.ez = 0.45 + Math.sin(this.wave * 13) * 0.45;
      if (this.wave > 1.8) this.wave = -1;
    }
    // aiming the web shooter (overrides that arm)
    if (this.aimAt && t < this.aimAt.until) {
      const z = this.aimZ(this.aimAt.arm, this.aimAt.p);
      if (this.aimAt.arm === r.armR) { A.rz = z; A.rx = -0.15; A.ex = 0; A.ez = 0; pointR = false; }
      else { A.lz = z; A.lx = -0.15; A.lex = 0; A.lez = 0; pointL = false; }
    } else if (this.visit && t > this.visit.zipAt) { // point at the panel once there
      const side = Math.sign(this.visit.at.x) || 1;
      if (side > 0) { A.rz = 1.5; A.rx = -0.3; A.ex = -0.1; pointR = true; }
      else { A.lz = -1.5; A.lx = -0.3; A.lex = -0.1; pointL = true; }
    }

    const k = leaping || this.aimAt ? 16 : 9;
    const R = r.armR, L = r.armL;
    R.shoulder.rotation.z = damp(R.shoulder.rotation.z, A.rz, k, dt);
    R.shoulder.rotation.x = damp(R.shoulder.rotation.x, A.rx, k, dt);
    R.elbow.rotation.z = damp(R.elbow.rotation.z, A.ez, k, dt);
    R.elbow.rotation.x = damp(R.elbow.rotation.x, A.ex, k, dt);
    L.shoulder.rotation.z = damp(L.shoulder.rotation.z, A.lz, k, dt);
    L.shoulder.rotation.x = damp(L.shoulder.rotation.x, A.lx, k, dt);
    L.elbow.rotation.z = damp(L.elbow.rotation.z, A.lez, k, dt);
    L.elbow.rotation.x = damp(L.elbow.rotation.x, A.lex, k, dt);
    R.finger.visible = pointR;
    L.finger.visible = pointL;

    // ================================================= legs
    let lr = 0.22 + Math.sin(t * 1.7 + 0.3) * 0.12 + moving * 0.55, ll = 0.12 + Math.sin(t * 1.7 + 1.6) * 0.12 + moving * 0.4;
    let kr = 0.35 + moving * 0.5 + Math.sin(t * 1.7) * 0.1, kl = 0.55 + moving * 0.3 + Math.sin(t * 1.7 + 1) * 0.1;
    if (a?.kind === "enter" || a?.kind === "swing") { const s = Math.sin(t * 2.6) * 0.4; lr += s; ll -= s * 0.6; }
    if (a?.kind === "hang" && upside > 0.5) { lr = 0.05; ll = 0.35; kr = 0.05; kl = 0.9; } // one leg wrapped in the web
    if (leaping) { lr = 0.15; ll = 0.45; kr = 0.1; kl = 0.7; }
    r.legR.hip.rotation.x = damp(r.legR.hip.rotation.x, lr, 6, dt);
    r.legL.hip.rotation.x = damp(r.legL.hip.rotation.x, ll, 6, dt);
    r.legR.knee.rotation.x = damp(r.legR.knee.rotation.x, kr, 6, dt);
    r.legL.knee.rotation.x = damp(r.legL.knee.rotation.x, kl, 6, dt);
    r.legR.hip.rotation.z = 0.06; r.legL.hip.rotation.z = -0.06;

    // ================================================= boot jets
    const thrust = a?.kind === "hang" ? 0.15 : leaping ? 1.6 : a?.kind === "enter" || a?.kind === "swing" ? 0.35 : 0.45 + moving * 1.1;
    r.jets.forEach((j, i) => {
      const flick = 1 + Math.sin(t * 38 + i * 2) * 0.12 + Math.sin(t * 23 + i) * 0.08;
      j.scale.set(1, thrust * flick, 1);
      const [outer, inner] = j.children as THREE.Mesh[];
      (outer.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, 0.25 + thrust * 0.35);
      (inner.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.35 + thrust * 0.4);
    });

    // ================================================= web shots + swing/hang thread
    this.webs.forEach((w) => w.update(dt));
    this.webs = this.webs.filter((w) => !w.done);
    if (this.aimAt && t > this.aimAt.until) this.aimAt = null;
    if (anchor && threadAttach && !(a?.kind === "swing")) { // swing uses its own web shot line
      threadAttach.getWorldPosition(this.v2);
      const pa = r.thread.geometry.attributes.position as THREE.BufferAttribute;
      pa.setXYZ(0, anchor.x, anchor.y + 3, 0);
      pa.setXYZ(1, this.v2.x, this.v2.y, this.v2.z);
      pa.needsUpdate = true;
      r.thread.geometry.computeBoundingSphere();
      r.thread.visible = true;
    } else r.thread.visible = false;

    // ================================================= working hologram
    r.holo.visible = mood === "working" || mood === "connecting";
    if (r.holo.visible) r.holo.position.y = -0.05 + Math.sin(t * 2) * 0.02;

    // ================================================= face
    if (t > this.blinkAt && this.blinkT < 0) { this.blinkT = 0; this.blinkAt = t + rand(2, 5.5); }
    let blink = 0;
    if (this.blinkT >= 0) { this.blinkT += dt; blink = Math.sin(Math.min(1, this.blinkT / 0.16) * Math.PI); if (this.blinkT > 0.16) this.blinkT = -1; }
    let expr: Expression =
      mood === "listening" ? "listening" : mood === "working" || mood === "connecting" ? "thinking" :
      mood === "error" ? "sad" : mood === "speaking" ? (level > 0.55 ? "happy" : "neutral") : "neutral";
    if (a?.kind === "swing" || leaping) expr = "happy";
    if (a?.kind === "hang" && upside > 0.5) expr = Math.sin(t * 0.8) > 0.6 ? "wink" : "happy";
    if (this.exprOverride) { if (t < this.exprOverride.until) expr = this.exprOverride.e; else this.exprOverride = null; }
    if (this.wave >= 0) expr = "happy";
    const mouth = mood === "speaking" ? Math.min(1, level * 1.6) : 0;
    const flipX = upside > 0.5 ? -1 : 1;
    r.face.draw(expr, blink, mouth, THREE.MathUtils.clamp(pointer.x * 22, -26, 26) * flipX, THREE.MathUtils.clamp(-pointer.y * 14, -16, 16) * flipX, t);
  }
}
