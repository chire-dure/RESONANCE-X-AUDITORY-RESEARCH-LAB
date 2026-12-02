# RESONANCE X v0.1.0

A browser-based auditory perception research prototype built with React, Vite, and the Web Audio API.

## Features
- Six synthesized stimulus categories: nature-inspired ambience, pure tone, binaural beat, pink noise, white noise, and amplitude-modulated tone.
- Conservative software output gain cap (20%) and dynamics compressor.
- Randomized within-person experimental sequence.
- Five 0–10 subjective response items after each condition.
- Local browser storage, descriptive response dashboard, CSV export, and local data deletion.
- No backend, account, cloud database, or external API required.

## Requirements
- Node.js 18 or newer (Node 20 LTS recommended).
- A modern browser with Web Audio API support.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

## Production build

```bash
npm run build
npm run preview
```

The production files are generated in `dist/`.

## Deploy to Vercel
1. Push this folder's contents to a GitHub repository (`package.json` must be at the repository root; do not upload `node_modules` or `dist`).
2. On vercel.com choose **Add New > Project**, import the repository, and keep the detected **Vite** settings (build command `npm run build`, output directory `dist`).
3. Click **Deploy**. Every later push to the main branch redeploys automatically.

Audio needs a secure context (HTTPS), which Vercel provides by default.

## Important scientific and safety limitations
- The nature-inspired condition is synthesized ambience, not a field recording.
- Binaural beat settings define the difference between two stereo tones. They do not measure or guarantee brainwave entrainment.
- The app does not measure EEG, diagnose mental-health conditions, or provide treatment.
- Subjective ratings are exploratory self-reports, not a validated psychological instrument.
- The 20% software gain cap is not a calibrated sound-pressure limit. Actual loudness depends on the device, operating-system settings, headphones, and hardware.
- Start at a low device volume. Stop if uncomfortable. Do not use while driving or doing tasks requiring attention.
- For formal research involving human participants, obtain instructor/institutional ethics guidance and informed consent before recruitment or data collection.
- Data are stored in the current browser's localStorage. Clearing browser site data may erase them. Export CSV to keep a separate copy. Do not enter names or sensitive personal information.

## Project structure

```text
resonance-x/
├── index.html
├── package.json
├── README.md
└── src/
    ├── App.jsx       # screens, experiment flow, questionnaire, dashboard
    ├── audio.js      # Web Audio API synthesis and stop/volume handling
    ├── main.jsx      # React entry point
    └── styles.css    # responsive hybrid research-lab interface
```

## Prototype status
Version 0.1 is an educational proof of concept. It is not a validated research instrument or medical device. Before formal data collection, review the experimental protocol, consent language, safety plan, and data-handling process with the course instructor.
