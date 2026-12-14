# Curio

Curio is a TikTok-style feed for curious people. Every swipe is one full-screen idea worth your time: a long read from a magazine like Quanta or Aeon, a strange true fact from Wikipedia, the week's most-voted essay on Hacker News, or NASA's picture of the day. Each card has a real picture, the publication's own one-line hook, a short opening to read and a link to the full piece. It refreshes itself from live public sources every time you open it, and keeps your saves, streak and spaced reviews on your own device.

Built for the **AWS Amplify Your Ideas** hackathon (category: `#daily-life-enhancement`) with the new AWS Amplify (Gen 3) and the Amplify skill from the Agent Toolkit for AWS.

- **Live app:** https://curio.amplify.app
- **Demo video:** _added after recording_
- **Article:** _added after publishing on AWS Builder Center_

## Content stays fresh by itself

No scheduler, cron job or extra AWS service is involved, so there is nothing to maintain and nothing billed outside the Amplify plan:

- The `/api` server shares each source's answer for at most 10 minutes, then fetches it again on the next request.
- The app loads fresh cards when it opens (if its saved copy is over 5 minutes old), when you come back after 20 minutes away, and every 30 minutes while a tab stays open.
- If a source is down, the server serves its last good copy for up to 6 hours.

After more than 30 minutes away, or on a first visit, Curio shows a short loading screen (a skeleton of a story card) instead of the stories from your last visit, then opens on today's newest stories. If the sources are slow, it falls back to your saved stories after 12 seconds.

## What it does

- **One story per screen.** Vertical snap scrolling: one swipe, wheel tick, trackpad flick or arrow key moves exactly one card.
- **The best sources, not headlines.** Curio's server gathers three curated lists and refreshes them by itself:
  - **Long reads** (`/api/reads`): the newest pieces from Quanta Magazine, Aeon, Atlas Obscura, Nautilus, Psyche, Knowable Magazine, The Public Domain Review and Noema, read from each magazine's own public RSS feed. Curio shows only what a feed reader shows: the title, the magazine's own standfirst as the hook, its picture, a short opening of about 90 words when the feed carries it, and a link to read the rest on the magazine's site.
  - **Did you know** (`/api/dyk`): Wikipedia's hand-picked "Did you know" hooks from the Main Page and recent additions, each paired with its article's summary and picture (CC BY-SA, linked to the article).
  - **Best of Hacker News** (`/api/hn`): the week's most-voted stories (over 200 points), with headline news sites, Ask HN and PDFs left out. Each card uses the linked page's own summary and picture.
  - Plus NASA's Astronomy Picture of the Day and Wikipedia's featured article, picture of the day and "on this day" (with a "which year?" quiz).
- **Crafted like a magazine.** A serif for headlines and reading, a small kicker naming the source, one idea per screen, a picture that settles as the card arrives, and a read-more sheet that opens on the hook, then "How it begins", then a clear link to the full piece and a "Next story" button.
- **38 evergreen curios** with written quizzes, so the feed is never empty, even offline.
- **Learning loop.** Daily goal, streak, saves, and spaced reviews (1, 3, 7, 21 and 60 days) for quiz answers.
- **Private by design.** No accounts and no tracking. Progress lives in your browser's local storage.

## How it is built

```
public/index.html   the whole app: HTML, CSS and JavaScript in one file, no build step
server.mjs          a dependency-free Node.js API that Amplify runs behind /api
amplify.jsonc       Amplify Gen 3 app settings
scripts/check.mjs   the build step: checks the files Amplify will publish
test/               unit tests for the API (node --test)
```

The browser asks Curio's own API for the curated lists (`/api/reads`, `/api/hn`, `/api/dyk`) and for the NASA and Wikipedia feeds (`/api/p?u=<source URL>`). The API:

- only fetches from the allowed sources, over HTTPS, so it is not an open proxy (the curated lists also read the pages those sources link to, for their summary and picture, and never private addresses);
- caches every answer for 10 minutes and shares it with all visitors, so one busy minute costs each source one request;
- keeps serving the last good copy for up to 6 hours if a source goes down;
- swaps in the deployment's own NASA key (`NASA_API_KEY`, an Amplify secret) for NASA's rate-limited demo key.

If the API can't be reached (for example when you open `index.html` straight from disk), the app calls the sources directly from the browser instead.

Amplify Gen 3 serves `public/` from its CDN and runs `server.mjs` with the `@aws-amplifygen3/adapter-nodejs` adapter for requests under `/api`:

```jsonc
"deploy": {
  "install": "npm install --no-audit --no-fund",
  "build": "npx --yes @aws-amplifygen3/adapter-nodejs build --entrypoint server.mjs --route /api --static-dir public",
  "output_directory": ".amplify"
}
```

## Run it locally

Needs Node.js 22 or later. There are no dependencies to install.

```bash
npm run dev        # serves the app and the API on http://localhost:3000
npm test           # API unit tests
npm run build      # the same check Amplify runs
```

## Deploy your own copy on AWS Amplify (Gen 3)

You need the latest AWS CLI v2 and an AWS account signed in (`aws login`).

```bash
aws amplifygen3 app list                     # checks your credentials
# optional, before the first deploy: your free key from api.nasa.gov, in both environments
# (variables take effect on the next deployment, and an unnamed environment means preview only)
printf %s "$NASA_API_KEY" | aws amplifygen3 var set NASA_API_KEY --secret -e preview -e production
aws amplifygen3 deploy                       # builds in the cloud and prints the preview URL
aws amplifygen3 deploy -e production         # when the preview looks right
```

The app name in `amplify.jsonc` (`curio`) becomes your `<name>.amplify.app` URL, so give your copy its own name there before the first deploy.

To deploy on every push, connect the repository: `aws amplifygen3 app edit --git .`. Without `--git-branch`, production tracks the repository's default branch (`master` here) and preview every other branch; pass `--git-branch <branch>` only to pick a different one.

How the Amplify skill from the Agent Toolkit for AWS was used is in [docs/agent-toolkit.md](docs/agent-toolkit.md).

## Running cost

Curio is built to stay inside the free Amplify Basic plan: static files from the CDN, one small Node.js function with a shared 10-minute cache, no database and no paid APIs. Check current allowances on the [Amplify pricing page](https://aws.amazon.com/amplify/pricing/).

## Credits

Stories, pictures and data belong to their sources: Quanta Magazine, Aeon, Atlas Obscura, Nautilus, Psyche, Knowable Magazine, The Public Domain Review, Noema, NASA, Wikipedia and Wikimedia Commons contributors, Hacker News and the sites it links to. Curio shows only a title, the source's own summary, its picture and a short opening, and every card links back to the original.

## License

[MIT](LICENSE)
