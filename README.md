# HackerVally

> **A multiplayer 2D pixel hackathon venue & permanent App Store-style project archive.**  
> Debuted live at **Supabase Builder Day · Singapore** (`Lorong AI @ One-North`).

**Live Venue:** [https://hacker-vally.vercel.app/](https://hacker-vally.vercel.app/) · **#01 Showcase Card:** [https://hacker-vally.vercel.app/booth/quqi-hackervally](https://hacker-vally.vercel.app/booth/quqi-hackervally)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-hacker--vally.vercel.app-22c55e?logo=vercel&logoColor=white)](https://hacker-vally.vercel.app/)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%26%20Realtime-3ECF8E?logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)

---

## What It Is

Offline hackathons are full of energy while everyone codes—then the links, demos, and conversations scatter once the event ends.

**HackerVally** turns any hackathon into a **zero-login, browser-native 2D pixel expo hall** during the sprint and a **permanent digital showcase archive** afterward. Walk up to any team's booth, watch their demo video and screenshots, hover over builders to connect, cheer with live emoji rain, and share standalone project cards anywhere.

---

## Screenshots

### 1. Live 2D Pixel Expo Hall (`Neon Geek` Theme)
North Main Stage (`Supabase · Codex · Stripe`), Central Plaza, live multiplayer avatars, and an auto-expanding booth matrix preloaded with real Singapore Builder Day submissions.

![HackerVally Neon Geek Expo Hall](./public/showcase/venue-neon.png)

### 2. Switchable Venue Atmosphere (`Warm Daylight` Theme)
Switch instantly between **Neon Geek**, **Warm Daylight**, and **Cozy Dusk** from the top bar.

![HackerVally Warm Daylight Theme](./public/showcase/venue-daylight.png)

### 3. App Store-Style Project Showcase Popup
Click any booth to open its centered showcase modal with multi-image/video carousels, key highlights, Live Demo / Website / GitHub links, builder contact chips, and moderated guestbook comments.

![HackerVally App Store Showcase Modal](./public/showcase/showcase-modal.png)

---

## What You Can Do

- **Zero-Friction Entry & Bilingual UI (`EN | 中文`)**: Drop straight into the hall as a Guest—no sign-up wall—and toggle English / Simplified Chinese anytime.
- **Auto-Expanding 100+ Booth Grid & Smooth Scroll**: Starts at 24 slots and expands dynamically row-by-row as projects arrive; pan freely with mouse wheel / trackpad or walk with `WASD` / Arrow keys / click-to-move.
- **Photo-to-Pixel Avatar Studio**: Snap a webcam selfie or upload a photo (processed **100% on-device** via Canvas—never stored or uploaded) or customize colors and accessories manually.
- **App Store-Style Booths & Media Uploader**: Claim a booth in seconds, upload multiple screenshots & `.mp4` / YouTube / Loom / Vimeo demo videos, add project website + GitHub repo + key highlights, and auto-return your avatar to your booth.
- **Social Hover Cards**: Bind your name, email, `@handle`, and personal website in **Settings**—visitors can hover over your avatar on the map to view and copy your contact info.
- **Live Cheer Rain & Moderated Guestbook**: Send real-time floating emoji bursts (`🔥 🚀 🤯 💚 👏`) and leave persistent comments protected by automated spam/safety filtering.
- **Standalone Bento Share Pages (`/booth/[id]`)**: Every booth gets a public, zero-auth two-column showcase card built to fit cleanly on laptops and mobile alike.

---

## Quick Start

```bash
git clone https://github.com/CookieLau/HackerVally.git
cd HackerVally
npm install
cp .env.example .env.local
```

Configure optional `.env.local` values (runs smoothly with localStorage + `BroadcastChannel` even without keys):

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_key
GEMINI_API_KEY=your_optional_gemini_key
```

If using Supabase, run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor, then start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Vercel

Live production deployment: **[https://hacker-vally.vercel.app/](https://hacker-vally.vercel.app/)**

This repo includes [`vercel.json`](./vercel.json) preconfigured for Next.js (`sin1` region). To deploy your own instance, import the repository on Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and deploy.
