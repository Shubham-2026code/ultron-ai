# Ultron AI — Mobile-First Personal Voice Assistant

A mobile-friendly, PWA-installable **Next.js + TypeScript** voice AI assistant built from the Tech Shutter *"8 Steps Mein Apna Ultron AI"* guide.

## Features
- **Animated Glowing Crimson Core**: High-DPI canvas reactor core reacting to `idle`, `listening`, `thinking`, and `speaking` states (live audio frequency bars with ElevenLabs TTS, smooth fallback envelope with browser voice).
- **Mobile-First PWA**: Designed for `100dvh`, safe-area insets (iPhone notch/home bar & Android), thumb-friendly bottom tab bar, tap-the-core push-to-talk, manifest + icons + service worker for **Add to Home Screen**.
- **Wake Phrase (`"Hey Ultron"`) + Push-to-Talk**: Uses Web Speech API with safe mobile fallbacks and live transcript readout.
- **Gemini Brain with Tool Calling** (`/api/chat`): Multi-turn tool calling for:
  - **YouTube Data API v3**: Channel stats, latest comments & tailored video ideas
  - **Google Calendar API v3**: List upcoming meetings & create new meetings
  - **Live Stock Quotes**: US (`AAPL`, `NVDA`) + Indian NSE/BSE (`RELIANCE.NS`, `TCS.NS`, `INFY.NS`, `^NSEI`) with short informational analysis (**info only, not financial advice**)
  - **Long-Term Memory**: Remembers your name, niche, preferences, language (`Hinglish` / `English` / `Hindi`), and saved facts
  - **Daily Briefing**: Combines Calendar + YouTube + saved goals
- **ElevenLabs TTS** (`/api/tts`): Server-side proxy keeping your API key secret, with automatic browser `speechSynthesis` fallback if unconfigured or free-tier quota hits 401/429.
- **Encrypted Google OAuth Sessions**: AES-256-GCM encrypted `HttpOnly` cookies (Vercel serverless compatible — no local disk token files required).
- **Works Immediately in Setup Mode**: Even before adding keys, you can test the pulsing core, voice fallback, long-term memory, and live stock quotes right away.

---

## Quick Start (Local)

```bash
npm install
cp .env.example .env.local
# Fill in your keys in .env.local
npm run dev
```

Open `http://localhost:3000`.

---

## Deploy on Vercel (Recommended for Mobile!)

Mobile browsers require **HTTPS** for microphone access (`getUserMedia` / Web Speech API) and **Add to Home Screen** PWA installation.

1. Push this `ultron-ai` folder to a GitHub repository.
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import your repo.
3. Add these **Environment Variables** in Vercel:
   - `GEMINI_KEY` — Free key from [Google AI Studio](https://aistudio.google.com/)
   - `ELEVENLABS_KEY` — API key from [ElevenLabs](https://elevenlabs.io/)
   - `VOICE_ID` — Deep/commanding Voice ID from ElevenLabs Voice Library
   - `GOOGLE_CLIENT_ID` — From [Google Cloud Console](https://console.cloud.google.com/)
   - `GOOGLE_CLIENT_SECRET` — From Google Cloud Console
   - `SESSION_SECRET` — Random hex secret (`openssl rand -hex 32`)
4. Click **Deploy**.
5. In Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Client ID**:
   - Enable **YouTube Data API v3** and **Google Calendar API**
   - Add **Authorized redirect URI**:
     - `https://YOUR-APP.vercel.app/api/auth/google/callback`
6. Open your Vercel HTTPS URL on your phone:
   - **Android Chrome**: Menu (`⋮`) → **Add to Home screen**
   - **iPhone Safari**: Share (`↑`) → **Add to Home Screen**

---

## Memory Storage Note
- Locally (`npm run dev`), memory saves to `data/memory.json` **and** browser `localStorage`.
- On Vercel serverless (read-only filesystem), memory reliably persists in browser `localStorage` and can be exported anytime as JSON from **Settings → Export JSON**.
- **Privacy tip**: Never store passwords, OTPs, bank details, or sensitive data in long-term memory.

---

## Troubleshooting

| Issue | Fix |
|---|---|
| Mic kaam nahi kar raha | Ensure browser mic permission is allowed + open over **HTTPS** (Vercel). On iOS Safari, tap the core for push-to-talk (continuous wake word works best in Android/Desktop Chrome). |
| ElevenLabs 401 | Double-check `ELEVENLABS_KEY` and `VOICE_ID` in `.env.local` / Vercel env, then redeploy. App automatically falls back to browser voice. |
| Google OAuth error | Verify your exact Vercel redirect URI (`https://YOUR-APP.vercel.app/api/auth/google/callback`) is added in Google Cloud Console. |
| Quota exceeded | Free tier limits reached — retry tomorrow or upgrade the provider plan. |

---

## Disclaimer
Stock quotes and short analyses are **for informational purposes only** and are **not financial advice**.
