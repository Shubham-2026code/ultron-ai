"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Monitor, RefreshCw, Send, X } from "lucide-react";
import type { AttachmentPayload } from "@/lib/types";

interface VisionModalProps {
  onClose: () => void;
  onCapture: (attachment: AttachmentPayload, prompt: string) => void;
}

export default function VisionModal({ onClose, onCapture }: VisionModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState<"camera" | "screen">("camera");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [prompt, setPrompt] = useState("What do you see? Be concise.");
  const [error, setError] = useState("");

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startStream = useCallback(
    async (nextMode: "camera" | "screen", nextFacing: "environment" | "user") => {
      stopStream();
      setError("");
      try {
        const stream =
          nextMode === "screen"
            ? await navigator.mediaDevices.getDisplayMedia({ video: true })
            : await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: nextFacing }, width: { ideal: 1280 } },
                audio: false,
              });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err) {
        setError(
          nextMode === "screen"
            ? "Screen capture isn't supported on this mobile browser — try Camera instead."
            : err instanceof Error
              ? err.message
              : "Camera permission denied."
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    startStream(mode, facing);
    return () => stopStream();
  }, [mode, facing, startStream, stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const maxW = 960;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    const base64 = dataUrl.split(",")[1] || "";
    stopStream();
    onCapture(
      {
        kind: "image",
        name: mode === "screen" ? "screen-capture.jpg" : "camera-frame.jpg",
        mimeType: "image/jpeg",
        dataBase64: base64,
      },
      prompt.trim() || "Analyze what you see."
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Visual Awareness">
      <div className="modal-sheet">
        <div className="card-head">
          <div className="card-title">
            <Camera size={17} /> Visual Awareness
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="row">
          <button
            type="button"
            className={`btn btn-sm flex-1 ${mode === "camera" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setMode("camera")}
          >
            <Camera size={14} /> Camera
          </button>
          <button
            type="button"
            className={`btn btn-sm flex-1 ${mode === "screen" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setMode("screen")}
          >
            <Monitor size={14} /> Screen
          </button>
          {mode === "camera" && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setFacing((f) => (f === "environment" ? "user" : "environment"))
              }
              aria-label="Flip camera"
            >
              <RefreshCw size={14} />
            </button>
          )}
        </div>

        <div className="vision-frame">
          {error ? (
            <div className="mini-item-sub" style={{ padding: 16, textAlign: "center" }}>
              {error}
            </div>
          ) : (
            <video ref={videoRef} playsInline muted className="vision-video" />
          )}
        </div>

        <input
          className="input"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask about what Ultron sees…"
        />

        <button
          type="button"
          className="btn btn-primary"
          disabled={Boolean(error)}
          onClick={handleCapture}
        >
          <Send size={15} /> Capture & Analyze
        </button>
      </div>
    </div>
  );
}
