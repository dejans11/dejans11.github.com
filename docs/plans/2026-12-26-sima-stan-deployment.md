# Simin stan deployment plan

**Goal:** Host the existing apartment app at `/friends/sima-stan/` and open it from the homepage's For friends section.

**Approved scope:** The user requested the same static-export hosting used by the games, with updated links and documentation. Keep the pending profile stylesheet cache fix.

**Approach:** Read the already-built app in `C:\dev\sima-stan`. Export only its browser runtime and referenced images into this website. Preserve the source and unrelated website documentation edits. Use the shared production-only analytics loader and retain the Three.js licence. Record file hashes and whether the source working tree contains unpublished changes.

- [x] Add and test a repeatable runtime exporter and read-only release verifier. Reject missing assets or paths outside the source; validate before replacing an existing export.
- [x] Export the app and update the homepage link, README, publishing and analytics documentation. Keep the app's relative resource paths and version its entry assets for browser caches.
- [x] Verify file hashes and local HTTP routes. Make only a short, headless check of initial app loading; leave extended 3D and walkthrough testing to a separately approved run.
- [ ] Present the prepared changes for commit approval. After committing, identify the exact repository, branch and commits and obtain specific push approval. Verify the Pages deployment and live app after the approved push.

No commit or push is authorized by this plan. Source builds and source-repository commits are outside this website export.

## Preparation evidence

- All 47 website tests pass, including the Windows fresh-checkout regression. The existing Footsi release verification also passes, and the four game exports remain unchanged.
- Exported 49 runtime files plus `release.json`; only the 26 images referenced by the prepared runtime are included.
- Local HTTP verification matched the app route, all runtime files, release manifest and homepage link against their recorded hashes.
- A headless browser opened the app from the homepage in a new tab, loaded its initial view and switched to the 2D plan. No page errors, failed runtime requests or local analytics requests occurred. The browser and preview server were closed afterward.
- Review identified Windows newline conversion as a hash-integrity issue. A scoped `.gitattributes` rule preserves exported bytes; a fresh-checkout regression check covers it without creating any test commits.
- Refreshed the export from GitHub-confirmed source commit `c2d5d548c8ede931d59eafc4572f4739661c7560` with a clean source working tree. The refreshed inputs are `index.html`, `dist/plan.js` and `mobile.css`; the exporter regenerated public hashes and cache revisions. All six exporter tests and the bundle syntax check pass after the refresh. Later source changes require another deliberate export.
- The refreshed snapshot also passes local HTTP verification for all runtime files. A short headless check loaded it at desktop width and displayed the 2D plan at 375 px with no horizontal overflow, JavaScript errors, failed runtime requests or analytics requests. The temporary browser and preview server were closed.
