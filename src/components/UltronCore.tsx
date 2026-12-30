"use client";

import { useEffect, useRef } from "react";
import type { CoreState } from "@/lib/types";

interface UltronCoreProps {
  state: CoreState;
  audioLevelRef: React.MutableRefObject<number>;
  onTap: () => void;
  wakeEnabled: boolean;
}

export default function UltronCore({
  state,
  audioLevelRef,
  onTap,
  wakeEnabled,
}: UltronCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CoreState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let smoothed = 0;
    const start = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 280;
      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.28;
      const st = stateRef.current;

      const targetLevel =
        st === "speaking"
          ? Math.max(0.18, audioLevelRef.current)
          : st === "listening"
            ? 0.28 + 0.14 * Math.sin(t * 5.2)
            : st === "thinking"
              ? 0.2 + 0.08 * Math.sin(t * 4)
              : 0.06 + 0.04 * Math.sin(t * 1.6);

      smoothed += (targetLevel - smoothed) * 0.18;

      ctx.clearRect(0, 0, w, h);

      // Color palette shifts slightly per state
      const mainRGB =
        st === "thinking"
          ? "255, 145, 70"
          : st === "error"
            ? "255, 100, 60"
            : "230, 57, 70";
      const brightRGB =
        st === "thinking"
          ? "255, 196, 120"
          : st === "speaking"
            ? "255, 92, 108"
            : "255, 77, 90";

      // Ambient outer radial aura
      const auraR = baseR * (1.8 + smoothed * 0.55);
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.25, cx, cy, auraR);
      aura.addColorStop(0, `rgba(${brightRGB}, ${0.28 + smoothed * 0.35})`);
      aura.addColorStop(0.45, `rgba(${mainRGB}, ${0.14 + smoothed * 0.18})`);
      aura.addColorStop(1, "rgba(7, 5, 6, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Radial audio-reactive waveform bars when speaking or listening
      const barCount = 56;
      const waveBaseR = baseR * (1.16 + smoothed * 0.08);
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 + t * (st === "thinking" ? 0.9 : 0.18);
        const harm =
          Math.sin(i * 0.65 + t * 6.5) * 0.5 +
          Math.cos(i * 1.15 - t * 4.2) * 0.5;
        const amp =
          st === "speaking"
            ? (0.25 + smoothed * 1.3) * (0.45 + 0.55 * Math.abs(harm)) * (baseR * 0.36)
            : st === "listening"
              ? (0.28 + 0.3 * Math.abs(harm)) * (baseR * 0.22)
              : st === "thinking"
                ? (0.14 + 0.2 * Math.abs(harm)) * (baseR * 0.18)
                : (0.06 + 0.05 * Math.abs(harm)) * (baseR * 0.12);

        const x1 = cx + Math.cos(angle) * waveBaseR;
        const y1 = cy + Math.sin(angle) * waveBaseR;
        const x2 = cx + Math.cos(angle) * (waveBaseR + amp);
        const y2 = cy + Math.sin(angle) * (waveBaseR + amp);

        ctx.strokeStyle = `rgba(${brightRGB}, ${st === "idle" ? 0.28 : 0.62 + smoothed * 0.35})`;
        ctx.lineWidth = st === "speaking" ? 2.4 : 1.7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Outer counter-rotating orbital arcs
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (st === "thinking" ? 1.8 : st === "speaking" ? 0.9 : 0.22));
      ctx.strokeStyle = `rgba(${mainRGB}, 0.52)`;
      ctx.lineWidth = 1.6;
      const arcR1 = baseR * 1.48;
      for (let k = 0; k < 3; k++) {
        const a0 = k * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, arcR1, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * (st === "thinking" ? 1.25 : 0.35));
      ctx.strokeStyle = `rgba(${brightRGB}, 0.4)`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Inner pulsing reactor ring
      const coreR = baseR * (0.94 + smoothed * 0.14);
      const innerGrad = ctx.createRadialGradient(cx, cy, coreR * 0.1, cx, cy, coreR);
      innerGrad.addColorStop(0, "rgba(24, 6, 8, 0.96)");
      innerGrad.addColorStop(0.72, `rgba(${mainRGB}, ${0.26 + smoothed * 0.28})`);
      innerGrad.addColorStop(1, `rgba(${brightRGB}, ${0.65 + smoothed * 0.3})`);
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${brightRGB}, ${0.85 + smoothed * 0.15})`;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = `rgba(${mainRGB}, 0.95)`;
      ctx.shadowBlur = 18 + smoothed * 24;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner geometric core ring
      ctx.strokeStyle = `rgba(255, 220, 222, ${0.35 + smoothed * 0.4})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [audioLevelRef]);

  const label =
    state === "listening"
      ? "Listening"
      : state === "thinking"
        ? "Thinking"
        : state === "speaking"
          ? "Speaking"
          : state === "error"
            ? "Retrying"
            : wakeEnabled
              ? "Active"
              : "Mic Paused";

  const sub =
    state === "listening"
      ? "Just speak — hands-free"
      : state === "speaking"
        ? "Tap to interrupt"
        : state === "thinking"
          ? "Ultra-fast reply"
          : wakeEnabled
            ? "Continuous listening"
            : "Tap to resume";

  return (
    <button
      id="ultron-core-btn"
      type="button"
      className="core-button"
      onClick={onTap}
      aria-label={`Ultron voice core: ${label}`}
    >
      <canvas ref={canvasRef} className="core-canvas" />
      <div className="core-caption">
        <span className="core-caption-label">{label}</span>
        <span className="core-caption-sub">{sub}</span>
      </div>
    </button>
  );
}
