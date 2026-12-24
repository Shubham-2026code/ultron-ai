// Web Audio API sci-fi chimes + heuristic emotion/tone detector for Affective Dialog

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx) sharedCtx = new AC();
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playChime(kind: "start" | "stop" | "alarm" | "wake") {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const beep = (freq: number, offset: number, dur: number, gain = 0.08) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + offset);
    g.gain.setValueAtTime(0.0001, now + offset);
    g.gain.exponentialRampToValueAtTime(gain, now + offset + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  };

  if (kind === "start") {
    beep(520, 0, 0.11, 0.06);
    beep(780, 0.07, 0.13, 0.06);
  } else if (kind === "stop") {
    beep(620, 0, 0.09, 0.05);
    beep(420, 0.07, 0.12, 0.05);
  } else if (kind === "wake") {
    beep(440, 0, 0.09, 0.07);
    beep(660, 0.06, 0.1, 0.07);
    beep(990, 0.13, 0.16, 0.08);
  } else if (kind === "alarm") {
    beep(880, 0, 0.16, 0.12);
    beep(1100, 0.2, 0.16, 0.12);
    beep(880, 0.42, 0.22, 0.12);
    beep(1320, 0.68, 0.3, 0.14);
  }
}

export function detectEmotionHint(text: string): string {
  const lower = text.toLowerCase();
  if (/(urgent|jaldi|asap|emergency|help|crash|error|broken|tension|stress|worried|panic|!!)/.test(lower)) {
    return "urgent/stressed — respond calmly, reassuringly, and action-first";
  }
  if (/(awesome|amazing|badiya|mast|happy|excited|won|monetized|viral|congrats|yay|great)/.test(lower)) {
    return "excited/positive — match the energy warmly while staying sharp";
  }
  if (/(tired|thak|sad|upset|frustrated|angry|annoyed|boring|low)/.test(lower)) {
    return "low/frustrated — respond empathetically, briefly, and encouragingly";
  }
  if (/(focus|plan|serious|business|strategy|research|deep)/.test(lower)) {
    return "focused/analytical — respond crisply, structured, and commanding";
  }
  return "neutral/conversational";
}
