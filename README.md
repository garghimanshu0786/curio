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
- If a source is down, the server serves its last good copy (up to 6 hours for NASA and Wikipedia, up to a day for the curated lists).

After more than 30 minutes away, or on a first visit, Curio shows a short loading screen (a skeleton of a story card) instead of the stories from your last visit, then opens on today's newest stories as soon as the first sources answer. If the sources are slow, it falls back to your saved stories after 8 seconds.

### Refreshing never moves the story you are reading

Curio follows the pattern news apps like Google News and SmartNews use, and the guidance in Material Design's [swipe-to-refresh pattern](https://m1.material.io/patterns/swipe-to-refresh.html) and Nielsen Norman Group's [advice on saving scroll position](https://www.nngroup.com/articles/saving-scroll-position/):

- Background updates are quiet. Each source is added the moment it answers, and new stories line up right after the card on screen, so nothing jumps.
- One small pill at the top says what refresh is doing: "Checking for new stories", "3 new stories next" (tap it to go straight there), "You're up to date" or offline. No other pop-ups.
- Pull down, tap the Feed tab again (it first scrolls to the top, then checks), or press refresh on a computer. The spinner turns as you pull and says "Release to refresh" past the threshold. Afterwards it takes you to the first new story.
- Coming back online refreshes too.

## What it does

- **One story per screen.** Vertical snap scrolling: one swipe, wheel tick, trackpad flick or arrow key moves exactly one card.
- **The best sources, not headlines.** Curio's server gathers three curated lists, checks every item for quality and refreshes them by itself:
  - **Long reads** (`/api/reads`): the newest pieces from 33 sources, read from each one's own public RSS or Atom feed: 21 magazines (Quanta Magazine, Aeon, Smithsonian, JSTOR Daily, Atlas Obscura, Nautilus, Undark, Science News, NASA Earth Observatory, Colossal, Psyche, Knowable Magazine, The Marginalian, Our World in Data, The Public Domain Review, Noema, Longreads, Experimental History, Construction Physics, Asterisk and Open Culture) and 12 tech, AI and ideas writers (Tedium, The GitHub Blog, IEEE Spectrum, Cal Paterson, Christian Cleberg, Andrej Karpathy, Neal Stephenson, Distill, Simon Willison, Lilian Weng's Lil'Log, Dan Luu and Astral Codex Ten). Personal blogs that post rarely keep their pieces for up to two years, and Distill, on hiatus since 2021, shows its archive. Teasers with only a one-line standfirst, sponsored posts, fundraising and newsletter posts, and pieces older than about 10 weeks are left out; when a feed's standfirst or picture is thin, Curio reads the article page's own summary and share image instead. Curio shows only what a feed reader shows. When a magazine puts the whole article in its own feed (on 16 Dec 2026: every recent piece from JSTOR Daily, The Marginalian, Noema, Open Culture, Construction Physics, Experimental History, Tedium, The GitHub Blog, IEEE Spectrum, cleberg.net, Andrej Karpathy, Dan Luu, Astral Codex Ten and nearly all from Simon Willison, and some from NASA Earth Observatory, Colossal, Atlas Obscura, Neal Stephenson and Longreads), you read all of it inside Curio, credited to the magazine with a link to the original. Otherwise you get the title, the magazine's own standfirst, its picture and a short opening, and the article itself opens inside Curio where the site allows that (Aeon, Asterisk, Nautilus, Psyche, Our World in Data, Longreads, Distill, Lil'Log), or behind a "Continue reading on" button where it doesn't.
  - **Did you know** (`/api/dyk`): Wikipedia's hand-picked "Did you know" hooks from the Main Page and recent additions, each paired with its article's summary and picture (CC BY-SA, linked to the article). Hooks about living celebrities, athletes and politicians are dropped when there are enough others.
  - **Best of Hacker News** (`/api/hn`): the week's most-voted stories (over 200 points), with headline news sites, Ask HN, Show HN, product launch and home pages, and PDFs left out, and repeat stories about the same thing merged. Each card uses the linked page's own summary and picture, cut at a whole sentence.
  - Plus NASA's Astronomy Picture of the Day (from APOD's own feed on science.nasa.gov, with the api.nasa.gov API as a fallback) and Wikipedia's featured article, picture of the day and "on this day" (with a "which year?" quiz).
- **Your own sources.** In Sources, paste any blog, magazine or news site (or its RSS link), or type a topic to follow it on Google News, or tap a Google News section such as Science or World. Curio finds the site's feed, shows its stories in your feed and lets you switch each one off or remove it. Your list stays in your browser. Google News carries no pictures, so each Google News card shows its publisher's own icon (read once a day from the publisher's home page), and its links open on Google News before the publisher's page.
- **One reader for everything.** Every card opens in the same full-screen reader. It shows the whole article when the publisher's own feed carries it, otherwise the page itself inside Curio when the site allows embedding (checked once a day per site through `/api/frame`), and otherwise the excerpt with a clear "Continue reading on [site]" button. A slim top bar has back, the source, time left, save, the original and an Aa menu for text size, serif or sans, and four themes (Auto, Paper, Sepia, Night). A progress line tracks long pieces, and Curio remembers your place in articles of three minutes or more. Settings and places stay on your device. The column keeps lines to roughly 50 to 75 characters, the range [Baymard](https://baymard.com/blog/line-length-readability) recommends. Wikipedia, Wikisource, Project Gutenberg and most Hacker News links open inside Curio too. Curio never rewrites articles or copies text a publisher kept out of its feed.
- **Crafted like a magazine.** A serif for headlines and reading, a small kicker naming the source, one idea per screen, a picture that settles as the card arrives, and a read-more sheet that opens on the hook, then "How it begins", then a clear link to the full piece and a "Next story" button.
- **Classic books in five ideas.** Eight public-domain books (Meditations, The Art of War, Walden, Franklin's Autobiography, How to Live on 24 Hours a Day, The Enchiridion, Self-Reliance and On the Origin of Species), each as five short idea cards you swipe sideways, written in Curio's own words with a link to the free full text on Project Gutenberg.
- **Timeless essays.** 34 essays and talks still worth reading years later. 15 are public-domain classics you read in full inside the app (Bacon, Emerson, Thoreau, Stevenson, Swift, Franklin, Seneca, William James, Russell and more), fetched from Wikisource through `/api/essay` and cached for a week. The other 19 are modern pieces, from Hamming's "You and Your Research" to Orwell, Feynman, Hayek and Paul Graham, each with a short note in Curio's own words and a link to the original; four of those links (two New Yorker pieces, Vogue and MIT Technology Review) may ask readers to subscribe, and the button says so. Inspired by Read Something Wonderful, which has no public feed, so Curio keeps its own list.
- **Surprise me.** One button in Explore opens something good you didn't go looking for: a book, a classic essay, a curio or one of Wikipedia's odd facts.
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

The browser asks Curio's own API for the curated lists (`/api/reads`, `/api/hn`, `/api/dyk`), for the full text of a classic essay (`/api/essay?k=<id>`, only the 15 listed Wikisource pages), for the NASA and Wikipedia feeds (`/api/p?u=<source URL>`) for your own sources (`/api/feed?u=<site or feed URL>`), for the whole article when a feed carries it (`/api/article?f=<source>&u=<article URL>`) and for which sites allow embedding (`/api/frame?u=<URL>&u=...`, which reads each site's X-Frame-Options and Content-Security-Policy frame-ancestors headers once a day). The API:

- only fetches from the allowed sources, over HTTPS, so it is not an open proxy (the curated lists also read the pages those sources link to, for their summary and picture, and never private addresses);
- reads your own sources only from public HTTPS addresses: it resolves every host first and refuses private, local and cloud metadata addresses, checks each redirect the same way, and caps the size of what it reads;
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

Stories, pictures and data belong to their sources: Quanta Magazine, Aeon, Smithsonian Magazine, JSTOR Daily, Atlas Obscura, Nautilus, Undark, Science News, NASA Earth Observatory, Colossal, Psyche, Knowable Magazine, The Marginalian, Our World in Data, The Public Domain Review, Noema, Longreads, Experimental History, Construction Physics, Asterisk, Open Culture, NASA, Wikipedia and Wikimedia Commons contributors, Hacker News and the sites it links to, Google News and the publishers it links to, and the writers of Tedium, The GitHub Blog, IEEE Spectrum, Cal Paterson's blog, cleberg.net, Andrej Karpathy's blog, Neal Stephenson's newsletter, Distill, Simon Willison's blog, Lil'Log, Dan Luu's blog and Astral Codex Ten. Book texts are on Project Gutenberg. The 15 classic essays are public domain (all published before 1930) and come from Wikisource; the modern essays belong to their authors and publishers and are only linked. Curio shows only a title, the source's own summary, its picture and a short opening, and every card links back to the original.

## License

[MIT](LICENSE)
