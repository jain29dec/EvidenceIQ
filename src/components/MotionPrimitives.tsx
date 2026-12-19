"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Subtle cursor-following radial spotlight + ambient floating particles.
 * Pointer-events-none and GPU-composited; automatically disabled under prefers-reduced-motion.
 */
export function CursorAura() {
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: -400,
    y: -400,
    active: false,
  });

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const onMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY, active: true });
    };
    const onLeave = () => {
      setPos((prev) => ({ ...prev, active: false }));
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Cursor-following soft blue/cyan aura */}
      <div
        className="absolute h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-300"
        style={{
          left: pos.x,
          top: pos.y,
          opacity: pos.active ? 0.55 : 0,
          background:
            "radial-gradient(circle, rgba(59,130,246,0.09) 0%, rgba(6,182,212,0.04) 45%, transparent 72%)",
        }}
      />
      {/* Subtle deterministic ambient nodes */}
      <span className="eiq-float-slow absolute left-[12%] top-[18%] h-2 w-2 rounded-full bg-blue-400/20" />
      <span className="eiq-float-delayed absolute right-[15%] top-[24%] h-2.5 w-2.5 rounded-full bg-cyan-400/20" />
      <span className="eiq-float-slow absolute bottom-[18%] left-[22%] h-2 w-2 rounded-full bg-indigo-400/15" />
      <span className="eiq-float-delayed absolute bottom-[22%] right-[12%] h-3 w-3 rounded-full bg-blue-400/15" />
    </div>
  );
}

/**
 * Interactive 3D tilt + cursor spotlight card.
 */
export function TiltCard({
  children,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 6;
    const rotateX = (0.5 - py) * 6;

    setStyle({
      transform: `perspective(900px) rotateX(${rotateX.toFixed(
        2
      )}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-2px)`,
      backgroundImage: `radial-gradient(320px circle at ${(px * 100).toFixed(
        1
      )}% ${(py * 100).toFixed(
        1
      )}%, rgba(59, 130, 246, 0.06), transparent 65%)`,
    });
  };

  const handleMouseLeave = () => {
    setStyle({
      transform: "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)",
    });
  };

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={style}
      className={`transition-all duration-200 ease-out will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Magnetic CTA button with subtle cursor-following pull.
 */
export function MagneticButton({
  children,
  className = "",
  onClick,
  disabled,
  type = "button",
  title,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  title?: string;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    setOffset({ x: dx * 0.14, y: dy * 0.18 });
  };

  const handleMouseLeave = () => {
    setOffset({ x: 0, y: 0 });
  };

  return (
    <button
      ref={btnRef}
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(
          1
        )}px, 0)`,
      }}
      className={`transition-transform duration-150 ease-out active:scale-[0.98] ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Animated SVG Donut Chart for Decision Distribution.
 */
export function DecisionDonutChart({
  eligible,
  ineligible,
  insufficient,
}: {
  eligible: number;
  ineligible: number;
  insufficient: number;
}) {
  const total = eligible + ineligible + insufficient;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = [
    { label: "Eligible", count: eligible, color: "#10b981" },
    { label: "Ineligible", count: ineligible, color: "#f43f5e" },
    { label: "Insufficient Info", count: insufficient, color: "#f59e0b" },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="14"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null;
              const segLength = (seg.count / total) * circumference;
              const dashArray = `${segLength} ${circumference - segLength}`;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += segLength;
              return (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-slate-900">{total}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Total
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.label}
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {seg.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${pct}%`, backgroundColor: seg.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
