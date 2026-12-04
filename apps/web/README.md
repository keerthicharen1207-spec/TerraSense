# TerraSense Web App (`apps/web`)

This workspace runs the live interactive TerraSense PWA directly at the root (`src/`, `server.ts`, `vite.config.ts`) for instant preview on port 3000, while mirroring the Vercel + Next.js App Router deployment target described in the blueprint.

To deploy to Vercel using the bundled frontend:
- Build command: `npm run build`
- Output directory: `dist`
- API proxy rewrite: configured in `infra/vercel.json` pointing `/api/*` to the FastAPI backend on Render/Railway.
