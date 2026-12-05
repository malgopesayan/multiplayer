# Bachelor Nights — Chai & Chaos

A lightweight desktop-first 3D browser multiplayer prototype. React + TypeScript + Babylon.js, Python FastAPI WebSockets, optional Firebase Authentication / Firestore. All artwork is original procedural geometry.

## Start locally (no external credentials)
Install Python 3.11+ and Node 20.19+ or 22.12+. In one terminal:
```
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```
In another:
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 in two independent browsers/private windows. Enter names, create a room, share the code, join, then host starts. For LAN testing, bind both servers to 0.0.0.0, set VITE_API_URL to the backend LAN address, and set ALLOWED_ORIGINS explicitly. Do not expose local guest mode to the public internet.

## Firebase (production)
The supplied Firebase web configuration is public client configuration, not a service-account credential. Copy frontend/.env.example to frontend/.env.local and set VITE_AUTH_MODE=firebase. In Firebase Console enable Anonymous Authentication and create Cloud Firestore. Deploy firestore.rules using Firebase CLI or the console. Set backend AUTH_MODE=firebase, FIREBASE_PROJECT_ID=game-fcf84, ALLOWED_ORIGINS to the exact website origins, and provide Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS points to a service account JSON kept OUTSIDE git, or use workload identity). Grant only required Firebase/Firestore permissions. Never put admin private keys into frontend or repository. Anonymous users can lose identity after browser data is cleared; account linking is future work. Firebase web API key alone does not grant server permissions. Disable local guest mode for public deployment. Firestore stores completed session recaps per user; live movement remains in server RAM. Firebase operations have not been verified against a live project.

## Controls
WASD / arrows: walk or drive. Shift: sprint. Drag mouse: orbit camera. E: open nearby interaction menu. F: mount or dismount nearby motorcycle. Use on-screen interaction buttons or mobile directional buttons. Chat with the room. Follow the minimap to apartment, chai stall, police post, cafe, club, garage, forest and hilltop. Host can finish at sunrise; game clock advances from 9 PM over 45 minutes. Random events start periodically after entry. All players must return to hilltop to finish early. Adult-themed fictional actions can be disabled by host at creation.

## What's included
Guest lobby, six-character room code, up to eight players, server-authoritative movement, simple collision, arcade bikes, shared world clock, chat, proximity interactions, tea and food, simulated adult activities, NPC date / proposal with acceptance or rejection, police encounter, puncture, rain, argument and optional sparring, hilltop finale, calculated recap, reconnect with same tab identity, basic responsive controls, Firebase integration for identity and session history.

## Scope and limitations
This is a first playable prototype, not a finished GTA-scale game. No full interiors, rigged character animation, physical suspension, proximity voice, cars, passengers, external AI, long-term account linking, matchmaking, advanced anti-cheat or scalable room sharding yet. Simplified physics and NPC dialogue are rule-based. No Havok dependency is needed for this version. A single process owns all active rooms; restarting it loses live room state. Guest mode is local development only. Use TLS, WSS, explicit origin configuration, one worker, abuse controls and load testing before public deployment. No real alcohol/tobacco purchases or real money. All characters are fictional adults.

## Tests
```
cd backend
pip install -r requirements-dev.txt
pytest -q
cd ../frontend
npm install
npm run build
```
GitHub Actions runs these checks when enabled. A manual two-browser 3D smoke test is still required. Do not claim production readiness until testing on target devices.

## Deployment
Build frontend with npm run build and serve dist/ using Firebase Hosting or static hosting. Deploy backend as a long-running single-worker ASGI service with HTTPS/WSS; set VITE_API_URL to that backend URL at build time. Firebase Hosting alone cannot host the Python server. See .env examples.

## Version 2: handling and living city
Camera-relative walking, acceleration, jump/gravity, directional motorcycle steering, throttle/reverse/brake, collision substeps, rain speed reduction and tyre punctures. Press C to recenter camera. Nine server-simulated NPCs patrol or staff venues; approach and select Talk. Gold map ring indicates active objective. Existing multiplayer and Firebase setup remain unchanged. Physics is still arcade, not rigid-body suspension; NPC dialogue remains scripted. Both Render services must deploy the same revision.

## Version 3 graphics
Choose Low, Medium or High on the entry screen. Build and dev scripts download pinned CC0 GLB models into frontend/public/models (manifest and licensing details in that folder). The downloads are best effort, validated for GLB headers; check build logs for missing files. When downloads and loading work, pedestrians use rigged idle/walk animations and bikes use detailed static models. Riding poses still use original geometry. Original textured roads, paved sidewalks, facade details, skyline, detailed fallback bikes, nearby street lighting, glow and high-quality shadows work without the downloaded assets. The server map and collision bounds remain unchanged. No new backend environment variables required. Actual model orientation, visual quality and frame rate need browser testing.

## V4 — Original procedural audio
The frontend uses Web Audio synthesis only: no recordings, sample packs, copyrighted song excerpts, external music service or audio downloads. Original location-sensitive score, engine RPM and gear pitch, distance/pan for nearby riders, footsteps, rain/wind, forest chirps, traffic ambience, interaction and challenge cues. H plays a local bike horn; volume, music and sound preferences are saved in localStorage. Audio unlocks on a user gesture and mutes in hidden tabs. Audio rendering and sound mixing are local per player, not streamed through the server. No voice acting or multiplayer horn messages yet. Verify listening quality, autoplay and device compatibility in a browser. Original synthesis is designed to avoid third-party music licensing; no legal guarantee of copyright status is made.

## V5 — Adult NPC relationships and encounters
Six adult women NPCs have distinct scripted personalities; the room now contains 13 regular NPCs. Approach a pink map marker, chat to earn trust, ask for a date, and propose. Acceptance starts an exclusive walking companion; the companion waits when riding and can leave if too far away. Rejection and a scripted slap end that interaction, with no ability to retry or attack the woman. Riya is in a relationship; a proposal can trigger her boyfriend's confrontation. Choose peaceful resolution, leave, or non-graphic arcade sparring with punch (J), block (K), opponent HP, cooldowns and win/loss. Multiplayer state and outcome validation are server-authoritative; no weapons. Existing GLB character models are reused; dramatic emotes use simplified procedural poses. No actual AI dialogue, new bespoke models, motorcycle passenger or cinematic animations yet. New backend and frontend deployment required. Run backend pytest and frontend npm build; browser testing remains required.

## V6 — Guided night, local crowd and camera
Nine shared server-validated missions, rewards and ride progress. Random events remain side challenges. Up to 34 decorative people on Medium/High, 14 on Low; only nearby venue groups are enabled and Low crowds stay still. Background couples and dance crowds are decorative, not interactive NPCs; existing dating NPCs remain interactive. Two reused street lights plus one local venue light, static glow pools on nearby venues, DJ booth, speakers and animated dance floor. C aligns behind player; V cycles Follow/Wide/Close, mouse drag pauses bike camera auto-follow, wheel zooms. Camera checks building bounds and reduces distance to avoid clipping. FPS readout and automatic resolution reduction on Low/Medium when sustained FPS is low. Venue ambience and mission-completion cues. No new asset downloads, no new server crowd simulation, no new API. Performance and camera behavior need testing on real devices; frame rates not guaranteed. Deploy both frontend and backend.

## V7 — Combat view and NPC dialogue
Combat uses a compact bottom-right HUD; other gameplay cards and chat hide during encounters. J accepts/punches, K blocks, L calms, Esc leaves. Notices fade automatically and don't capture gameplay clicks. NPC responses include browser speech synthesis, typed keyword-based dialogue, subtitles, voice toggle and proposal reactions. Accepted proposals briefly focus the camera and display hearts; rejection and rivals use short non-blocking visual/audio cues. Camera frames nearby combatants. Lower dynamic light intensity, smaller labels and static venue furniture. Browser voice availability, model appearance and runtime performance vary; no paid API or additional plugin. Deploy frontend and backend together.
