"use client";

import { useMemo } from "react";

/** Comic-ink New York rooftops at night: 3 parallax layers, halftone moon, flickering windows, web lines.
 *  Pure SVG + CSS transforms (GPU-cheap). Each layer is drawn twice side by side and slides -50% to loop. */

const W = 1600; // width of one tile (drawn twice)

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

type Bldg = { x: number; w: number; h: number; tower: boolean; antenna: boolean; ledge: boolean };

function skyline(seed: number, minH: number, maxH: number, minW: number, maxW: number): Bldg[] {
  const r = rng(seed);
  const out: Bldg[] = [];
  let x = 0;
  while (x < W) {
    const w = minW + r() * (maxW - minW);
    out.push({ x, w, h: minH + r() * (maxH - minH), tower: r() < 0.28, antenna: r() < 0.3, ledge: r() < 0.5 });
    x += w + (r() < 0.25 ? 6 + r() * 14 : 0);
  }
  return out;
}

function Layer({ seed, cls, H, minH, maxH, minW, maxW, fill, windows, details }:
  { seed: number; cls: string; H: number; minH: number; maxH: number; minW: number; maxW: number; fill: string; windows?: boolean; details?: boolean }) {
  const blds = useMemo(() => skyline(seed, minH, maxH, minW, maxW), [seed, minH, maxH, minW, maxW]);
  const tile = (dx: number) => { const r = rng(seed * 7); return (
    <g transform={`translate(${dx} 0)`} key={dx}>
      {blds.map((b, i) => {
        const top = H - b.h;
        const els: React.ReactNode[] = [<rect key="b" x={b.x} y={top} width={b.w} height={b.h} fill={fill} />];
        if (b.ledge) els.push(<rect key="l" x={b.x - 3} y={top - 5} width={b.w + 6} height={6} fill={fill} />);
        if (details && b.tower) {
          const tx = b.x + b.w * 0.25, tw = Math.min(34, b.w * 0.45);
          els.push(
            <g key="t">
              <rect x={tx + 3} y={top - 22} width={3} height={22} fill={fill} />
              <rect x={tx + tw - 6} y={top - 22} width={3} height={22} fill={fill} />
              <rect x={tx} y={top - 52} width={tw} height={32} rx={3} fill={fill} />
              <path d={`M${tx - 3} ${top - 52} L${tx + tw / 2} ${top - 66} L${tx + tw + 3} ${top - 52} Z`} fill={fill} />
              <line x1={tx} y1={top - 42} x2={tx + tw} y2={top - 42} stroke="#3A2A55" strokeWidth={1.5} />
              <line x1={tx} y1={top - 31} x2={tx + tw} y2={top - 31} stroke="#3A2A55" strokeWidth={1.5} />
            </g>,
          );
        }
        if (details && b.antenna) {
          const ax = b.x + b.w * 0.7;
          els.push(
            <g key="a">
              <rect x={ax} y={top - 46} width={3} height={46} fill={fill} />
              <rect x={ax - 6} y={top - 34} width={15} height={2.5} fill={fill} />
              <circle cx={ax + 1.5} cy={top - 48} r={3.2} className="beacon" style={{ animationDelay: `${(i % 5) * 0.37}s` }} />
            </g>,
          );
        }
        if (windows) {
          const cols = Math.floor((b.w - 10) / 14), rows = Math.floor((b.h - 18) / 18);
          for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
            const v = r();
            if (v > 0.32) continue;
            els.push(<rect key={`w${cx}-${cy}`} x={b.x + 7 + cx * 14} y={top + 12 + cy * 18} width={7} height={9}
              className={v < 0.06 ? "win flick" : "win"} style={v < 0.06 ? { animationDelay: `${(cx * 7 + cy * 3) % 11 * 0.45}s` } : undefined} />);
          }
        }
        return <g key={i}>{els}</g>;
      })}
    </g>
  ); };
  return (
    <div className={`city-layer ${cls}`}>
      <svg viewBox={`0 0 ${W * 2} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden>
        {tile(0)}{tile(W)}
      </svg>
    </div>
  );
}

/** web lines strung between near rooftops */
function Webs() {
  return (
    <div className="city-layer webs">
      <svg viewBox={`0 0 ${W * 2} 420`} preserveAspectRatio="xMidYMax slice" aria-hidden>
        {[0, W].map((dx) => (
          <g key={dx} transform={`translate(${dx} 0)`} fill="none" stroke="#FFF6E0" strokeWidth="1.6" opacity=".75">
            <path d="M150 190 Q 330 260 520 175" />
            <path d="M150 190 Q 300 300 470 300" />
            <path d="M760 150 Q 930 230 1110 205" />
            <path d="M1300 175 Q 1420 250 1560 160" />
            <path d="M600 120 L 640 0" />
            <path d="M1180 140 L 1230 0" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function CityBackdrop() {
  return (
    <div className="world city" aria-hidden>
      <div className="sky" />
      <div className="sky-dots" />
      <div className="stars">
        {Array.from({ length: 26 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37 + (i % 4) * 11) % 100}%`, top: `${((i * 53) % 47) + (i % 3) * 3}%`, animationDelay: `${(i % 7) * 0.4}s`, transform: `scale(${0.6 + (i % 3) * 0.3})` }} />
        ))}
      </div>
      <div className="moon"><span /><span /><span /></div>
      <div className="haze" />
      <Layer seed={11} cls="far" H={420} minH={120} maxH={300} minW={50} maxW={120} fill="#4A2C63" />
      <Layer seed={23} cls="mid" H={420} minH={90} maxH={250} minW={60} maxW={140} fill="#2B1D45" windows />
      <Webs />
      <Layer seed={37} cls="near" H={420} minH={50} maxH={190} minW={80} maxW={190} fill="#141414" details windows />
      <div className="scan" />
      <div className="vignette" />
    </div>
  );
}
