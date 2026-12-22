import fs from "fs/promises";
import path from "path";
import { DEFAULT_MEMORY, type MemoryState } from "./types";

const MEMORY_DIR = path.join(process.cwd(), "data");
const MEMORY_FILE = path.join(MEMORY_DIR, "memory.json");

export async function readServerMemory(): Promise<{
  memory: MemoryState;
  writable: boolean;
}> {
  try {
    const raw = await fs.readFile(MEMORY_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<MemoryState>;
    return {
      memory: {
        ...DEFAULT_MEMORY,
        ...parsed,
        facts: Array.isArray(parsed.facts) ? parsed.facts : [],
      },
      writable: true,
    };
  } catch {
    const writable = await checkWritable();
    return { memory: { ...DEFAULT_MEMORY }, writable };
  }
}

export async function writeServerMemory(next: MemoryState): Promise<boolean> {
  try {
    await fs.mkdir(MEMORY_DIR, { recursive: true });
    await fs.writeFile(MEMORY_FILE, JSON.stringify(next, null, 2), "utf8");
    return true;
  } catch {
    // Vercel serverless filesystem is read-only — client localStorage remains authoritative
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
    return "Long-term memory is currently OFF. Do not claim to remember past user profile facts.";
  }

  const lines: string[] = [];
  if (memory.name.trim()) lines.push(`- User Name: ${memory.name.trim()}`);
  if (memory.niche.trim()) lines.push(`- Channel / Niche: ${memory.niche.trim()}`);
  if (memory.preferences.trim()) lines.push(`- Preferences: ${memory.preferences.trim()}`);
  if (memory.facts.length > 0) {
    lines.push("- Saved Facts:");
    for (const fact of memory.facts.slice(-25)) {
      lines.push(`  • [${fact.category}] ${fact.text}`);
    }
  }

  return lines.length > 0
    ? `LONG-TERM MEMORY (recalled for this session):\n${lines.join("\n")}`
    : "Long-term memory is ON, but no personal facts have been saved yet.";
}
