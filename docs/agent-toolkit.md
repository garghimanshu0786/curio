# How the Amplify skill (Agent Toolkit for AWS) was used

The hackathon asks for proof that the Amplify skill from the AWS Agent Toolkit was installed and used to build the app. This file records exactly what happened, including what was done by hand.

## In short

- **Build (14 Dec 2026, morning):** the coding agent read the `aws-amplify` skill's `SKILL.md` and references from a read-only copy of the skill and followed them by hand. The skill was not installed or loaded as a plugin at that point. The Gen 3 setup below (`amplify.jsonc`, `public/`, the Node.js adapter) came from that guidance.
- **Install (14 Dec 2026, about 14:22 UTC):** a Claude Code session installed the Agent Toolkit for AWS with the `claude plugin` CLI: plugin `aws-core` 1.4.0 and `aws-amplify` 2.0.1.
- **Review with the installed skill:** the skill was not loaded into that session, so the agent read the installed `aws-amplify` `SKILL.md` and references and followed them by hand to review Curio's Gen 3 setup. That review found two mistakes in the README's deploy steps and fixed them in commit [`eab9cc0`](https://github.com/garghimanshu0786/curio/commit/eab9cc076e03d22839d1c43db2e9cbc52c43aa11): the NASA key was only set for preview, never production, and the git connection pointed production at `main` while Curio's production branch is `master`.

So the accurate claim is: installed and consulted. The skill did not run end to end inside an agent session.

## The skill

- **Agent Toolkit for AWS**, plugin `aws-core`, skill `aws-amplify` (source: github.com/aws/agent-toolkit-for-aws, `skills/core-skills/aws-amplify`).
- The same skill also ships on its own as `aws-amplify@agent-plugins-for-aws` (github.com/awslabs/agent-plugins).

## Skill guidance that shaped the build (followed by hand)

| Skill guidance | What Curio does |
|---|---|
| "Gen 3 or Gen 2: decide first". No `amplify.jsonc`, no Gen 2 files: Gen 3 is the default | Curio is an Amplify **Gen 3** app (`amplify.jsonc`, `aws amplifygen3`) |
| A plain HTML site has nothing to build; its files go in `public/` | The app is `public/index.html` |
| Node.js adapter for "a static site plus an API": `--route /api --static-dir public`, server listens on `HOST` and `PORT` | `server.mjs` with zero dependencies; `deploy.build` runs `@aws-amplifygen3/adapter-nodejs` |
| Keep secrets in Amplify secrets (`var set --secret`), never in code or committed files | `NASA_API_KEY` is read from the environment; `.secrets/` and `.env*` are git-ignored |
| Deploy to `preview` first; production only after a check | Steps in the README: `deploy`, then `deploy -e production` |
| `aws amplifygen3 app list` verifies credentials first | First command in the deploy steps |
| Take URLs from CLI output, never from a template | The live URL in the README is copied from the deploy output |

## Install it yourself (pick one)

Claude Code:

```
/plugin install aws-core@claude-plugins-official
/reload-plugins
```

Or the standalone Amplify plugin:

```
/plugin marketplace add awslabs/agent-plugins
/plugin install aws-amplify@agent-plugins-for-aws
```

Kiro, Cursor, Codex and other agents: `aws configure agent-toolkit` (AWS CLI 2.35.0 or later), or `npx skills add aws/agent-toolkit-for-aws/skills`.

## Proof captured for the entry

- [ ] Screenshot of `/plugin list` showing the plugin installed
- [x] Commit from the review against the installed skill: `eab9cc0`
- [x] Deploy output with the live URL (log below)

## First deploy, following the skill's guidance by hand (14 Dec 2026)

Run in AWS CloudShell (us-east-1) in the order the skill's Critical Rules set: credentials first, local build, `preview` before `production`.

```
$ aws amplifygen3 app list
No apps found in this account and region.

$ npm test && npm run build
# tests 4, pass 4, fail 0
Curio check passed: index.html 91 KB

$ aws amplifygen3 create --name curio
Environments created:
  - preview  (default)
  - production

$ aws amplifygen3 deploy
DeploymentID 57zjw00r3k created in Environment preview!
  ✓ Built in 4.3s
  ✓ Deployed in 8.9s
  ✓ Deployment succeeded! (15s)
  Visit:    https://preview-bgxg--curio.amplify.app
✓ https://preview-bgxg--curio.amplify.app answers 200
```

Checked after the deploy: `/api/health` answers `{"ok":true,...}`, `/api/p` returns live Spaceflight News results, and a source outside the allowlist gets `400`.

## Production deploy (14 Dec 2026)

Before promoting, `aws amplifygen3 env get --env production` showed no URL yet, instant rollout, scoped permissions, no git connection and no paid features. The account is on the free Basic plan.

```
$ aws amplifygen3 deploy -e production
✓ Deployment succeeded! (17s)
  DeploymentID: xfnagsg20r
  Visit:    https://curio.amplify.app
✓ https://curio.amplify.app answers 200
```

Checked after the deploy: `/api/health` answers `{"ok":true,...}`, the home page returns `200`, and `/api/p` returns live Spaceflight News results.

## Content update deploy (16 Dec 2026)

Branch `content-sources` merged to `master` as `5e6b414`: 16 magazines, your own sources and Google News topics (kept on the device), the Astronomy Picture of the Day from APOD's own feed, and a smoother refresh. `node --test test/*.test.mjs` passed (13 of 13) locally and in CloudShell before the deploy.

```
$ aws amplifygen3 deploy -e production
✓ Deployment succeeded! (12s)
  Visit:    https://curio.amplify.app
```

Checked after the deploy: the home page returns `200`, `/api/reads` reports 16 of 16 magazines ok, `/api/dyk` returns 53 facts, and `/api/feed` reads NASA's APOD feed.

## Round 2 deploy (16 Dec 2026)

Branch `refresh-books` merged to `master` as `97dfef2`: classic books in five ideas (8 public-domain books, Curio's own words, Project Gutenberg links), 19 Timeless essays, a Surprise me button, 5 more magazines (21 in all), publisher icons on Google News cards, a fixed Google News section button, and one status pill for refresh. Research notes are in `docs/research.md`. Tested on the preview first. `node --test test/*.test.mjs` passed (13 of 13) locally and in CloudShell before the deploy.

```
$ aws amplifygen3 deploy -e production
✓ Deployment succeeded! (11s)
✓ https://curio.amplify.app answers 200
```

Checked after the deploy: the home page returns `200` (122,779 bytes) with the books in it, `/api/reads` reports 21 of 21 magazines ok with 150 stories, and `/api/feed` on Google News Science returns 15 stories with publisher icons on 5.

## Round 3 deploy (16 Dec 2026)

Branch `timeless` merged to `master` as `3c39868`: 15 public-domain classic essays now open in full inside Curio through the new `/api/essay` route (text from the Wikisource API, cleaned on the server, cached a week), 4 modern essays behind paywalls are labelled as possibly asking readers to subscribe, and Timeless cards get varied art. Source research is in `docs/research.md`. Tested on the preview first. `node --test test/*.test.mjs` passed (15 of 15) locally and in CloudShell before the deploy.

```
$ aws amplifygen3 deploy -e production
✓ Deployment succeeded! (14s)
✓ https://curio.amplify.app answers 200
```

Checked after the deploy: the home page returns `200` with the classics in it, `/api/essay?k=cl-hat` returns 6 paragraphs (1,327 words), an unknown key returns `404`, `/api/reads` still reports 21 sources with 150 stories, and in a browser the Timeless filter lists 34 essays and Self-Reliance opens in full.

## Round 4 deploy (16 Dec 2026)

Branch `reader` merged to `master` as `155e9fa`: every card now opens in one in-app reader. It shows the whole article when the publisher puts it in its own RSS feed (with credit and a link), else the original page in an in-app frame when the site's `X-Frame-Options` and CSP `frame-ancestors` allow it (checked on the server by `/api/frame`, cached per site), else the excerpt with a Continue link. No AI rewrites and no scraped text. Tested on the preview first. `node --test test/*.test.mjs` passed (18 of 18) locally before the deploy.

```
$ aws amplifygen3 deploy -e production
✓ Deployment succeeded!
✓ https://curio.amplify.app answers 200
```

Checked after the deploy: the home page returns `200`, `/api/reads` reports 21 sources with 51 full-text stories, `/api/article` returns Noema's 994-word article, `/api/frame` says aeon.co can be framed and quantamagazine.org cannot, a bad input returns `400`, and in a browser the Noema story opens in full without a repeated opening line.

## Round 5 deploy (16 Dec 2026)

Branch `sources2` merged to `master` as `58e560b`: 12 more sources (Tedium, The GitHub Blog, IEEE Spectrum, Cal Paterson, cleberg.net, Andrej Karpathy, Neal Stephenson, Distill, Simon Willison, Lil'Log, Dan Luu, Astral Codex Ten), routed through the same reader paths. Then `da16e72` shows the year on stories older than about ten months. Tested on the preview first. `node --test test/*.test.mjs` passed (19 of 19) before each deploy.

```
$ aws amplifygen3 deploy -e production
✓ https://curio.amplify.app answers 200
```

Checked after the deploy: the home page returns `200`, `/api/reads` reports 33 sources with none failing, 229 stories and 115 with full text, and in a browser Explore shows 313 live stories and a search for Karpathy opens his posts in full.

## Round 6 deploy (16 Dec 2026)

The reader became a full-screen reading view. Branch `reader2` was tested on the preview (https://preview-bgxg--curio.amplify.app) at 500 px and 1280 px wide, then merged to `master` (34cd0fc) and deployed with `aws amplifygen3 deploy -e production`.

Checked on the preview: the slim bar (back, source, time left, save, original, Aa), text size 15 to 27 px with the menu staying open, Serif and Sans, Auto, Paper, Sepia and Night themes, the progress line, the bar hiding while reading, the remembered place on a 32 minute essay, an embedded Aeon page filling the screen, and an excerpt with the fade and the "Continue reading" card.

Checked live after the deploy: the page answers 200, it contains the reader bar (`id="rbar"`), and `/api/reads` lists 33 sources with none failing.
