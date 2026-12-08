/**
 * Stacy — personal fan-style 3D figure (procedural, modelled from scratch; for private use only).
 * Hooded hero look: white hood with pink web lining, white mask with pink-rimmed lenses,
 * white upper suit, black torso & legs, teal ballet shoes, white web line.
 */
import * as THREE from "three";

export const COL = { white: 0xf6f4f7, black: 0x15151b, pink: 0xff2e88, teal: 0x1fd6c0 };

export type Expression = "neutral" | "happy" | "surprised" | "thinking" | "listening" | "sad" | "wink";

// ------------------------------------------------------------------ materials
const gradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 185, 185, 185, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const toon = (color: number, map?: THREE.Texture) => new THREE.MeshToonMaterial({ color, gradientMap: gradient, map });
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x0a0a0e, side: THREE.BackSide });

function outlined(geo: THREE.BufferGeometry, mat: THREE.Material, k = 1.06) {
  const m = new THREE.Mesh(geo, mat);
  const o = new THREE.Mesh(geo, OUTLINE);
  o.scale.setScalar(k);
  m.add(o);
  return m;
}

function limb(r: number, len: number, mat: THREE.Material, k = 1.13) {
  const g = new THREE.CapsuleGeometry(r, len, 6, 14);
  g.translate(0, -(len / 2 + r), 0);
  return outlined(g, mat, k);
}

function canvasTex(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** spider-web lines radiating from (cx, cy) */
function web(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, spokes: number, rings: number, col: string, lw: number) {
  g.strokeStyle = col; g.lineWidth = lw;
  const ang = (i: number) => (i / spokes) * Math.PI * 2;
  for (let i = 0; i < spokes; i++) {
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ang(i)) * R, cy + Math.sin(ang(i)) * R); g.stroke();
  }
  for (let k = 1; k <= rings; k++) {
    const r = (k / rings) * R;
    g.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a0 = ang(i), a1 = ang(i + 1);
      const x0 = cx + Math.cos(a0) * r, y0 = cy + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
      const mx = cx + Math.cos((a0 + a1) / 2) * r * 0.86, my = cy + Math.sin((a0 + a1) / 2) * r * 0.86;
      if (i === 0) g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1);
    }
    g.stroke();
  }
}

// ------------------------------------------------------------------ mask face (lens eyes)
export class FaceScreen {
  canvas = document.createElement("canvas");
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  private key = "";

  constructor() {
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** mouth (0..1) = speaking energy: lenses bounce a little as she talks (the mask has no mouth) */
  draw(expr: Expression, blink: number, mouth: number, lookX: number, lookY: number, t: number) {
    const key = `${expr}|${blink.toFixed(2)}|${mouth.toFixed(2)}|${lookX.toFixed(0)}|${lookY.toFixed(0)}|${expr === "thinking" ? Math.floor(t * 3) : 0}`;
    if (key === this.key) return;
    this.key = key;
    const c = this.ctx, W = 1024, H = 512;
    c.fillStyle = "#f6f4f7";
    c.fillRect(0, 0, W, H);
    // soft seam lines of the mask
    c.strokeStyle = "rgba(20,20,30,0.08)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(W * 0.25, H * 0.12); c.lineTo(W * 0.25, H * 0.32); c.stroke();

    const cx = W * 0.25 + lookX * 0.35, cy = H * 0.53 + lookY * 0.35;
    const gap = 96;
    const talk = mouth * 0.18;

    for (const side of [-1, 1] as const) {
      const ex = cx + side * gap;
      const open = Math.max(0.12, 1 - blink);
      // shape parameters
      let w = 80, h = 62, outerLift = 24, innerDrop = 8, bottomCurve = 0.55;
      if (expr === "surprised") { w = 76; h = 80; outerLift = 10; innerDrop = 0; bottomCurve = 1; }
      if (expr === "listening") { h = 70; outerLift = 20; }
      if (expr === "happy" || (expr === "wink" && side === 1)) { h = 42; bottomCurve = -0.55; outerLift = 12; innerDrop = 2; }
      if (expr === "sad") { outerLift = -8; innerDrop = -18; h = 52; }
      if (expr === "thinking" && side === -1) { h = 34; }
      h = h * open * (1 - talk + Math.sin(t * 14) * talk * 0.5);

      // almond lens: outer corner raised, inner corner lower
      const ox = ex + side * w, oy = cy - outerLift;   // outer corner
      const ix = ex - side * w * 0.85, iy = cy + innerDrop; // inner corner
      const lens = new Path2D();
      lens.moveTo(ix, iy);
      lens.bezierCurveTo(ex - side * w * 0.6, cy - h * 1.5, ex + side * w * 0.45, cy - h * 1.55 - outerLift * 0.3, ox, oy); // top edge
      lens.bezierCurveTo(ex + side * w * 0.8, cy + h * bottomCurve * 1.2, ex - side * w * 0.2, cy + h * bottomCurve * 1.45, ix, iy); // bottom edge
      lens.closePath();
      c.save();
      // stitched dotted outline just outside the rim
      c.save();
      c.translate(ex, cy); c.scale(1.16, 1.22); c.translate(-ex, -cy);
      c.setLineDash([1, 10]); c.lineCap = "round"; c.strokeStyle = "#ff5aa5"; c.lineWidth = 5;
      c.stroke(lens);
      c.restore();
      c.setLineDash([]);
      // lens: white with soft lavender shading + a reflection
      c.fillStyle = "#ffffff";
      c.fill(lens);
      c.save();
      c.clip(lens);
      const g = c.createLinearGradient(ex, cy - h * 1.2, ex, cy + h);
      g.addColorStop(0, "#dcd6e6"); g.addColorStop(0.55, "#fbfaff"); g.addColorStop(1, "#ffffff");
      c.fillStyle = g; c.fillRect(ex - 120, cy - 120, 240, 240);
      c.fillStyle = "rgba(255,255,255,0.95)";
      c.beginPath(); c.ellipse(ex - side * 22, cy - h * 0.55, 18, 7, side * -0.45, 0, Math.PI * 2); c.fill();
      c.restore();
      // thick pink rim
      c.lineJoin = "round";
      c.strokeStyle = "#ff2e88"; c.lineWidth = 16; c.stroke(lens);
      c.strokeStyle = "#b80f62"; c.lineWidth = 4; c.stroke(lens);
      c.restore();
    }
    if (expr === "thinking") {
      c.fillStyle = "#ff2e88";
      for (let i = 0; i < 3; i++) {
        c.globalAlpha = Math.floor(t * 3) % 3 === i ? 1 : 0.3;
        c.beginPath(); c.arc(W * 0.25 + 150 + i * 22, H * 0.25 - i * 14, 7 + i * 2, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    }
    this.texture.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ hood geometry (drapes + soft peak)
function hoodGeometry(open: number) {
  const g = new THREE.SphereGeometry(0.5, 64, 48, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.93);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const tipDir = new THREE.Vector3(0, 0.55, -0.84).normalize();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    n.copy(v).normalize();
    const w = Math.pow(Math.max(0, n.dot(tipDir)), 6);
    v.addScaledVector(tipDir, w * 0.3);
    const phi = Math.atan2(v.z, v.x);
    v.multiplyScalar(1 + 0.016 * Math.sin(phi * 9 + v.y * 4));
    if (v.y < -0.12) {
      const d = -v.y - 0.12;
      v.x *= 1 + d * 1.4; v.z *= 1 + d * 1.0; v.y -= d * 0.5;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function ribbon(width: number, len: number, segs: number, mat: THREE.Material) {
  const g = new THREE.PlaneGeometry(width, len, 1, segs);
  g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, mat);
  m.userData.base = Float32Array.from(g.attributes.position.array as Float32Array);
  m.userData.len = len;
  return m;
}

// ------------------------------------------------------------------ the rig
export type Rig = ReturnType<typeof buildStacy>;

export function buildStacy() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // suit textures: torso = white chest/shoulders, black body; sides with pink web
  const torsoTex = canvasTex(512, 256, (g) => {
    g.fillStyle = "#15151b"; g.fillRect(0, 0, 512, 256);
    g.fillStyle = "#f6f4f7"; g.fillRect(0, 0, 512, 70);
    // white curved yoke on the front
    g.beginPath(); g.moveTo(40, 0); g.quadraticCurveTo(128, 150, 216, 0); g.fill();
    // back yoke
    g.beginPath(); g.moveTo(296, 0); g.quadraticCurveTo(384, 120, 472, 0); g.fill();
    // pink web on the sides (under the arms)
    g.save(); g.beginPath(); g.rect(0, 60, 40, 140); g.rect(216, 60, 80, 140); g.rect(472, 60, 40, 140); g.clip();
    g.fillStyle = "#ff2e88"; g.fillRect(0, 60, 512, 140);
    web(g, 256, 130, 90, 10, 4, "#8a0f4a", 3); web(g, 0, 130, 60, 8, 3, "#8a0f4a", 3); web(g, 512, 130, 60, 8, 3, "#8a0f4a", 3);
    g.restore();
  });
  const armTex = canvasTex(256, 256, (g) => {
    g.fillStyle = "#f6f4f7"; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#ff2e88"; g.fillRect(150, 0, 60, 256); // pink web strip on the inner arm
    web(g, 180, 128, 70, 8, 3, "#8a0f4a", 3);
  });
  const hoodLining = canvasTex(1024, 512, (g) => {
    g.fillStyle = "#ff2e88"; g.fillRect(0, 0, 1024, 512);
    for (let x = 0; x < 1024; x += 170) for (let y = 0; y < 512; y += 170) web(g, x + 85, y + 85, 110, 10, 4, "#a10f55", 4);
  });

  // --- torso
  const torso = new THREE.Group();
  body.add(torso);
  const chest = outlined(new THREE.CapsuleGeometry(0.16, 0.3, 8, 22), toon(0xffffff, torsoTex), 1.07);
  chest.scale.set(1.0, 1, 0.82);
  torso.add(chest);
  const shorts = outlined(new THREE.CapsuleGeometry(0.166, 0.07, 8, 22), toon(COL.black), 1.05);
  shorts.position.y = -0.2;
  shorts.scale.set(1.02, 1, 0.84);
  torso.add(shorts);
  // (kept for the animator; hidden in this look)
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.001), new THREE.MeshBasicMaterial());
  const coreHalo = new THREE.Mesh(new THREE.CircleGeometry(0.001), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
  core.visible = coreHalo.visible = false;
  torso.add(core, coreHalo);

  // --- head
  const head = new THREE.Group();
  head.position.y = 0.33;
  body.add(head);
  const neck = outlined(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 16), toon(COL.white), 1.1);
  neck.position.y = 0.02;
  head.add(neck);
  const skull = new THREE.Group();
  skull.position.y = 0.36;
  skull.scale.setScalar(0.92);
  head.add(skull);

  const face = new FaceScreen();
  const faceMesh = new THREE.Mesh(new THREE.SphereGeometry(0.43, 48, 32), toon(0xffffff, face.texture));
  faceMesh.scale.set(1, 1.02, 0.97);
  skull.add(faceMesh);

  const open = 1.02;
  const hg = hoodGeometry(open);
  const hood = new THREE.Group();
  const hoodOut = new THREE.Mesh(hg, toon(COL.white));
  const hoodIn = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ map: hoodLining, side: THREE.BackSide, toneMapped: false }));
  hoodIn.scale.setScalar(0.993);
  const hoodLine = new THREE.Mesh(hg, OUTLINE);
  hoodLine.scale.setScalar(1.03);
  hood.add(hoodOut, hoodIn, hoodLine);
  hood.scale.set(1.07, 1.03, 1.05);
  skull.add(hood);
  // pink rolled edge along the opening
  const pos = hg.attributes.position as THREE.BufferAttribute;
  const cols = 64 + 1, rows = 48 + 1;
  const edge = (col: number) => {
    const pts: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, r * cols + col).multiplyScalar(1.008));
    return pts;
  };
  const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...edge(0), ...edge(cols - 1).reverse()]), 160, 0.018, 8, false),
    toon(COL.pink));
  rim.scale.copy(hood.scale);
  skull.add(rim);

  // hidden extras the animator expects
  const pods: THREE.Mesh[] = [];
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.001), new THREE.MeshBasicMaterial());
  tip.visible = false;
  const antenna = new THREE.Group();
  antenna.add(tip);
  skull.add(antenna);
  const scarfTails: THREE.Mesh[] = [];
  const strings: THREE.Mesh[] = [];
  void ribbon;

  // --- arms (white with pink inner web, white gloves)
  const mkArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.2, 0.2, 0);
    const upper = limb(0.052, 0.19, toon(0xffffff, armTex));
    upper.rotation.y = sx > 0 ? Math.PI : 0;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    const fore = limb(0.048, 0.17, toon(0xffffff, armTex));
    fore.rotation.y = sx > 0 ? Math.PI : 0;
    elbow.add(fore);
    const hand = outlined(new THREE.SphereGeometry(0.064, 20, 14), toon(COL.white), 1.12);
    hand.position.y = -0.3;
    hand.scale.set(1, 1.12, 0.82);
    elbow.add(hand);
    const palm = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), toon(COL.pink));
    palm.position.set(-sx * 0.002, -0.3, 0.054);
    elbow.add(palm);
    const thumb = outlined(new THREE.CapsuleGeometry(0.019, 0.03, 4, 8), toon(COL.white), 1.15);
    thumb.position.set(-sx * 0.05, -0.28, 0.03);
    thumb.rotation.z = sx * 0.7;
    elbow.add(thumb);
    // pointing finger (shown for finger-guns / pointing)
    const finger = outlined(new THREE.CapsuleGeometry(0.018, 0.07, 4, 8), toon(COL.white), 1.15);
    finger.position.set(0, -0.38, 0.01);
    finger.visible = false;
    elbow.add(finger);
    // web shooter on the wrist: black band, teal housing, pink nozzle light
    const shooter = new THREE.Group();
    shooter.position.y = -0.2;
    const band = outlined(new THREE.CylinderGeometry(0.06, 0.06, 0.055, 20), toon(COL.black), 1.1);
    const housing = outlined(new THREE.BoxGeometry(0.07, 0.05, 0.05), toon(COL.teal), 1.1);
    housing.position.set(0, 0, 0.055);
    const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: COL.pink, toneMapped: false }));
    nozzle.position.set(0, -0.03, 0.07);
    shooter.add(band, housing, nozzle);
    elbow.add(shooter);
    body.add(shoulder);
    return { shoulder, elbow, hand, finger, nozzle };
  };
  const armR = mkArm(1), armL = mkArm(-1);

  // --- legs (black, teal ballet shoes with ankle straps)
  const jets: THREE.Group[] = [];
  const mkLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.085, -0.3, 0);
    hip.add(limb(0.064, 0.17, toon(COL.black)));
    const knee = new THREE.Group();
    knee.position.y = -0.3;
    hip.add(knee);
    knee.add(limb(0.056, 0.15, toon(COL.black)));
    const shoe = outlined(new THREE.CapsuleGeometry(0.062, 0.1, 6, 16), toon(COL.teal), 1.1);
    shoe.rotation.x = Math.PI / 2 - 0.45;
    shoe.position.set(0, -0.32, 0.03);
    shoe.scale.set(1, 1, 0.85);
    knee.add(shoe);
    for (let i = 0; i < 2; i++) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 8, 24), toon(COL.teal));
      strap.rotation.x = Math.PI / 2 + (i ? 0.35 : -0.35);
      strap.position.y = -0.2 - i * 0.04;
      knee.add(strap);
    }
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.063, 0.1, 4, 12), toon(COL.white));
    sole.rotation.x = Math.PI / 2 - 0.45;
    sole.position.set(0, -0.345, 0.02);
    sole.scale.set(0.95, 1, 0.35);
    knee.add(sole);
    // jet: teal outer flame + hot inner core + glow ring under the sole
    const jet = new THREE.Group();
    jet.position.set(0, -0.4, 0.0);
    // cone with its wide end at y=0 and the tip pointing down
    const flameGeo = new THREE.ConeGeometry(0.05, 0.34, 18, 1, true);
    flameGeo.rotateX(Math.PI);
    flameGeo.translate(0, -0.17, 0);
    const outer = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: COL.teal, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const inner = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    inner.scale.set(0.45, 0.6, 0.45);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 8, 24), new THREE.MeshBasicMaterial({ color: COL.teal, toneMapped: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.035;
    jet.add(outer, inner, ring);
    knee.add(jet);
    jets.push(jet);
    body.add(hip);
    return { hip, knee, ankle: shoe };
  };
  const legR = mkLeg(1), legL = mkLeg(-1);

  // --- hologram pad (while "working")
  const holo = new THREE.Group();
  const padM = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.36),
    new THREE.MeshBasicMaterial({ color: COL.teal, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  const padEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.6, 0.36)),
    new THREE.LineBasicMaterial({ color: COL.teal, transparent: true, opacity: 0.9, toneMapped: false }));
  holo.add(padM, padEdge);
  for (let i = 0; i < 4; i++) {
    const wdt = 0.18 + ((i * 37) % 5) * 0.06;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(wdt, 0.024),
      new THREE.MeshBasicMaterial({ color: i % 2 ? COL.pink : COL.teal, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }));
    bar.position.set(-0.26 + wdt / 2 + 0.02, 0.11 - i * 0.072, 0.001);
    holo.add(bar);
  }
  holo.position.set(0, -0.05, 0.62);
  holo.rotation.x = -0.55;
  holo.visible = false;
  body.add(holo);

  // --- white web line
  const thread = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0x141414, toneMapped: false }));
  thread.visible = false;

  // world-space effects layer (web shots, splats)
  const fx = new THREE.Group();

  return { root, body, torso, head, skull, face, core, coreHalo, pods, tip, antenna, armR, armL, legR, legL, jets, holo, thread, scarfTails, strings, fx };
}

/** a little spider-web splat texture (white) */
export const splatTexture = (() => {
  let tex: THREE.CanvasTexture | null = null;
  return () => {
    if (tex) return tex;
    tex = canvasTex(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      g.shadowColor = "#FF2E63"; g.shadowBlur = 0;
      web(g, 128, 128, 118, 9, 4, "rgba(20,20,20,0.95)", 3.5);
      g.fillStyle = "#141414"; g.beginPath(); g.arc(128, 128, 10, 0, Math.PI * 2); g.fill();
    });
    return tex;
  };
})();

/** flutter a ribbon (kept for future accessories) */
export function flutter(m: THREE.Mesh, t: number, flow: number, phase: number) {
  const base = m.userData.base as Float32Array, len = m.userData.len as number;
  const p = m.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const s = -y / len;
    const wave = Math.sin(t * (4 + flow * 4) - s * 5 + phase) * 0.05 * s * (0.6 + flow);
    p.setXYZ(i, x + wave * 0.6, y * (1 - flow * 0.45), -s * len * (0.35 + flow * 0.55) + wave);
  }
  p.needsUpdate = true;
  m.geometry.computeVertexNormals();
}
