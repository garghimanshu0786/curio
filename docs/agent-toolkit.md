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
- [ ] Screenshot of the deploy output with the live URL
