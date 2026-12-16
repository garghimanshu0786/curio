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

## Design rules used

- **Hick's law** ([Laws of UX](https://lawsofux.com/hicks-law/)): fewer choices on each screen. One status pill instead of toasts plus a spinner; one Surprise me button; Explore's topic chips in one scrolling row with Books and Timeless first.
- **Fitts's law** ([Laws of UX](https://lawsofux.com/fittss-law/)): every chip and button is at least 44 px tall; idea cards have large Back and Next buttons as well as swipe.
- **Jakob's law** ([Laws of UX](https://lawsofux.com/jakobs-law/)): do what other feed apps do. Pull to refresh and tap the tab again; on phones the extra refresh button is hidden.
- **Taste**: "Taste Labs" is a company working on AI that judges design taste ([UI/UX Showcase](https://uiuxshowcase.com/resources/taste-labs)), not a rulebook, so Curio reads it as good taste: restraint, one type system, consistent spacing, no new colours, and no feature that needs its own tab.
