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

## Set up a new repo (about 10 minutes, no cost)
1. Create the repo: github.com > New repository > name it `kritzaar`, set it to Public (free Pages needs Public on free plans), and leave it empty.
2. In a terminal, inside this folder:
       git init
       git add .
       git commit -m "Kritzaar"
       git branch -M main
       git remote add origin https://github.com/YOUR-NAME/kritzaar.git
       git push -u origin main
   No terminal? Use the repo's "uploading an existing file" link and drag in everything from this folder, including the hidden `.github` folder.
3. Turn on the website: repo Settings > Pages > Build and deployment > Source: GitHub Actions.
4. Settings > Actions > General > Workflow permissions: choose "Read and write permissions", then Save.
5. Actions tab > "Update Kritzaar" > Run workflow. After about a minute your site is live at
   https://YOUR-NAME.github.io/kritzaar/ and refreshes by itself every 45 minutes.

## Morning digest on Telegram (optional, free)
1. In Telegram, message @BotFather, send /newbot, follow the prompts, and copy the bot token.
2. Open a chat with your new bot and send it any message. Then open
   https://api.telegram.org/botYOUR_TOKEN/getUpdates and copy the number after "chat":{"id":.
3. Repo Settings > Secrets and variables > Actions > New repository secret. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
4. On the Variables tab of the same page, add SITE_URL with your site address from step 5 above.
5. Test it: Actions > "Morning digest" > Run workflow. It then sends at 07:00 India time daily.

## Run it on your own computer instead (every 45 minutes)
    node server.js
Open http://localhost:3000. Speed is set by POLL_SECONDS (minimum 30).

## Notes
- GitHub runs the schedule every 45 minutes, and runs can start a few minutes late. To change it, edit the cron lines in .github/workflows/update.yml.
- Add or remove outlets in sources.json (any RSS or Atom feed). A failing feed backs off and shows as "down".
- Followed topics are saved in each reader's own browser. Alerts only fire while the tab is open.

## Sources used (57 feeds, 18 viewpoint groups)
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
