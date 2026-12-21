<p align="center"><img src="public/assets/brand/favicon.png" width="64" alt="AUI"></p>
<h1 align="center">Jenzabar+</h1>
<p align="center">Plan your next semester at Al Akhawayn University in Ifrane.<br>See how each course fits your week, your GPA and your degree.</p>
<p align="center"><strong><a href="https://bettermyaui.n-random-battle.workers.dev/">Open the live app</a> &nbsp; · &nbsp; <a href="docs/Jenzabar-Plus.pdf">Two-page project brief</a> &nbsp; · &nbsp; <a href="docs/verification.md">Evaluation notes</a></strong></p>
<p align="center"><img src="https://img.shields.io/badge/Next.js-16-171717" alt="Next.js 16"> <img src="https://img.shields.io/badge/React-19-087996" alt="React 19"> <img src="https://img.shields.io/badge/Cloudflare-Workers-b64b09" alt="Cloudflare Workers"></p>

![Weekly dashboard with four courses and a setup checklist](docs/assets/week.png)

## From transcript to timetable

A class can fit an empty hour and still be the wrong choice for a degree. Jenzabar+ lets AUI students check what they have passed, what they still need and when a course fits before committing to a plan.

1. **Build a record.** Import an unofficial transcript PDF from Home or enter courses manually. My Career distinguishes earned and in-progress credits and supports GPA simulations.
2. **Find a course.** Search the 2024–2025 catalog by code or title, filter by level or discipline and inspect prerequisites.
3. **Arrange the week.** Add recurring meetings to Schedule, then review the week on Home.
4. **Plan ahead.** Audit requirements across seven supported programs. Compare drafts, adjust the course load and confirm a plan.
5. **Ask Advisor.** Discuss prerequisites, compare classes or request changes to a draft.

| Weekly schedule | Computer Science degree audit |
| --- | --- |
| ![Calendar with recurring classes](docs/assets/schedule.png) | ![Requirements and planning controls](docs/assets/audit.png) |

Screenshots use a synthetic record on the live app. Explore [catalog search](docs/assets/catalog.png) and [My Career](docs/assets/career.png) at full size.

**Try it without a transcript.** Open Catalog, search for `CSC 2302` and ask Advisor which course it requires. In My Career, choose Computer Science, then open Degree Plan. No sign-in is required. Use the same browser profile to return to saved work.

## Architecture

![Student browser and local storage connected to Next.js routes on Cloudflare Workers, with optional NVIDIA inference](docs/assets/architecture.svg)

A modular monolith keeps the React pages, route handlers and academic rules in one Next.js release. The [planner](src/lib/degree-planner.ts) and [prerequisite checks](src/lib/prerequisites.ts) can be tested separately from the interface. Stateless handlers can process independent requests, but changing bundled academic data requires redeployment.

| Layer | Implementation |
| --- | --- |
| <img src="docs/assets/react.svg" width="18" alt=""> Interface | React 19, Tailwind CSS 4 and FullCalendar. PDF.js extracts transcript text in the browser. |
| <img src="docs/assets/typescript.svg" width="18" alt=""> State | TypeScript [store](src/lib/store.ts), localStorage and BroadcastChannel. Clearing site data removes saved work. There is no account database or cross-device sync. |
| <img src="docs/assets/nextdotjs.svg" width="18" alt=""> Server | [App Router handlers](src/app/api) search the bundled catalog, audit degrees and handle advising requests. |
| <img src="docs/assets/cloudflare.svg" width="18" alt=""> Hosting | OpenNext packages Next.js for a [Cloudflare Worker](wrangler.jsonc) with static assets. |

### How Advisor uses AI

The browser posts a question, chat history and academic context to `/api/advisor`. The server applies advising rules and can send context including grades and course history to NVIDIA’s chat completions API. Local storage does **not** imply that advising stays on the device.

For [degree generation](src/lib/ai-degree-plan.ts), the model suggests preferred course codes from requirement options. The planner constructs terms using academic rules. If inference fails, planning continues with selected options and recognized codes. Review drafts against the applicable catalog before registration. The app does not enroll students.

## Run locally

Use Node.js 22 LTS and npm. From a terminal:

```sh
git clone https://github.com/lurantys/BetterMyAui.git
cd BetterMyAui
npm ci
npm run dev
```

Open `http://localhost:3000`. For model access, copy [.env.example](.env.example) to `.env.local`, set the server variables below and restart Next.js.

| Variable | Purpose |
| --- | --- |
| `NVIDIA_API_KEY` | Required for model-backed answers and preference interpretation. Keep it server-side. |
| `NVIDIA_MODEL` | Optional override. Defaults to `nvidia/nemotron-3.5-lightning-30b-a3b`. |

### Checks and deployment

```sh
node --import tsx --test scripts/*.test.ts
npm run lint
npm run build
```

The test suite covers transcript grade handling, prerequisite decisions and Advisor behavior. For a Workers preview use `npm run preview`. To publish, authenticate Wrangler, configure the Worker secret with `npx wrangler secret put NVIDIA_API_KEY`, then run `npm run deploy`. The [deployment script](scripts/deploy-worker.mjs) temporarily moves local dotenv files out of the build and checks the generated environment before upload.

## Team

| Al Akhawayn University in Ifrane | Selected contributions |
| --- | --- |
| Aymen Nhaila | Built the core frontend and backend, including the catalog, scheduling, GPA tracking, transcript parser, Student Advisor and degree planner. Configured Cloudflare deployment. |
| Kawtar Ziadi | Degree requirement datasets, shared sidebar and Home transcript upload |
| Mohammed Youssef Chafiki | Guided setup, transcript grade conversion and passing-grade prerequisite checks |

[Editable report](docs/report.html) · [PDF builder](docs/build.py) · [Verification and reproduction](docs/verification.md)
