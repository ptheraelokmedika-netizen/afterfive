# AFTER FIVE POS

A simple cafe POS built with React, TypeScript, and Vite. The app starts with empty data so menu categories, menu items, promos, settings, and orders can be entered by the cafe team.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL shown in the terminal.

## Build

```bash
npm run build
```

The production build is created in the `dist` folder.

## Preview production build

```bash
npm run preview
```

## Deploy to Vercel

Install and use the Vercel CLI:

```bash
npm install -g vercel
vercel
vercel --prod
```

Recommended Vercel settings:

- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`

The included `vercel.json` sets the same build command, output directory, and a fallback rewrite to `/index.html`.

## Data storage note

This version does not use a database or server. All POS data is saved in the browser with `localStorage`, including:

- menu categories and menu items
- promos
- settings and receipt options
- uploaded logo as base64 data
- held orders and transaction history

Because data is stored per browser/device, use **Export Backup JSON** regularly and import it again when moving to another browser or computer.
