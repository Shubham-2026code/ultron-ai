"use client";

import { useState } from "react";
import { Clipboard, Copy, Languages, Sparkles, Wand2, X } from "lucide-react";
import type { ClipboardAction } from "@/lib/types";

interface ClipboardBarProps {
  language: string;
  onClose: () => void;
  onSendToChat: (text: string) => void;
}

export default function ClipboardBar({
  language,
  onClose,
  onSendToChat,
}: ClipboardBarProps) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState<ClipboardAction | null>(null);
  const [copied, setCopied] = useState(false);

  const pasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText(clip);
    } catch {
      // Mobile browsers sometimes restrict auto-read — user can paste into textarea
    }
  };

  const runAction = async (action: ClipboardAction) => {
    if (!text.trim()) return;
    setLoading(action);
    setCopied(false);
    try {
      const res = await fetch("/api/clipboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          action,
          targetLanguage: language === "english" ? "English" : language === "hindi" ? "Hindi" : "Hinglish",
        }),
      });
      const data = await res.json();
      setResult(data.result || data.error || "No output.");
    } catch {
      setResult("Could not process text right now.");
    } finally {
      setLoading(null);
    }
  };

  const copyResult = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Clipboard Intelligence">
      <div className="modal-sheet">
        <div className="card-head">
          <div className="card-title">
            <Clipboard size={17} /> Clipboard Intelligence
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={pasteFromClipboard}
        >
          <Clipboard size={14} /> Paste from Clipboard
        </button>

        <textarea
          className="textarea"
          style={{ minHeight: 96 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste any message, email, code, or article snippet here…"
        />

        <div className="clip-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!text.trim() || Boolean(loading)}
            onClick={() => runAction("translate")}
          >
            <Languages size={13} /> {loading === "translate" ? "…" : "Translate"}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!text.trim() || Boolean(loading)}
            onClick={() => runAction("summarize")}
          >
            <Sparkles size={13} /> {loading === "summarize" ? "…" : "Summarize"}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!text.trim() || Boolean(loading)}
            onClick={() => runAction("explain")}
          >
            {loading === "explain" ? "…" : "Explain"}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!text.trim() || Boolean(loading)}
            onClick={() => runAction("fix")}
          >
            <Wand2 size={13} /> {loading === "fix" ? "…" : "Fix"}
          </button>
        </div>

        {result && (
          <div className="tool-card">
            <div className="tool-card-header">
              <span>Result</span>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="msg-replay" onClick={copyResult}>
                  <Copy size={12} /> {copied ? "Copied!" : "Copy"}
                </button>
                <button
                  type="button"
                  className="msg-replay"
                  onClick={() => {
                    onSendToChat(result);
                    onClose();
                  }}
                >
                  Send to Chat
                </button>
              </div>
            </div>
            <p className="stock-analysis" style={{ color: "#f5eff0", whiteSpace: "pre-wrap" }}>
              {result}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
