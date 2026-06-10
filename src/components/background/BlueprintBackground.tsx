"use client";

import React, { type CSSProperties, type ReactNode, useState } from "react";

type BlueprintBackgroundProps = {
  children: ReactNode;
  className?: string;
  isolateLayer?: boolean;
};

export function BlueprintBackground({
  children,
  className = "",
  isolateLayer = true,
}: BlueprintBackgroundProps) {
  const [blueprintPointer, setBlueprintPointer] = useState({
    x: 56,
    y: 42,
    pullX: 0,
    pullY: 0,
  });
  const [isBlueprintActive, setIsBlueprintActive] = useState(false);

  const moveBlueprintField = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;

    setIsBlueprintActive(true);
    setBlueprintPointer({
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
      pullX: (x - 50) / 4,
      pullY: (y - 50) / 4,
    });
  };

  return (
    <div
      className={`group/blueprint relative ${isolateLayer ? "isolate" : ""} overflow-hidden transition-colors duration-300 ${
        isBlueprintActive ? "bg-[#EDF1F6] dark:bg-[#101A2C]" : "bg-[#F3F6FB] dark:bg-[#0B1220]"
      } ${className}`}
      onPointerEnter={() => setIsBlueprintActive(true)}
      onPointerLeave={() => setIsBlueprintActive(false)}
      onPointerMove={moveBlueprintField}
      style={
        {
          "--blueprint-x": `${blueprintPointer.x}%`,
          "--blueprint-y": `${blueprintPointer.y}%`,
        } as CSSProperties
      }
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[14%] z-0 opacity-65 transition duration-300 group-hover/blueprint:opacity-90 group-hover/blueprint:grayscale-[18%] dark:opacity-40 dark:group-hover/blueprint:opacity-65"
        style={{
          transform: `translate3d(${blueprintPointer.pullX}px, ${blueprintPointer.pullY}px, 0)`,
          backgroundImage:
            "linear-gradient(rgba(15,118,110,0.13) 1px, transparent 1px), linear-gradient(90deg, rgba(15,118,110,0.13) 1px, transparent 1px), linear-gradient(32deg, transparent 47%, rgba(11,95,204,0.10) 48%, rgba(11,95,204,0.10) 49%, transparent 50%), linear-gradient(150deg, transparent 44%, rgba(15,118,110,0.09) 44.5%, transparent 45%)",
          backgroundSize: "34px 34px, 34px 34px, 230px 230px, 280px 280px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300 dark:hidden"
        style={{
          backgroundImage:
            "radial-gradient(circle at var(--blueprint-x) var(--blueprint-y), rgba(88,175,160,0.18), transparent 230px), radial-gradient(circle at calc(var(--blueprint-x) + 11%) calc(var(--blueprint-y) + 8%), rgba(30,41,59,0.10), transparent 280px), linear-gradient(180deg, rgba(255,255,255,0.74), rgba(255,255,255,0.28) 46%, rgba(247,249,255,0.58))",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 hidden transition-opacity duration-300 dark:block"
        style={{
          backgroundImage:
            "radial-gradient(circle at var(--blueprint-x) var(--blueprint-y), rgba(88,175,160,0.18), transparent 240px), radial-gradient(circle at calc(var(--blueprint-x) + 8%) calc(var(--blueprint-y) + 12%), rgba(11,95,204,0.16), transparent 300px), linear-gradient(180deg, rgba(8,17,31,0.72), rgba(8,17,31,0.32) 45%, rgba(8,17,31,0.74))",
        }}
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-8 z-0 h-[760px] w-full opacity-45 transition duration-300 group-hover/blueprint:opacity-70 dark:opacity-30 dark:group-hover/blueprint:opacity-50"
        viewBox="0 0 1440 760"
        preserveAspectRatio="none"
      >
        <g fill="none" stroke="currentColor" className="text-[#0F766E] dark:text-[#58AFA0]">
          <path d="M28 172H236V72h172v118h164v-62h152v142h236v-84h160v126h292" strokeOpacity="0.28" strokeWidth="2" />
          <path d="M84 612h226V498h150v52h174V432h246v98h172V418h304" strokeOpacity="0.22" strokeWidth="2" />
          <path d="M196 338h134v-78h94v78h118v66h-346z" strokeOpacity="0.22" strokeWidth="1.5" />
          <path d="M1042 232h128v-76h92v76h88v92h-308z" strokeOpacity="0.18" strokeWidth="1.5" />
          <path d="M724 644c54-54 106-54 160 0s106 54 160 0" strokeOpacity="0.2" strokeWidth="2" />
          <path d="M526 210c42-36 86-36 132 0s90 36 132 0" strokeOpacity="0.18" strokeWidth="2" />
          {[
            [236, 72],
            [408, 190],
            [724, 270],
            [960, 186],
            [310, 612],
            [634, 550],
            [1052, 530],
            [1262, 232],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7" strokeOpacity="0.38" strokeWidth="2" />
          ))}
        </g>
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 hidden text-[10px] font-bold uppercase tracking-widest text-slate-400/55 dark:text-slate-500/45 md:block">
        <span className="absolute left-[8%] top-[12%] font-mono">ELDAS 112 450 109</span>
        <span className="absolute right-[12%] top-[24%] font-mono">TABLEAU / VD</span>
        <span className="absolute left-[15%] top-[64%] font-mono">CHEMIN CABLE T13</span>
        <span className="absolute right-[20%] top-[72%] font-mono">PREFLIGHT OK</span>
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
}
