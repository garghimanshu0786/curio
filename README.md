# Curio

Curio is a TikTok-style feed for curious people. Every swipe is one full-screen story from science, space, tech, research or history, with a real picture, a short read, a link to the source and, where it fits, a one-question quiz. It refreshes itself from live public sources every time you open it, and keeps your saves, streak and spaced reviews on your own device.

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
- **Fresh on every open.** Pulls from eight free, public feeds:
  - Spaceflight News API (space news)
  - NASA Astronomy Picture of the Day
  - Wikipedia: In the news, today's featured article, most read, on this day (with a "which year?" quiz)
  - Wikimedia Commons picture of the day
  - Hacker News front page (tech)
  - OpenAlex (most-cited new research this month)
- **50 evergreen curios** with written quizzes, so the feed is never empty, even offline.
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

The browser asks Curio's own API for each feed (`/api/p?u=<source URL>`). The API:

- only fetches from the eight allowed sources, over HTTPS, so it is not an open proxy;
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
aws amplifygen3 deploy                       # builds in the cloud and prints the preview URL
aws amplifygen3 var set NASA_API_KEY --secret   # optional: your free key from api.nasa.gov
aws amplifygen3 deploy -e production         # when the preview looks right
```

To deploy on every push, connect the repository: `aws amplifygen3 app edit --git . --git-branch main`.

How the Amplify skill from the Agent Toolkit for AWS was used is in [docs/agent-toolkit.md](docs/agent-toolkit.md).

## Running cost

Curio is built to stay inside the free Amplify Basic plan: static files from the CDN, one small Node.js function with a shared 10-minute cache, no database and no paid APIs. Check current allowances on the [Amplify pricing page](https://aws.amazon.com/amplify/pricing/).

## Credits

Stories, pictures and data belong to their sources: Spaceflight News API, NASA, Wikipedia and Wikimedia Commons contributors, Hacker News and OpenAlex. Each card links back to its original.

## License

[MIT](LICENSE)
