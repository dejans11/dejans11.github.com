# Simin stan publishing

The homepage's **For friends → Simin stan** link opens the running apartment app at **https://dejans11.github.io/friends/sima-stan/**. GitHub Pages serves its exported runtime from this website repository, using the same hosting approach as the games. The source project stays separate at `C:\dev\sima-stan`; the GitHub source-file viewer is not an app hosting URL.

## Refresh the export

The source app must already be built. Its `index.html` loads `dist/plan.js`; `dist` alone is not a complete website. When source changes require a rebuild, run `npm run build` in the source project first. The website exporter does not build or modify that project.

From `E:\dev\dejans11.github.com`, with Node.js 22 or newer:

```powershell
npm run import:sima-stan -- --source "C:\dev\sima-stan"
npm test
npm run verify:sima-stan
```

The exporter selects `index.html`, its linked CSS, the built `dist/plan.js`, `dist/three.LICENSE.txt`, and images referenced by the HTML, CSS and bundle. Unreferenced photos, TypeScript sources, `node_modules`, Git files and development configuration stay outside the export. All runtime bytes except the website HTML remain unchanged.

The public HTML adds the shared analytics loader and content-based query revisions to its CSS and JavaScript URLs. Keep the app's relative paths: its images and bundle resolve beneath `/friends/sima-stan/`. `release.json` records source/public hashes, the source commit when available, and whether the source working tree is dirty. A dirty source flag means this is a working-copy snapshot, not an export reproducible from that commit alone. The current prepared export uses committed source `c2d5d548c8ede931d59eafc4572f4739661c7560` (mobile-friendly 2D and 3D views), confirmed against GitHub with a clean local source checkout.

The root `.gitattributes` disables Git newline conversion for this exported folder, including `release.json`. Keep that rule so runtime hashes remain valid after a Windows checkout and after publication.

The exporter validates the referenced files and checks they remain unchanged while it reads them. It stages a complete replacement before changing the managed app folder and retains recovery files if restoring an interrupted replacement fails. Edit the source and re-export; do not hand-edit the managed public copy.

## Preview and verify

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080/, select **Simin stan**, and confirm it opens http://127.0.0.1:8080/friends/sima-stan/ in a new tab. The app should show its apartment plan and controls; styles, script and referenced images must load. Stop the preview with Ctrl+C when finished.

On phones, select a tool tab to open its panel; the panel heading and arrow expand or collapse it. The overflow menu provides original-plan, import and export actions. These mobile controls are part of the source app and are retained by the website export.

For HTTP verification against that preview:

```powershell
npm run verify:sima-stan -- --url http://127.0.0.1:8080/friends/sima-stan/
```

The verifier compares the app route, every runtime file, release manifest and homepage link against the prepared export. It does not run 3D walkthroughs, change browser saves, rebuild the source, commit or push. Extended interactive testing is a separate activity.

Layouts, measurements and personal designs save in the browser. Local previews and the published site use separate browser storage. Use the app's backup/export and import controls to move saved work before switching devices or clearing browser data. Hosting does not add accounts, cloud saves or synchronization.

## Publish

Obtain approval for the current changes before creating a commit. Then identify this repository (`dejans11/dejans11.github.com`), branch (`master`) and every unpublished commit, and obtain explicit approval of that specific push. An export, a commit request, or an earlier push approval does not publish this app.

After the approved push and successful GitHub Pages deployment:

```powershell
npm run verify:sima-stan -- --url https://dejans11.github.io/friends/sima-stan/
```

Confirm the homepage link opens the app rather than GitHub source. Its production pageview uses the existing Umami website entry. The tracker receives no room selections, measurements, photos, saved layouts or designs. Local previews and the original source/offline app do not send website analytics. See [analytics maintenance](ANALYTICS.md) and the [visitor privacy notice](../privacy.html).
