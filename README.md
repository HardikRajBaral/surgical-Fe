# surgical-fe

React 19 + TypeScript + Vite + Tailwind frontend for the Surgical ERP.

## Local development

```bash
npm install
npm run dev
```

The Vite dev server proxies `/api` and `/health` to the backend at
`http://localhost:4000` (see `vite.config.ts`), so **surgical-BE must be
running**.

## Authentication

- `/login` is the only public page; everything else is protected.
- Access + refresh tokens are stored in `localStorage`.
- `src/lib/api.ts` attaches the access token and transparently refreshes it
  once on `401` before replaying the request.
- A failed refresh clears the session and redirects to `/login`.

## Scripts

| Script            | Description                    |
| ----------------- | ------------------------------ |
| `npm run dev`     | Start the Vite dev server      |
| `npm run build`   | Type-check and build to `dist/`|
| `npm run preview` | Preview the production build   |
| `npm run lint`    | Run Oxlint                     |

## Deploy to Vercel

1. Import `HardikRajBaral/surgical-Fe` in Vercel.
2. Framework preset: **Vite**. Build: `npm run build`. Output: `dist`.
3. Set `VITE_API_BASE_URL` to the deployed backend origin, e.g.
   `https://surgical-be.onrender.com` (no trailing slash).
4. Deploy.

`vercel.json` rewrites all routes to `index.html`, so deep links such as
`/login` and `/inventory` work. If you use a custom domain, update
`VITE_API_BASE_URL` and the backend's `CORS_ORIGIN` to match.
