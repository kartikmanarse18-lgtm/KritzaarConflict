# Kritzaar
Conflict news from many outlets, grouped by story, with each outlet's own wording, media and links to the originals.
Free to run. No API keys. No LLM. Node 18+, zero dependencies.

## What readers get
- Built on the Kritzaar Conflict 2.0 design: home with featured story, article pages with Overview, All perspectives, Who says what, Timeline, Sources, Public discussion and Follow & alerts tabs.
- No AI anywhere. Grouping is keyword-based and can occasionally group or split a story wrongly, so every outlet always shows its own headline and original link for you to check.
- Every story shows all viewpoints side by side, with government-funded outlets marked and links to every original.
- "Today in 60 seconds": the five most widely reported stories.
- Follow a country or keyword. Your "Following" tab shows what is new since your last visit.
- Optional alerts while the tab is open, and a Telegram digest every morning.

## Set up with Cloudflare (free)
How it works: GitHub builds the news every 2 hours and saves it on a branch called `data`. Your Cloudflare site shows the page and reads that data. Cloudflare never rebuilds, so you stay inside its free limits.

1. **GitHub repo:** keep it **Public**. Upload everything from this folder, including the hidden `.github` folder.
2. **Settings > Actions > General > Workflow permissions:** choose "Read and write permissions" and Save.
3. **Settings > Pages:** make sure GitHub Pages is switched off (Source: None). You do not need it.
4. **Actions tab > "Update Kritzaar" > Run workflow.** After 1 to 2 minutes a branch named `data` appears in your repo.
5. **Point the page at your data.** Edit `src/page.src.html` if you want to change the design, then run `node scripts/make-site.js https://raw.githubusercontent.com/YOUR-NAME/YOUR-REPO/data/stories.json` and commit the new `public/index.html`, `site/index.html` and `site/og-image.png`. To switch on the Discover / Games / AI Arena links, fill in the `HUB` line near the top of the script in `src/page.src.html` and rebuild. (The copy in this zip is already set for kartikmanarse18-lgtm/KritzaarConflict. If your repo name differs, edit the web address near the top of `site/index.html` where it says KRITZAAR_DATA_URL.)
6. **Cloudflare:** Workers & Pages > Create > Pages > Connect to Git > pick the repo.
   - Production branch: `main`
   - Build command: leave empty
   - Build output directory: `site`
7. **Important:** in the Cloudflare project, Settings > Builds > Branch control, set Preview branches to **None**. Otherwise every data update would start a Cloudflare build and use up its free monthly build limit.

If your Cloudflare site is a Worker and not Pages, tell me and I will adjust the steps.

## Morning digest on Telegram (optional, free)
1. In Telegram, message @BotFather, send /newbot, follow the prompts, and copy the bot token.
2. Open a chat with your new bot and send it any message. Then open
   https://api.telegram.org/botYOUR_TOKEN/getUpdates and copy the number after "chat":{"id":.
3. Repo Settings > Secrets and variables > Actions > New repository secret. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
4. On the Variables tab of the same page, add SITE_URL with your Cloudflare site address.
5. Test it: Actions > "Morning digest" > Run workflow. It then sends at 07:00 India time daily.

## Run it on your own computer instead (every 45 minutes)
    node server.js
Open http://localhost:3000. Speed is set by POLL_SECONDS (minimum 30).

## Structured feed
Each run also writes `conflicts.json` to the `data` branch (id, title, region, status, contextSummary, perspectives, outlets with ownership, first-report flag and proof link), so your other Kritzaar pages can reuse the same data.

## Spoken headlines (free, nothing for readers to download)
Every 2-hour run also speaks the top 10 stories (a short intro plus up to 6 outlet headlines each) with Kokoro-82M, an open-source voice (Apache-2.0), then saves small mp3 files and `audio.json` on the `data` branch. The page streams these clips, so readers install and download nothing. Clips are reused between runs, so only new headlines are spoken. If this step fails, the news still publishes and the page falls back to the device voice. Settings (environment variables in `scripts/audio.js`): `KRITZAAR_VOICE` (default `af_heart`), `KRITZAAR_AUDIO_STORIES`, `KRITZAAR_AUDIO_OUTLETS`.

## Languages and the optional AI voice (all on the reader's device, free)
Readers can pick a language (Hindi, Spanish, French, German, Russian, Chinese, Arabic). The page then shows a machine translation under each headline and summary (the original wording is never replaced) and reads it aloud with the device's own voice for that language. Translation uses open-source Helsinki-NLP opus-mt models through transformers.js, downloaded once per language (roughly 80 to 150 MB) and cached by the browser. A background worker runs all models so the page never freezes. The optional "AI voice" button (English only) uses the open-source Kokoro model for summaries that have no pre-made clip. These downloads come from Hugging Face and the jsDelivr CDN, so they work on your Cloudflare site but not inside the Claude preview.

## Natural voices in other languages, made on GitHub (no download for readers)
`scripts/multilang.js` runs after the English audio. It translates the headlines, briefings and summaries of the current stories into Hindi, Spanish and French (open-source Helsinki-NLP opus-mt models), speaks the top stories with Piper (open-source voices, for example hi_IN-pratham-medium), and saves `tr/<lang>.json` plus the clips on the `data` branch. The page then shows the translation and plays the natural voice instantly. To change languages, edit `KRITZAAR_LANGS` in `.github/workflows/update.yml` (hi, es, fr, de, ru, zh, ar are supported). Anything not covered still falls back to the in-browser translation and the device voice. Errors from this step are written to `audio.json` (`langErrors`).

## Notes
- GitHub runs the schedule every 2 hours, and runs can start a few minutes late. To change it, edit the cron lines in .github/workflows/update.yml.
- Add or remove outlets in sources.json (any RSS or Atom feed). A failing feed backs off and shows as "down".
- Followed topics are saved in each reader's own browser. Alerts only fire while the tab is open.

## Sources used (70 feeds, 18 viewpoint groups)
Outlets funded or aligned with a government are labelled on every story. Reuters and AP are not included because they no longer offer free public feeds.

| Viewpoint group | Outlets |
|---|---|
| India | The Times of India, NDTV, Hindustan Times, The Indian Express, The Hindu |
| Pakistan | Dawn |
| UK | BBC News, The Guardian, Sky News, The Independent, The Telegraph, BBC News (video) |
| US | NPR, CNN, The New York Times, The Washington Post, Fox News, CBS News, ABC News (US) |
| Europe | DW, France 24, RFI, Euronews, DW (video), France 24 (video) |
| Middle East | Al Jazeera, Al Arabiya English, Arab News, Middle East Eye, Middle East Monitor, Al Jazeera (video) |
| Turkey | Anadolu Agency |
| Iran | Press TV, Tehran Times |
| Israel | The Times of Israel, The Jerusalem Post |
| Russia | TASS |
| Russian exile media | The Moscow Times |
| Ukraine | Kyiv Independent, Ukrinform |
| China | Xinhua, CGTN |
| Asia-Pacific | South China Morning Post, CNA, The Japan Times |
| Australia, NZ & Canada | ABC Australia, RNZ, CBC News |
| Africa | Africanews, AllAfrica, Sudan Tribune |
| UN & aid agencies | UN News, ReliefWeb (UN OCHA) |
| Monitors & NGOs | Human Rights Watch, Amnesty International, International Crisis Group, Bellingcat |

Run `node scripts/check-sources.js` to test every feed from your own machine. Wrong or blocked feeds are skipped automatically and shown as down on the site.

## If a GitHub run is slow or stuck
- Only "Update Kritzaar" should run. If you see "pages build and deployment", GitHub Pages is on: turn it off in Settings > Pages.
- Failed on "Publish data branch": Settings > Actions > General > Workflow permissions must be "Read and write".
- A run is stopped automatically after 10 minutes. A normal run takes about 1 to 2 minutes.

## Whole-page translation (Hindi, Spanish, French)

Pick a language in the 🌐 menu and the whole page changes in place, like a browser translator: menus, buttons, labels, filters,
article tabs, quiz, hints and the story text. A "Show original" button switches back.

- Interface text comes from the hand-written dictionary `src/i18n.json` (embedded into the page by `scripts/make-site.js`;
  `{n}` = a number, `{x}` = any text). To add or fix a phrase, edit that file and run `node scripts/make-site.js`.
- Story text comes from `tr/<lang>.json` (made on GitHub by `scripts/multilang.js`); anything missing is translated on
  the visitor's device in a background worker, as it scrolls into view.
- Pages re-rendered later (opening a story, filtering) are translated automatically.

## Audio preparation and resume

Opening a story starts preparing its audio in the background (clips are downloaded, or translated/spoken on the device for
other languages). A small draggable widget shows progress and remembers where you put it. Switching tabs inside a story no
longer stops the reader, and "Listen to this story" continues from where you stopped, or from the first item on screen.
GitHub side: Piper loads each voice once per run (`scripts/piper_batch.py`) and mp3 encoding overlaps with speaking.

## Natural voice only

The reader plays only the natural-voice clips made on GitHub (Kokoro for English, Piper for Hindi/Spanish/French). Parts
without a clip yet are skipped and appear after the next 2-hourly run. Every story now gets a headline and briefing clip
first, then up to 4 outlet lines. Phones never run speech models; they just stream small mp3 files.

## A week of stories, icons, cover art, reading choices

- Stories are kept for 7 days (up to 60) so the page stays full. Natural-voice clips: every story gets headline, briefing,
  up to 5 outlet headlines and 5 outlet summaries (English); Hindi/Spanish/French cover the top 20 stories.
- Emojis were replaced by line icons (see `ICONS` in `src/page.src.html`). Stories without a photo get generated cover art.
- The reader has a "Choose what to read" tray: headline, briefing, outlet headlines, outlet summaries, jump-to, speed, language.

## Workflow layout (faster, safer)

`Update Kritzaar` now has four jobs: **build** (news), **english** and **languages** (run side by side, model downloads
cached between runs), and **publish** (`scripts/merge.js` combines both and removes unused clips). If a voice job fails,
the previous clips and manifest are kept, so a bad run never empties the audio.

## Audio priorities and guards

Clip order: headline + briefing for every story first, then outlet headlines, then outlet summaries (top 30 stories in English,
top 10 in other languages; summaries under 70 characters are skipped). Briefings are capped at ~420 characters and summaries at
~320, cut at sentence ends, so clips stay short. The player pauses briefly between items. `audio.json` records `stats`
(seconds per new clip) and `langStats`; if the clips ever pass 150 MB, `scripts/merge.js` drops summaries, then outlet lines,
of the lowest-ranked stories first.

## Filters, offline saving, status

- Time (24 h / 3 days / 7 days) and Sort (top, newest, most outlets) sit under the region chips; "Reset filters" clears both.
- "Save for offline" on a story keeps its text in the browser and its audio clips in Cache Storage (the "Saved" chip lists them).
  `src/sw.js` (copied to `site/sw.js`) also keeps the page and the latest stories available without a connection, after one visit.
- "System status" (bottom of the page) shows last update, reachable feeds, clip counts and saved items.

## Backup trigger (when GitHub skips scheduled runs)

1. GitHub → Settings → Developer settings → Fine-grained tokens → new token for this repo, permission **Actions: read and write**.
2. On cron-job.org create a job every 2 hours: POST `https://api.github.com/repos/<owner>/<repo>/actions/workflows/update.yml/dispatches`,
   headers `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, body `{"ref":"main"}`.
3. Concurrency is already set, so a manual and a scheduled run never overlap.

## Install, new-since-visit, story navigation

- `src/pwa/` holds the web-app manifest and icons; `make-site.js` copies them to `site/` so phones can "Add to Home screen".
- A "New since your last visit" chip appears for returning visitors; the More-stories rail loads 20 at a time; each story ends with Previous / Next story buttons.
- Discover, Games and AI Arena stay hidden until you set their links in `HUB` (in `src/page.src.html`).

## Layout fixes and comfort features

- The main story's photo is now a banner at the top of its card (it used to be drawn full-size behind the card on phones). Outlet photos are height-limited too.
- The home page keeps your scroll position when you come back from a story; a back-to-top button appears after scrolling; a Share button (native share sheet) appears where the browser supports it; loading shows placeholders instead of a blank page.

## Worth-the-visit additions

- **Today at a glance**: top five stories, live counts, and a one-tap 60-second spoken briefing.
- **Where coverage differs**: stories where government-funded/aligned and independent outlets word the same event differently.
- **7-day activity bars** on each region tile; stories you opened are marked with a check and dimmed.

## Story timeline, blind spots and morning digest

- **How the story spread**: a strip of dots on each story's Compare tab, one per outlet, placed by publish time. Amber is government-funded or aligned, blue is anything else. Tap a dot to jump to that outlet.
- **Blind spots**: says when only state outlets, or no state outlet, has reported a story, or when few viewpoint groups have. Home cards get a "State outlets only" tag in that case.
- **Morning digest**: `scripts/digest.js` writes `digest.json` and `digest.xml` (RSS, top 5 stories, 14 days of history) on the `data` branch. Subscribe to `https://raw.githubusercontent.com/kartikmanarse18-lgtm/KritzaarConflict/data/digest.xml` in any RSS reader.
- **Optional Telegram**: create a bot with @BotFather, then add repository secrets `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (Settings, Secrets and variables, Actions). The digest is sent at most once a day, after 07:00 IST. Without the secrets nothing is sent.

## Tools section

Home page, "Tools": compare two outlets, outlet profiles (tap any outlet name), region map, my topics, reading history, playlist, weekly recap, glossary, offline bundle, drive and sleep mode, how ranking works. Article pages also get a wording heatmap, "Why this ranks here", "Terms used in this story", "Add to playlist" and "Report a mistake" (opens a prefilled GitHub issue). Everything is computed in the browser from the data already loaded; history, playlist and topics stay in the browser only. Not included: server push notifications (they need a paid server); the Telegram digest covers that need.

## War of words

`scripts/politics.js` (a non-blocking workflow step) pulls real, attributed political exchanges per country (Google News search for phrases like "slams", "hits out", "mocks" about opposition parties, 12 countries) and the top daily posts of two meme subreddits, into `politics.json` on the `data` branch. The page shows the latest on the home page and all by country at `#tool-war`. Reddit posts can be shown in place with Reddit's own embed; videos play in embedded players. Kritzaar writes none of the text and ranks only by time. Edit the `COUNTRIES` and `MEMES` lists at the top of the script to change coverage. These feeds could not be tested from the build sandbox, so check the Actions log line starting "politics:" after the first run.

## Automatic runs

The workflow now runs by itself in three cases: every 2 hours (when GitHub's scheduler is on time), whenever you commit a change to `src/`, `scripts/`, `core.js`, `sources.json`, `site/` or this workflow file on `main`, and when you press "Run workflow". Uploading several files one after another starts at most one queued run after the current one. It never loops, because the workflow only writes to the `data` branch, not to `main`. If GitHub's 2-hourly schedule is late, the backup trigger section above still applies.

## Search engines (SEO)

What is built in:
- A full `<head>` on the home page: title, description, keywords, canonical, robots, Open Graph and Twitter cards, JSON-LD (WebSite, Organization, FAQ), RSS link and font preconnects. The page title and description also update as people open stories and tools.
- `robots.txt` and `sitemap.xml`.
- **Real pages for every story.** Search engines ignore the `#story-...` part of an address, so the app alone would be one page to Google. `scripts/seo.js` (run daily by `.github/workflows/seo.yml`, and once when you upload it) writes a plain page for the top 60 stories at `/s/<id>/` plus an index at `/stories/`, and commits them to `main`. Each page has the headline, the brief, every outlet's own headline with who funds it, and a link to the original, plus a button to the full interactive comparison. Pages for stories that fall out of the list disappear the next day.

What you still need to do (only you can):
1. Open Google Search Console, add the property `https://conflict.kritzaar.online/` (the easiest check is a DNS TXT record in Cloudflare, under DNS), then submit `https://conflict.kritzaar.online/sitemap.xml` and use "Request indexing" on the home page.
2. Do the same in Bing Webmaster Tools (it can import from Google Search Console).
3. Be patient: new sites usually take days to weeks to appear. Search Console shows progress under Pages.
4. Keep the update workflow running; fresh, regularly changing pages are crawled more often.

Honest limits: nobody can guarantee a ranking. The pages show headlines and links, not full articles, so they will rank for story names more than for general terms.

### Topic pages for trending words

`scripts/seo.js` also writes `/topic/<name>/` pages (up to 30) for the names and places in the most stories (for example Ukraine, Trump, Hormuz) and for Google trending searches that we really have stories about (at least 2). Each page lists those stories with each outlet's own headline. A term with too few stories gets no page, so there are no empty "doorway" pages, which search engines penalise. The pages are listed in the sitemap and on `/stories/`, and are rebuilt daily.
