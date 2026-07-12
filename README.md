# SSM-AI-Coding

**Owned and operated by Stars & Stripes Mods.**

A Codex-style, local-first desktop AI coding assistant for Windows, Linux, and macOS. SSM-AI-Coding chats with models running through [Ollama](https://ollama.com), explores a workspace, edits files, and runs terminal commands with explicit approval.

## Agent features

### V5 runtime

- Up to four independent coding agents with separate Git branches, isolated worktrees, tool loops, live steering, retries, comparisons, selective file adoption, merge control, tests, cancellation, and durable job records
- Multiple native PTY shell and SSH sessions supporting interactive programs, independent working directories, input, output, resizing, and lifecycle control
- Scheduled command automations continue in a detached local worker after Electron closes; coding-agent automations require the desktop model host
- Operating-system-encrypted credential vault with per-account isolation and refusal to store secrets when native encryption is unavailable
- Optional encrypted, self-hosted synchronization service with optimistic conflict detection
- Durable per-account behavioral memory injected below explicit task and repository instructions
- Visual browser sessions supporting navigation, selector clicks, form filling, and screenshot evidence
- Generic authenticated HTTP JSON-RPC MCP client configured through `.ssm-ai/mcp.json`
- Bundle-style plugins with manifests, skills, hooks, MCP declarations, and packaged resources
- Fixed-argument SSH remote readiness checks and GitHub Actions check-run monitoring
- Project-wide semantic symbol/reference indexing and hunk-level diff selection APIs
- Shared `ssm-ai` terminal CLI and a VS Code extension surface backed by the same Ollama runtime
- Configurable local image-generation backend through `.ssm-ai/image.json`

- Autonomous, bounded multi-step work loops
- Project-wide source search and file exploration
- Full visual Git status, staging, commits, branches, push, history, and isolated worktree creation
- Streaming local model responses
- Reversible checkpoints before every AI file write
- Explicit approval before writes and terminal commands
- Workspace sandboxing that blocks paths outside the selected project
- Integrated editor and terminal
- Side-by-side visual diff approval for every AI edit
- Persistent task history stored locally
- Exact-context patch application with stale-context protection
- Three-way parallel specialist teams
- Static web retrieval and JavaScript-rendered browser inspection
- Automatic test-command detection and one-click execution
- Automatic task-to-model routing across installed Ollama models
- Nested `AGENTS.md`, bundle-style local skills, and workspace prompt plugins
- Workspace policy rules for protected paths and denied terminal commands
- Built-in FiveM expert mode for QBCore, ESX Legacy, Qbox, NeonCore, and standalone resources
- FiveM resource/NUI validation to catch common black-screen and callback failures
- Required local sign-in plus self-service account creation; passwords are salted and hashed on-device
- Native File, Edit, View, and Help menus
- Guided Ollama onboarding, connection diagnostics, model discovery, and in-app model downloads with progress
- GitHub Releases update notifications
- Reliability-mode consensus planning before execution
- Independent correctness, regression, and security verification after changes
- Compact workspace maps with language and symbol discovery
- Durable on-disk checkpoints that survive application restarts
- Owner-controlled task cancellation and one-click undo
- Post-write JSON, JavaScript, and Lua diagnostics
- Per-task evidence timeline and persistent audit log
- Codex-style file attachments through the picker, drag-and-drop, or pasted images
- Text/code context extraction and Ollama vision-image message support
- Reproducible 100-point coding benchmark with isolated fixtures and deterministic evaluators
- Saved benchmark history and side-by-side JSON report comparison

## Objective benchmarks

Open **Benchmark** inside the desktop app to evaluate the currently selected or automatically routed Ollama model. The suite measures JavaScript repair, structured-data repair, FiveM NUI reliability, and FiveM server-event security in disposable workspaces.

Run the same suite from a terminal:

```bash
pnpm benchmark -- --adapter ssm --model qwen2.5-coder:7b --out ssm-report.json
```

An external coding agent can be tested against the identical fixtures using a command template. The command must edit `{workspace}` and may read its task from `{promptFile}`:

```bash
pnpm benchmark -- --adapter command --command "your-agent-wrapper {workspace} {promptFile}" --out baseline-report.json
```

Compare a new run with an earlier report using `--compare baseline-report.json`. Reports record the agent/adapter, model, task scores, pass rate, duration, steps, token counts when available, changed-file hashes, evaluator evidence, and errors. Different agents generally cannot use the same underlying model, so the report keeps agent and model identity separate rather than presenting unlike runs as model-controlled experiments.

## File attachments

Use the **+** button, drag files anywhere over the signed-in application, or paste an image into the prompt. Up to 12 files can be attached to one task, with a 10 MB limit per file. Text and source files are added directly to the task context; images are passed through Ollama's vision message format when the selected model supports images. Unsupported binary formats are clearly identified as metadata-only rather than treated as readable content.

Saved conversations record that images were attached but omit their base64 payloads to keep local session storage manageable.

## Reliability engine

Reliability mode is enabled by default. A change task is mapped and reviewed by planning specialists before the primary agent starts. Every accepted file write is checkpointed on disk and diagnosed immediately. Before a changed task can finish, three independent reviewers challenge correctness, regressions, security, and missing evidence; their findings are sent back to the primary agent for remediation.

Run the built-in structural reliability suite with `pnpm test:reliability`.

## FiveM expert mode

FiveM guidance is automatically included in every agent task. The agent is instructed to build complete resources—including the manifest, client/server scripts, configuration, SQL, and NUI assets—and to run `fivem_validate` before completion.

The validator checks manifests, declared NUI files, browser/client callback pairs, focus cleanup, UI startup visibility, common Qbox database anti-patterns, job-grade types, and risky reward events. NeonCore APIs are learned from the open workspace because no authoritative public NeonCore developer reference was available; the agent is explicitly prohibited from inventing NeonCore exports.

## Accounts and repository policy

Every user must sign in or create a local account before using the application. Account records contain salted password hashes and remain in Electron's private application-data folder on that device. Accounts are local identities, not cloud accounts; synchronized identity requires a separately operated identity service.

SSM-AI-Coding automatically loads nested `AGENTS.md` files and skills from `.ssm-ai/skills/*/SKILL.md`. Copy `.ssm-ai/policy.example.json` to `.ssm-ai/policy.json` to block organization-specific terminal patterns and protect sensitive paths from AI writes.

## Updates

Use **Updates** in the header or **File → Check for Updates**. Tagged GitHub releases from `justinMFB28/ssm-ai-coding` are detected automatically. The repository is operated for Stars & Stripes Mods and the update center opens its release page when a newer version is available.

## Trusted Windows publisher

Production Windows releases use `pnpm dist:win:signed`. This build refuses to produce a release unless `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` contain a CA-issued Authenticode PFX and password. It then verifies that the final installer has a valid signature whose publisher contains `Stars & Stripes Mods` (override the expected legal name with `SSM_WINDOWS_PUBLISHER`). Add these values as protected GitHub Actions secrets; never commit a certificate or password. The ordinary `dist:win` command remains available only for local development builds.

## Workspace plugins

Create a JSON file such as `.ssm-ai/plugins/security.json` inside a project:

```json
{
  "name": "Security rules",
  "description": "Applies the team's secure coding checklist",
  "prompt": "Check authentication boundaries, secret handling, input validation, and dependency risk before completing security-sensitive work."
}
```

Plugins only contribute local specialist instructions. They cannot execute commands or bypass approvals.

V5 bundle plugins live in `.ssm-ai/plugins/<name>/.ssm-plugin/plugin.json`. A bundle can declare skills, hook policies, MCP definitions, and reference resources. Secrets should be stored through the OS-encrypted vault or referenced by environment-variable name and are never stored in the manifest.

## Detached worker and encrypted sync

The desktop starts a detached command-automation worker automatically. Its heartbeat and restart control appear in the Runtime Hub. It continues while the desktop window is closed, but it cannot run while the computer itself is powered off.

To self-host cross-device state synchronization, set `SSM_SYNC_TOKEN` to a bearer token of at least 24 characters and `SSM_SYNC_MASTER_KEY` to a private value of at least 32 characters, then run:

```bash
pnpm sync-server
```

Copy `.ssm-ai/sync.example.json` to `.ssm-ai/sync.json`, set the HTTPS endpoint, export the named token environment variable on each client, and use **Push encrypted state** or **Pull encrypted state** in the Runtime Hub. Server state is encrypted at rest with AES-256-GCM. Deploy the server behind HTTPS; do not expose its plain HTTP development listener directly to the internet.

## V5 deployment boundaries

V5 provides real local concurrency, interactive PTYs, detached local command automations, encrypted secrets, and a self-hostable sync control plane. Always-on execution while a computer is off still requires separately hosted workers. Enterprise SSO requires an external identity provider, and authenticated connectors require their own OAuth applications or tokens. Native system-level sandbox enforcement must be supplied by the target OS/container policy; workspace isolation and SSM command policies remain defense-in-depth rather than a replacement for an OS sandbox. Windows trusted publishing still requires the Stars & Stripes Mods certificate secrets documented below.

## Run locally

1. Install Ollama and run `ollama pull qwen2.5-coder:7b`.
2. Install dependencies with `pnpm install`.
3. Start with `pnpm start`.

## Desktop builds

Build on the matching operating system for the most reliable signed/native package:

- Windows NSIS installer: `pnpm dist:win`
- Linux AppImage and Debian package: `pnpm dist:linux`
- Portable Linux tarball: `pnpm dist:linux:portable`
- macOS DMG and ZIP: `pnpm dist:mac`

Artifacts are written to `release/`. The AppImage runs on most modern Linux distributions; mark it executable with `chmod +x SSM-AI-Coding-*.AppImage`. Debian and Ubuntu users can install the `.deb` package with `sudo apt install ./SSM-AI-Coding-*.deb`.

For the portable tarball, extract it and run the launcher:

```bash
tar -xzf "SSM-AI-Coding-5.0.0-linux-x64.tar.gz"
cd "SSM-AI-Coding-5.0.0-linux-x64"
./ssm-ai-coding
```

The workflow in `.github/workflows/release.yml` builds all three platforms on native GitHub-hosted runners whenever a version tag beginning with `v` is pushed.

SSM-AI-Coding never sends source code to a cloud service unless you modify it to use a cloud model. File writes and terminal commands always show an approval dialog.
