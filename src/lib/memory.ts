import fs from "fs/promises";
import path from "path";
import { DEFAULT_MEMORY, DEFAULT_PLUGINS, type MemoryState } from "./types";

const MEMORY_DIR = path.join(process.cwd(), "data");
const MEMORY_FILE = path.join(MEMORY_DIR, "memory.json");

export function normalizeMemory(parsed: Partial<MemoryState> | undefined): MemoryState {
  return {
    ...DEFAULT_MEMORY,
    ...(parsed || {}),
    facts: Array.isArray(parsed?.facts) ? parsed.facts : [],
    plugins: Array.isArray(parsed?.plugins) ? parsed.plugins : DEFAULT_PLUGINS,
    reminders: Array.isArray(parsed?.reminders) ? parsed.reminders : [],
    watchTopics: Array.isArray(parsed?.watchTopics)
      ? parsed.watchTopics
      : DEFAULT_MEMORY.watchTopics,
    pendingSessionSummary: parsed?.pendingSessionSummary ?? null,
  };
}

export async function readServerMemory(): Promise<{
  memory: MemoryState;
  writable: boolean;
}> {
  try {
    const raw = await fs.readFile(MEMORY_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<MemoryState>;
    return { memory: normalizeMemory(parsed), writable: true };
  } catch {
    const writable = await checkWritable();
    return { memory: normalizeMemory(undefined), writable };
  }
}

export async function writeServerMemory(next: MemoryState): Promise<boolean> {
  try {
    await fs.mkdir(MEMORY_DIR, { recursive: true });
    await fs.writeFile(MEMORY_FILE, JSON.stringify(next, null, 2), "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function checkWritable(): Promise<boolean> {
  try {
    await fs.mkdir(MEMORY_DIR, { recursive: true });
    await fs.access(MEMORY_DIR, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function buildMemoryPromptContext(memory?: MemoryState): string {
  if (!memory || !memory.enabled) {
    return "Long-term memory is currently OFF. Do not claim to remember past personal profile facts.";
  }

  const lines: string[] = [];
  if (memory.name.trim()) lines.push(`- User Name: ${memory.name.trim()}`);
  if (memory.city?.trim()) lines.push(`- City / Location: ${memory.city.trim()}`);
  if (memory.niche.trim()) lines.push(`- Channel / Niche: ${memory.niche.trim()}`);
  if (memory.projects?.trim()) lines.push(`- Active Projects: ${memory.projects.trim()}`);
  if (memory.preferences.trim()) lines.push(`- Preferences: ${memory.preferences.trim()}`);

  const openReminders = (memory.reminders || []).filter((r) => !r.done);
  if (openReminders.length > 0) {
    lines.push("- Open Reminders:");
    for (const r of openReminders.slice(0, 8)) {
      lines.push(`  • ${r.title} (due: ${r.dueAt}, priority: ${r.priority})`);
    }
  }

  if (memory.facts.length > 0) {
    lines.push("- Saved Facts:");
    for (const fact of memory.facts.slice(-25)) {
      lines.push(`  • [${fact.category}] ${fact.text}`);
    }
  }

  const activePlugins = (memory.plugins || []).filter((p) => p.enabled);
  const pluginBlock =
    activePlugins.length > 0
      ? `\n\nACTIVE USER PLUGINS / CUSTOM SKILLS:\n${activePlugins
          .map(
            (p) =>
              `- "${p.name}" (trigger: "${p.trigger}"): ${p.instructions}`
          )
          .join("\n")}`
      : "";

  const sessionBlock =
    memory.pendingSessionSummary && !memory.pendingSessionSummary.consumed
      ? `\n\nPREVIOUS SESSION SUMMARY (mention naturally ONLY if it fits the opening greeting): ${memory.pendingSessionSummary.summary}`
      : "";

  return (
    (lines.length > 0
      ? `PERSISTENT MEMORY (recalled for this session):\n${lines.join("\n")}`
      : "Persistent memory is ON, but no personal facts have been saved yet.") +
    pluginBlock +
    sessionBlock
  );
}
