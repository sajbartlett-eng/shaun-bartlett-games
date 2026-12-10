# Hosting the app on GitHub Pages

The app is a static site. The workflow in `.github/workflows/deploy.yml` builds it and publishes it. Nothing here needs a server or an account beyond GitHub.

## How it is wired
- The workflow sets the Vite `base` path to `/<repo name>/`, so the app works at `https://<you>.github.io/<repo name>/`.
- The service worker and manifest use relative paths and the page's own scope, so they work under that sub-path.
- Every build gets its own cache name from a hash of the built files. Old caches are deleted when a new version takes over, and the app shows an "Update now" banner when a new version is ready.
- Exercise pictures (from free-exercise-db) are cached on first view and kept for offline use.
- Saved data lives in the browser (IndexedDB) and is not touched by updates.

## Keep personal data out of the repo
The repo is public. `.gitignore` already excludes `docs/profile.md`, `exports/`, files named `*-export*.json` and `daily-app-data*.json`, and `.env` files. Do not put personal notes, exported data or tokens in the repo. Sync uses a separate private repo and the token stays on the device.

## Updating later
Push to `main`. The workflow publishes it. GitHub caches pages for up to about 10 minutes, so give it a moment, then open the app. If a new version is ready it shows a banner at the bottom.
