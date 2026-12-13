# BetterMyAui

BetterMyAui is an academic planning workspace for Al Akhawayn University students. It includes a course catalog, semester schedule, degree plan, GPA tracking with transcript import, and a course planning advisor.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Check a change before deployment

```bash
npm run lint
npm run build
```

For a local Cloudflare Workers preview, run `npm run preview` after the checks above.

## Deployment

The repository includes an OpenNext for Cloudflare setup. `npm run deploy` builds and deploys the Worker through Wrangler. Cloudflare credentials and production secrets are supplied by the deployment environment; the deploy script temporarily removes local dotenv files while building and restores them afterward.

Vercel is not configured by the tracked project files. If this repository is also connected to a Vercel project, check that project's deployment settings and latest deployment status separately before merging. A green local build cannot resolve account or project deployment blocks.
