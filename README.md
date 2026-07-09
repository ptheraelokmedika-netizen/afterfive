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
- Environment Variables:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`

The included `vercel.json` sets the same build command, output directory, and a fallback rewrite to `/index.html`.

## Optional Supabase setup

The app is Supabase-ready but does not require Supabase. If the env variables are empty, it runs in local-only mode.

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Copy `.env.example` to `.env.local`.
4. Fill in:

```bash
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

5. Restart the local dev server.
6. In the app, open `Pengaturan > Data` and use:
   - `Sync local to Supabase`
   - `Pull Supabase to local`

Never place a Supabase `service_role` key in Vite env variables or frontend code.

## Data storage note

This version does not use a database or server. All POS data is saved in the browser with `localStorage`, including:

- menu categories and menu items
- promos
- settings and receipt options
- uploaded logo as base64 data
- held orders and transaction history

Because data is stored per browser/device, use **Export Backup JSON** regularly and import it again when moving to another browser or computer.

When Supabase env variables are configured, the app can sync a local backup snapshot to Supabase while still keeping browser localStorage as a fallback/cache.
