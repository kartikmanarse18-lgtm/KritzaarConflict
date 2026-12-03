# Kritzaar
Conflict news from many outlets, grouped by story, with each outlet's own wording, media and links to the originals.
Free to run. No API keys. No LLM. Node 18+, zero dependencies.

## Option 1: your computer (live, updates every 2 minutes)
    node server.js
Open http://localhost:3000. The page updates itself: a "New updates available" button appears the moment a feed changes,
and stories you haven't seen are marked New or Updated. Change speed with POLL_SECONDS (minimum 30).

## Option 2: free always-on website (no server, runs while your computer is off)
1. Create a GitHub repository and upload everything in this folder.
2. Settings > Pages > Source: GitHub Actions.
3. Actions tab > "Update Kritzaar" > Run workflow.
GitHub then refreshes the news about every 10 minutes (its fastest free schedule; runs can be a few minutes late) and
publishes it at https://YOUR-NAME.github.io/YOUR-REPO/. The open page checks for changes every minute.

## Option 3: any free Node host (Render, Railway, Fly.io) running `node server.js` for the 2-minute live mode.

Add or remove outlets in sources.json (any RSS or Atom feed). Failing feeds back off automatically and show as "down".
