// Normalizes mobile SpeechRecognition output:
// 1. Removes stuttered/duplicated phrases emitted by Android Chrome continuous mode
// 2. Repairs common homophones, phonetic mix-ups, and Indian-English / Hinglish mishearings
// 3. Picks the best candidate among maxAlternatives

const PHRASE_REPAIRS: Array<[RegExp, string | ((match: string) => string)]> = [
  // Wake word & assistant name variants
  [/\b(?:hey|hi|ok|okay|hello)\s+(?:altron|oltron|ultra\s*on|all\s*tron|eltron|ultorn|ultran|l\s*tron|electron)\b/gi, "Hey Ultron"],
  [/\b(?:altron|oltron|ultorn|ultran|all\s*tron|ultra\s*on)\b/gi, "Ultron"],

  // Common apps & brands split/misheard by mobile mic
  [/\byou\s+tube\b/gi, "YouTube"],
  [/\bu\s*tube\b/gi, "YouTube"],
  [/\b(?:what's\s*app|whats\s*app|what\s*app|was\s*app|wat\s*app|watch\s*app)\b/gi, "WhatsApp"],
  [/\binsta\s+gram\b/gi, "Instagram"],
  [/\btele\s+gram\b/gi, "Telegram"],
  [/\bphone\s+pay\b/gi, "PhonePe"],
  [/\bg\s+pay\b/gi, "GPay"],
  [/\bchat\s*g\s*p\s*t\b/gi, "ChatGPT"],
  [/\bjemini\b|\bgeminy\b|\bjamini\b/gi, "Gemini"],
  [/\belevens?\s*lab\b|\b11\s*labs?\b/gi, "ElevenLabs"],

  // Stocks & cities commonly misheard in Indian English
  [/\breal\s+lions\b|\brelience\b|\brylance\b|\brelians\b/gi, "Reliance"],
  [/\bchip\s*lune\b|\bcheap\s*loan\b|\bchiploon\b|\bchip\s*loon\b|\bshiplun\b/gi, "Chiplun"],
  [/\bmum\s*buy\b|\bbomb\s*bay\b/gi, "Mumbai"],
  [/\bbang\s*lore\b|\bbengal\s*uru\b/gi, "Bengaluru"],
  [/\bnifty\s*fifty\b|\bnifty\s*5\s*0\b/gi, "NIFTY 50"],
  [/\binfosys\b|\binfo\s*sys\b|\bin\s*forces\b/gi, "Infosys"],
  [/\bta\s*ta\s*motors\b/gi, "Tata Motors"],

  // Command homophones & alternate-meaning words
  [/\b(?:check|show|tell|what(?:'s| is)(?:\s+the)?|today(?:'s)?|give me(?:\s+the)?)\s+whether\b/gi, (m) => m.replace(/whether/i, "weather")],
  [/\bwhether\s+(?:report|forecast|in|today|tomorrow|right now|like|update)\b/gi, (m) => m.replace(/whether/i, "weather")],
  [/\bvolume\s+of\b/gi, "volume up"],
  [/\bsent\s+(?:a\s+)?(?:message|msg|whatsapp|email|text)\b/gi, (m) => m.replace(/^sent/i, "send")],
  [/\bbrightness\s+to\s+too\b/gi, "brightness to 2"],
  [/\bset\s+(?:a\s+)?(?:timer|alarm)\s+for\s+to\b/gi, (m) => m.replace(/\bto$/i, "2")],
  [/\bset\s+(?:a\s+)?(?:timer|alarm)\s+for\s+tree\b/gi, (m) => m.replace(/\btree$/i, "3")],
  [/\bset\s+(?:a\s+)?(?:timer|alarm)\s+for\s+ate\b/gi, (m) => m.replace(/\bate$/i, "8")],
  [/\bdaily\s+breathing\b|\bdaily\s+briefings?\b/gi, "daily briefing"],
  [/\bnew\s+york\s+times\b/gi, "New York Times"],
  [/\bflight\s+find\s+her\b|\bflight\s+finder\b/gi, "flight finder"],
  [/\blatest\s+new\b/gi, "latest news"],
  [/\bstock\s+prize\b|\bshare\s+prize\b|\bflight\s+prize\b/gi, (m) => m.replace(/prize/i, "price")],
  [/\bprize\s+of\b/gi, "price of"],
  [/\bremember\s+debt\b/gi, "remember that"],
  [/\bmy\s+niche\s+is\b|\bmy\s+knees\s+is\b/gi, "my niche is"],
  [/\badd\s+(?:a\s+)?remainder\b|\bset\s+(?:a\s+)?remainder\b/gi, (m) => m.replace(/remainder/i, "reminder")],
  [/\bsubscribe\s+count\b|\bsubscriber\s+can't\b/gi, "subscriber count"],
  [/\bopen\s+calm\b|\bopen\s+calender\b/gi, "open calendar"],
  [/\bno\s+problem\b/gi, "no problem"],
];

const INCOMPLETE_ENDINGS =
  /\b(open|launch|check|show|tell|find|search|play|send|call|set|add|create|remind|translate|what|what's|how|where|when|who|why|which|is|are|the|a|an|my|your|to|for|in|on|at|of|from|with|and|or|aur|ka|ki|ke|ko|se|mein|me|par|pe|kya|kaise|kahan|batao|karo|dikhao)$/i;

/**
 * Collapses repeated words/phrases that Android Chrome emits while stitching continuous speech.
 * Example: "what is what is the weather weather" -> "what is the weather"
 */
export function dedupeSpeechStutter(raw: string): string {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words.join(" ");

  // 1. Remove immediate single-word repeats ("check check" -> "check")
  const singleClean: string[] = [];
  for (const w of words) {
    const prev = singleClean[singleClean.length - 1];
    if (prev && prev.toLowerCase() === w.toLowerCase()) continue;
    singleClean.push(w);
  }

  // 2. Remove immediate 2-4 word phrase repeats ("what is the what is the weather")
  let arr = singleClean;
  for (let len = 4; len >= 2; len--) {
    const out: string[] = [];
    let i = 0;
    while (i < arr.length) {
      if (i + len * 2 <= arr.length) {
        const a = arr.slice(i, i + len).join(" ").toLowerCase();
        const b = arr.slice(i + len, i + len * 2).join(" ").toLowerCase();
        if (a === b) {
          out.push(...arr.slice(i, i + len));
          i += len * 2;
          continue;
        }
      }
      out.push(arr[i]);
      i++;
    }
    arr = out;
  }

  return arr.join(" ").trim();
}

export function repairMisheardWords(raw: string): string {
  let text = dedupeSpeechStutter(raw);
  for (const [pattern, replacement] of PHRASE_REPAIRS) {
    text =
      typeof replacement === "function"
        ? text.replace(pattern, replacement)
        : text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Also appends saved city / plugin trigger matching when phonetic similarity is close.
 */
export function repairWithUserContext(
  raw: string,
  userCity?: string,
  pluginTriggers?: string[]
): string {
  let text = repairMisheardWords(raw);
  const lower = text.toLowerCase();

  // If user has a custom saved city and mic slightly misspelled it (basic normalized match), fix it
  if (userCity && userCity.trim().length >= 4) {
    const cityNorm = userCity.trim().toLowerCase();
    const tokens = text.split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i].replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (t.length >= 4 && levenshtein(t, cityNorm) === 1 && t !== cityNorm) {
        tokens[i] = tokens[i].replace(/[a-zA-Z]+/, userCity.trim());
      }
    }
    text = tokens.join(" ");
  }

  // Keep user's explicit plugin triggers crisp
  if (pluginTriggers?.length) {
    for (const trig of pluginTriggers) {
      const tr = trig.trim().toLowerCase();
      if (tr.length >= 4 && !lower.includes(tr) && levenshtein(lower, tr) <= 2) {
        return trig.trim();
      }
    }
  }

  return text;
}

/**
 * Computes how long to wait after the last speech event before sending,
 * preventing mid-sentence cutoffs while staying snappy.
 */
export function getAdaptiveSilenceMs(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 1200;
  // Clean complete sentence punctuation -> fast commit
  if (/[?!।]$/.test(cleaned)) return 650;
  const wordCount = cleaned.split(/\s+/).length;
  // Clearly unfinished trailing word ("open", "check my", "what is the") -> give more time!
  if (INCOMPLETE_ENDINGS.test(cleaned)) return 1750;
  // Very short 1-2 word utterances often continue after a brief breath
  if (wordCount <= 2) return 1350;
  // Normal complete command
  return 1050;
}

/**
 * Scores Web Speech alternatives so Ultron picks the cleanest, most likely intended phrase.
 */
export function pickBestTranscript(
  alternatives: Array<{ transcript: string; confidence?: number }>,
  userCity?: string,
  pluginTriggers?: string[]
): { best: string; extras: string[] } {
  if (!alternatives.length) return { best: "", extras: [] };

  const seen = new Set<string>();
  const cleaned: Array<{ text: string; score: number }> = [];

  for (let i = 0; i < alternatives.length; i++) {
    const raw = (alternatives[i].transcript || "").trim();
    if (!raw) continue;
    const repaired = repairWithUserContext(raw, userCity, pluginTriggers);
    const key = repaired.toLowerCase();
    if (!repaired || seen.has(key)) continue;
    seen.add(key);

    let score = typeof alternatives[i].confidence === "number" && alternatives[i].confidence! > 0
      ? alternatives[i].confidence!
      : Math.max(0.1, 0.9 - i * 0.12);

    // Slight boost for repaired domain terms or saved city
    if (repaired !== raw) score += 0.08;
    if (userCity && key.includes(userCity.trim().toLowerCase())) score += 0.06;
    if (/\b(weather|news|stock|reliance|youtube|calendar|meeting|reminder|timer|flight|whatsapp|instagram|telegram|briefing|ultron)\b/i.test(key)) {
      score += 0.05;
    }

    cleaned.push({ text: repaired, score });
  }

  cleaned.sort((a, b) => b.score - a.score);
  const best = cleaned[0]?.text || "";
  const extras = cleaned.slice(1, 4).map((c) => c.text);
  return { best, extras };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}
