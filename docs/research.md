# What Curio learned from other reading apps (16 Dec 2026)

A short look at six apps and what Curio took from each. Sources are linked; nothing here is copied from any of them.

| App | What it does well | What Curio took |
|---|---|---|
| Google News ([Google's redesign post](https://blog.google/products/news/new-google-news-ai-meets-human-intelligence/)) | A short personal briefing first, Full Coverage, follow topics and publishers. | Follow any topic or Google News section in Sources. Publisher icon on Google News cards. Tap the Feed tab again to go to the top and refresh. |
| SmartNews ([showcase](https://screensdesign.com/showcase/smartnews-news-that-matters)) | Channel tabs, works offline, quiet "see less" with an undo. | Cached stories work offline. Background refresh never moves the card you are reading. |
| Flipboard ([design team post](https://medium.com/flipboard-design/designing-the-new-flipboard-9e4eca6705d0)) | Starts from your interests, low-effort personalisation, readable type. | Topic switches in Sources, serif reading type, one idea per screen. |
| Artifact ([TechCrunch](https://techcrunch.com/2023/06/02/artifact-news-app-now-uses-ai-to-rewrite-headline-of-a-clickbait-article/)) | Fixes clickbait headlines on request and marks the change. | Curio keeps each publication's own title and standfirst and never rewrites them. Google News titles lose only the trailing publisher name. |
| Deepstash ([Headway's review, a competitor's view](https://makeheadway.com/blog/deepstash-review)) | Short idea cards from books and articles, saved into stashes. Pro paywall; cards can lack context. | Curio's own book cards: eight public-domain books, five ideas each, written in our own words, each with a link to the free full text. No paywall. |
| Curiosity: Microlearning Books ([App Store](https://apps.apple.com/us/app/-/id6462845357)) | Short daily book lessons. | Same short format, mixed into the feed instead of a separate app section. |

Read Something Wonderful (a hand-picked list of timeless internet writing by the Matter team) has no public feed or API, so Curio keeps its own list of 19 timeless essays, each checked to load, with a note in our own words and a link to the original.

### Sources for timeless essays (checked 16 Dec 2026, from AWS CloudShell)

| Source | What it offers | Used? |
|---|---|---|
| [Wikisource API](https://en.wikisource.org/w/api.php) | Whole public-domain texts through the MediaWiki parse API, free, with a named user agent. | Yes. `/api/essay` reads 15 essays published before 1930, strips page headers, page numbers and footnote marks, and caches each for a week. |
| [Hacker News Algolia API](https://hn.algolia.com/api) | All-time top stories. | No. Of the stories over 1,200 points posted before November 2023, most are news and launches (Twitter bids, Raspberry Pi, IBM buys Red Hat), not essays. Curio keeps using it only for the week's best. |
| [Standard Ebooks](https://standardebooks.org/) | Beautifully edited public-domain books. | No. Its robots.txt asks AI agents (claude-user, chatgpt-user and others) not to fetch its text pages, its full feed returned 401 (members only), and a whole-book page can be 1.5 MB. |
| [Project Gutenberg](https://www.gutenberg.org/) | Whole books. | Still used for the book cards' links. Essays sit inside whole-book files, so Wikisource's one-page-per-essay layout fits better. |

Every link on the 19 modern essays loaded (HTTP 200). Four pages carry subscription prompts: The New Yorker (Gawande, twice), Vogue (Didion) and MIT Technology Review (Asimov), so their button now says they may ask readers to subscribe instead of promising a free read.

## Reading inside Curio (16 Dec 2026)

Curiosity keeps readers in the app instead of sending them to the publisher. Google Labs' [Dreambeans](https://blog.google/innovation-and-ai/models-and-research/google-labs/dreambeans/) (US, Google AI Ultra) gives a finite daily set of stories "without the endless scroll", each with its own illustration and a deeper view on tap, with favourites saved to a library. Curio already had the finite daily goal, varied art, saves and a deeper sheet; the missing piece was reading the article without leaving.

Curio does not rewrite articles with AI or copy text a publisher kept out of its feed. Instead every card opens in one reader with three paths, in this order:

1. **The whole article from the publisher's own feed**, the way feed readers show it, credited and linked.
2. **The publisher's page inside Curio**, when the site's X-Frame-Options and CSP frame-ancestors headers allow it (checked once a day per site).
3. **The excerpt and a "Continue on [site]" button** that opens the page in the browser.

Which path each source took on the preview, 16 Dec 2026 (full text counted as recent items with at least 350 words in the feed):

| Path | Sources |
|---|---|
| Whole article from the feed | JSTOR Daily 8/8, The Marginalian 8/8, Noema 8/8, Open Culture 8/8, Construction Physics 4/4, Experimental History 4/4, NASA Earth Observatory 6/8, Colossal 4/8, Longreads 1/8 |
| Page inside Curio | Aeon, Asterisk, Nautilus, Psyche, Our World in Data, the rest of Longreads; Wikipedia, Wikisource, Project Gutenberg; 13 of the 17 Hacker News sites checked |
| Excerpt and Continue | Quanta Magazine, Smithsonian, Atlas Obscura, Knowable Magazine, Science News, Undark, The Public Domain Review, the rest of Colossal and Earth Observatory; Google News; NASA APOD |

Feed word counts were at or above the word count of the paragraphs on the publisher's own page for Noema, JSTOR Daily, The Marginalian and Open Culture, so those feeds carry the whole piece.

## Design rules used

- **Hick's law** ([Laws of UX](https://lawsofux.com/hicks-law/)): fewer choices on each screen. One status pill instead of toasts plus a spinner; one Surprise me button; Explore's topic chips in one scrolling row with Books and Timeless first.
- **Fitts's law** ([Laws of UX](https://lawsofux.com/fittss-law/)): every chip and button is at least 44 px tall; idea cards have large Back and Next buttons as well as swipe.
- **Jakob's law** ([Laws of UX](https://lawsofux.com/jakobs-law/)): do what other feed apps do. Pull to refresh and tap the tab again; on phones the extra refresh button is hidden.
- **Taste**: "Taste Labs" is a company working on AI that judges design taste ([UI/UX Showcase](https://uiuxshowcase.com/resources/taste-labs)), not a rulebook, so Curio reads it as good taste: restraint, one type system, consistent spacing, no new colours, and no feature that needs its own tab.

## More tech, AI and ideas sources (16 Dec 2026)

Himanshu named a list; each was checked for an official public feed on 16 Dec 2026.

| Asked for | Result |
|---|---|
| fs.blog (Farnam Street) | Skipped: its only feed (fs.blog/feed/) now carries just The Knowledge Project podcast episodes, no articles. |
| tedium.co | Added: feed.tedium.co, full text. |
| github | Added The GitHub Blog (github.blog/feed/), full text. |
| glyphavk.com | Skipped: the site did not answer and a web search found nothing by that name. |
| calpeterson.com | Read as Cal Paterson's calpaterson.com (calpeterson.com did not answer). Added: calpaterson.rss, excerpts; site blocks framing. |
| Anthropic blog | Skipped: anthropic.com/news publishes no RSS or Atom feed. |
| distill.pub | Added as an archive: on hiatus since July 2021, feed has 52 excerpts, site allows framing. |
| ieeexplore.ieee.org | Papers are mostly paywalled and have no open feed; added IEEE's open magazine, IEEE Spectrum (full text in feed). |
| cleberg.net | Added: feed.xml, full text. |
| 30papers.com | Skipped: a fixed reading list (Ilya Sutskever's 30 ML papers) with no feed. |
| Karpathy | Added his current blog, karpathy.bearblog.dev (full text). |
| nealstephenson.substack.com | Added: Substack feed, full text for free posts. |

Added for "all the great sources": Simon Willison (simonwillison.net/atom/entries/, long-form posts, full text), Dan Luu (danluu.com/atom.xml, full text), Lilian Weng's Lil'Log (excerpts, site allows framing) and Astral Codex Ten (full text). Interconnects was left out because its feed cuts posts off with "Read more", and Works in Progress because its feed did not answer.

## The reading view (16 Dec 2026)

Himanshu asked for a better in-app reading experience and said the embedded page looked like a pop-up. What Curio borrowed:

| From | What | In Curio |
|---|---|---|
| [Readwise Reader](https://docs.readwise.io/reader/docs/faqs/appearance) | Serif or sans, adjustable size (default 20px), line width, several reading themes with light and dark versions | Aa menu: nine sizes from 15 to 27px (default 19px), Serif or Sans, Auto, Paper, Sepia, Night |
| [Baymard](https://baymard.com/blog/line-length-readability) | Body lines of 50 to 75 characters | Column of 34em, which scales with the text size |
| Instapaper and Safari Reader | Full-screen view, chrome that hides while you read | Full-screen reader, top bar hides as you scroll down and returns as you scroll up |
| Reading apps in general | Progress and time left, resume where you stopped | Progress line, "N min left", place kept for pieces of 3 min or more |

Embedded pages now fill the screen (up to 1280px wide on desktop) under the same bar, with a skeleton and a thin loading line instead of a small boxed frame. Excerpts fade out at the end and lead into a "Continue reading" card that says the publisher shares only the opening.
