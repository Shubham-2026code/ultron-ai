import type { ActionLinkData } from "./types";

export function buildMessageLink(
  platform: "whatsapp" | "telegram" | "sms" | "email" | "instagram",
  message: string,
  recipient = ""
): ActionLinkData {
  const text = encodeURIComponent(message.trim());
  const cleanPhone = recipient.replace(/[^0-9+]/g, "");

  if (platform === "whatsapp") {
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone.replace(/^\+/, "")}?text=${text}`
      : `https://wa.me/?text=${text}`;
    return { kind: "whatsapp", label: "Send on WhatsApp", url, preview: message };
  }

  if (platform === "telegram") {
    const url = `https://t.me/share/url?url=${encodeURIComponent(" ")}&text=${text}`;
    return { kind: "telegram", label: "Send on Telegram", url, preview: message };
  }

  if (platform === "sms") {
    const url = `sms:${cleanPhone}?body=${text}`;
    return { kind: "sms", label: "Open SMS App", url, preview: message };
  }

  if (platform === "email") {
    const url = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent("Message from Ultron")}&body=${text}`;
    return { kind: "email", label: "Compose Email", url, preview: message };
  }

  return {
    kind: "instagram",
    label: "Open Instagram (message copied)",
    url: "https://www.instagram.com/direct/inbox/",
    preview: message,
  };
}

export function buildYouTubeLink(query: string): ActionLinkData {
  const q = encodeURIComponent(query.trim());
  return {
    kind: "youtube",
    label: `Play "${query.trim()}" on YouTube`,
    url: `https://www.youtube.com/results?search_query=${q}`,
  };
}

export function buildSafeUrlLink(rawUrl: string, label?: string): ActionLinkData {
  let normalized = rawUrl.trim();
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  return {
    kind: "url",
    label: label || normalized,
    url: normalized,
  };
}

export function downloadReminderIcs(title: string, dueIso: string) {
  const start = new Date(dueIso);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 15 * 60_000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ultron AI//Smart Reminder//EN",
    "BEGIN:VEVENT",
    `UID:${Date.now()}@ultron-ai`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title.replace(/\r?\n/g, " ")}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${title.replace(/\r?\n/g, " ")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ultron-reminder.ics";
  a.click();
  URL.revokeObjectURL(url);
}

export function getTimeOfDayGreeting(name?: string): {
  period: "morning" | "afternoon" | "evening" | "night";
  label: string;
} {
  const hour = new Date().getHours();
  const who = name?.trim() ? `, ${name.trim()}` : "";
  if (hour >= 5 && hour < 12) return { period: "morning", label: `Good morning${who}` };
  if (hour >= 12 && hour < 17) return { period: "afternoon", label: `Good afternoon${who}` };
  if (hour >= 17 && hour < 22) return { period: "evening", label: `Good evening${who}` };
  return { period: "night", label: `Working late${who}` };
}
