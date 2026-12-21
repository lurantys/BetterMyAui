# Jenzabar+ submission checklist

[Public repository](https://github.com/lurantys/BetterMyAui) · [Cloudflare deployment](https://bettermyaui.n-random-battle.workers.dev/) · [Two-page report](Jenzabar-Plus.pdf)

## Review on 18 December 2026

- [x] Public GitHub repository returned HTTP 200. Local and remote main matched at application revision `fa696af` before documentation edits. Tracked files include the React pages, all three API handlers, academic datasets, lockfile, tests and Worker configuration. History retained.
- [x] The report covers the problem, audience, solution, features, stack, architecture and trade-offs, model integration, usability and individual contributions. Both A4 pages were rendered and inspected. Text is selectable, fonts are embedded and each page links to GitHub and Cloudflare.
- [x] GitHub Markdown API accepted the README. Local assets use relative paths. Technology marks come from Simple Icons v14. AUI marks come from the application's brand directory.
- [x] Only the example dotenv file is tracked. Targeted scans for common NVIDIA, GitHub and private key patterns found no matches in the inspected source or history. This is not a comprehensive secret audit.
- [x] All 12 Node regression tests passed. Advisor tests use a test key and controlled responses. Live API results below are separate.

## Human usability sessions

The team reported that current AUI students and classmates from the BCG UI/UX bootcamp went through onboarding, imported transcripts, generated degree plans and asked Advisor about coursework. Feedback focused on action visibility and continuing tasks across pages. Relevant changes include Home transcript upload (`862db6d`) and shared navigation (`74f0267`). The team supplied no participant count, completion rates or measured before-and-after comparison.

## Browser and API evaluation

Chrome automation used a fresh profile and synthetic academic data. The desktop viewport was 1320 × 820. The schedule and profile were seeded directly in browser storage. No student transcript was used for this run.

| Task | Observed result |
| --- | --- |
| Open Home, Schedule, Catalog, My Career, Degree Plan and Advisor | All returned 200 without login. |
| Search Catalog for CSC | Results narrowed from 652 to 51. |
| Compare records across pages | Four courses appeared on Home and Schedule. My Career and the audit showed 13 credits in progress. |
| Generate a Computer Science plan via API | HTTP 200 with a term-by-term draft. An empty object returned 400 with guidance. |
| Ask Advisor about CSC 2302 via API | HTTP 200 with title, credits and prerequisite. This does not independently identify the deployed model. |
| Check mobile Advisor | At 390 × 844 the document was 390 px wide, the composer was present and Tab reached navigation. |

**Heuristic observations.** The shared sidebar keeps core destinations in a consistent order. Setup shows progress and offers a skip action. On mobile, “Degree Plan” shortens to “Plan”, which may reduce recognition. The partial keyboard check does not establish accessibility conformance.

**Evaluation limits.** Use Cloudflare. The Vercel address listed in GitHub's About field returned 503 for Advisor. Browser storage is specific to the origin and profile. Live availability and NVIDIA quota can change. The automated review did not exercise a real transcript, a full manual save cycle or screen readers.

## Rebuild the report

The three activity maps cover 15 November through 16 December 2026, ending at application revision `fa696af`. Run `python docs/activity.py` with full Git history to regenerate them. GitHub commit metadata maps author aliases to accounts. Read left to right, with November 15–30 on top and December 1–16 below. Cells show 0, 1, 2–3, 4–7 or 8+ authored commits per day (author date, including merges). Counts describe activity only. Design, testing and collaboration extend beyond Git history. Avatars come from GitHub profiles and the PDF.js mark from the Mozilla PDF.js project site.

With Google Chrome, Arial and Python installed, run from the repository root:

```sh
python -m pip install playwright pymupdf pillow
python docs/build.py
```

Edit [the print layout](report.html) or [the vector diagram](assets/architecture.svg), then rebuild. The script writes the PDF and a [two-page proof](preview.png). The PDF uses embedded local assets and needs no network connection to read.
