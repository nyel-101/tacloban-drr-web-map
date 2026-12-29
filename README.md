# Tacloban DRR — Flood & Evacuation Web Map

A complete, offline-ready **Progressive Web App (PWA)** designed to help Tacloban City residents locate safe evacuation centers, view flood/storm-surge risk zones, submit live road/flood reports, call emergency hotlines, and manage a bilingual (English / Waray-Waray) Go-Bag checklist.

## Included Features
- **Interactive Hazard & Evacuation Map** (Leaflet.js + OpenStreetMap / CARTO Dark tiles)
- **Evacuation Center Finder** with live capacity badges (`OPEN`, `NEAR FULL`, `FULL`), barangay search, and **Nearest Center** GPS routing
- **Crowdsourced Live Reporting** (Flooded Road, Fallen Tree/Pole, Blocked Drain, Damaged Bridge) with depth selector, confirmation upvotes, and persistent `localStorage`
- **One-Tap Emergency Hotlines** + **Copy GPS Location** button for rescue messages
- **Bilingual Go-Bag Preparedness Checklist** with progress bar saved offline
- **Barangay / Admin Moderation Panel** (Default demo PIN: `2027`) to update the Broadcast Alert Banner, change center statuses, and verify/resolve reports
- **Offline-First PWA** (`manifest.json` + `sw.js`) + **Lite Mode** map tile toggle

## How to Run Locally
1. Extract `tacloban-drr-web-map.zip`.
2. Open the folder in VS Code and run with **Live Server**, or via Python:
   ```bash
   python -m http.server 8000
   ```
3. Visit `http://localhost:8000`.

## Free Deployment (Vercel / GitHub Pages)
- **Vercel:** Drag and drop the folder or push to a GitHub repo and import into Vercel (zero build command needed).
- **GitHub Pages:** Upload files to a repo -> **Settings > Pages > Deploy from main branch**.

## Connecting Real-Time Cloud Backend (Optional Next Step)
Currently, state persists in `localStorage` so the app works immediately with zero setup. To share live reports across all residents simultaneously, replace `saveState()` / `loadState()` in `app.js` with **Firebase Cloud Firestore** or **Supabase**.
