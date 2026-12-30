# CampusPDF
Local-first PDF editor built with Next.js App Router. Use Node.js 24 LTS and npm.

```powershell
npm ci
npm run dev
```

Visit http://127.0.0.1:3000 and select **Start local session**. This Free development session is available only on loopback without auth configuration. It is not a private account: all local sessions in the same browser profile share a draft. Use a separate profile on shared devices. Sign-out does not delete local data.

## Edit and export

The starter document has three editable pages. Select a layer to edit it or drag it on the page. Use **Open PDF** to replace the draft, **Merge** to append another PDF, or the new document icon for a blank page. Each PDF must be smaller than 10,000,000 bytes and unencrypted. Imported page content stays in the background; changes are overlays, not edits to source text. Choose **Signature** for a signature image or **Draw** for freehand marks. Math accepts a limited TeX subset. Font availability depends on the device.

Ctrl/Cmd+Z undoes; add Shift to redo. Arrow keys nudge, Delete removes an unlocked layer, Escape clears selection. The current draft is automatically saved in IndexedDB. Wait for the saved indicator before closing; use only one tab per draft.

**Export PDF** downloads locally. Leave the range empty for all pages or enter `1,3-5`. Repeat with different ranges to split. Overlay pixels are rasterized. Flatten also rasterizes the underlying page and removes selectable text. Neither mode is secure redaction or a cryptographic signature. Rewriting can invalidate existing signatures and lose forms, navigation, or other interactive behavior. Keep the original.

## Hosted setup

In Vercel, connect the `main` branch with the repository root (`.`) as Root Directory. Use the Next.js preset, Node.js 24, and leave the Output Directory override disabled. Do not publish `public` as a static site: `/` is a server-rendered route. If the project was imported before the app existed, redeploy the latest `main` commit after clearing any static output override.

Production does not enable local sessions. Create a Supabase project, apply [control.sql](control.sql) once as migration owner, and configure its email OTP template to include `{{ .Token }}`. Give a private server role schema usage, profile select/insert/update, customer and subscription select, and execute on `campus.pro(uuid,text[])`. Set these environment variables in Vercel or a local `.env.local` before building:

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for email authentication. The server also accepts `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` or the corresponding anon keys.
- `POSTGRES_URL` from Vercel’s Supabase integration for the server-only pooled connection. An explicit `DATABASE_URL` takes precedence. No duplicate variable is needed.
- `STRIPE_PRO_PRICE_IDS` (optional): comma-separated authorized prices. Without matching, fresh subscription records users remain Free.

Use `npm test` for engine tests and `npm run build` then `npm start` for production. The install script copies bundled PDF.js resources to the public directory. Keep install scripts enabled or run `node assets.mjs` before building. The app does not upload PDFs. Stripe synchronization, managed rendering, custom font embedding and cloud project sync are not included.
