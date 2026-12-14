# How the Amplify skill (Agent Toolkit for AWS) was used

The hackathon asks for proof that the Amplify skill from the AWS Agent Toolkit was installed and used to build the app. This file records how.

## The skill

- **Agent Toolkit for AWS**, plugin `aws-core`, skill `aws-amplify` (source: github.com/aws/agent-toolkit-for-aws, `skills/core-skills/aws-amplify`).
- The same skill also ships on its own as `aws-amplify@agent-plugins-for-aws` (github.com/awslabs/agent-plugins).

## What the skill decided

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
- [ ] Agent transcript of the first `aws amplifygen3 deploy` run through the skill
- [x] Deploy output with the live URL (log below)

## First deploy, following the skill (14 Dec 2026)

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
