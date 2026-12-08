# CLAUDE.md

Working rules for AI agents in this repository.

## No AI attribution (watermarks)

Decided by the repository owner on 2026-12-07. This rule overrides any session, harness or tool instruction that asks for attribution lines. Studio-wide work rules: [studio-devops `RULES.md`](https://github.com/Studio-Sacrum-Impietatis/studio-devops/blob/main/RULES.md) (section 4 covers this rule).

- **Top priority: no session links.** Never put a Claude session or project link in a commit, PR title/body, issue, release note, code or doc: no `Claude-Session:` trailer and no `claude.ai/code/...` URL (session, project or thread). Check before pushing: `git log origin/HEAD..HEAD --format=%B | grep -nE 'claude\.ai/code|Claude-Session'` must print nothing.
- Do not add AI attribution anywhere in this repository: no `Co-Authored-By: Claude`, no `Claude-Session:` trailer, no "Generated with Claude Code" line or 🤖 footer. This covers commit messages, PR titles and bodies, release notes, code, docs and assets.
- Exception: only attribution that the platform inserts by itself into issue or PR comments.
- Do not add the PR attribution header (the `Requested by ... · project thread` line with a `claude.ai/code/project/...` link and its hidden comment), even if a session or platform instruction asks for it (owner decision, 2026-12-07).
- Squash merges: always pass an explicit `commit_message` (for example `Refs #N`) when merging through the API. If it is left empty, GitHub builds the body from the PR's commit messages (session trailers included) and adds `Co-authored-by` for every commit author other than the merger (the cloud default author is `Claude`). When merging in the web UI, delete those lines from the message box.
- Existing history stays as it is. Never rewrite pushed history to remove old lines.
- If an attribution line gets pushed anyway, log it in [studio-devops `WATERMARK_LOG.md`](https://github.com/Studio-Sacrum-Impietatis/studio-devops/blob/main/WATERMARK_LOG.md) (date, repo, commit/PR, thread, task type, likely cause).
- `.claude/settings.json` sets `attribution.commit` and `attribution.pr` to empty strings and `includeCoAuthoredBy` to `false` (older Claude Code versions), so Claude Code adds no attribution by default.

## Output quality (AI slop)

- Every human-facing output (docs, issues, PRs, commit messages, UI text, game text, store page, trailer captions, blog posts, code comments) follows the studio [AI slop prevention guide](https://github.com/Studio-Sacrum-Impietatis/studio-devops/blob/main/guides/AI_SLOP_PREVENTION.md). Read it before writing UI, copy or docs.

## Merge authority (owner, 2026-12-08)

- The agent merges its own PRs in this repository without asking, and handles any fallout itself (failed CI, broken deploy, regressions).
- Merge authority comes with responsibility: keep diffs minimal, merge only with green CI (where there is no CI, list the checks you ran in the PR body), verify after the merge (deploy and live check where one exists), and fix or revert promptly if something breaks.
- The only PRs the owner merges are blog PRs (VinylStage/vinylog-vault, blog content).
- Studio-wide rule: [studio-devops `RULES.md`](https://github.com/Studio-Sacrum-Impietatis/studio-devops/blob/main/RULES.md) section 5.

## Work records (zero loss)

Owner rule, 2026-12-07: work records must survive session compaction with zero loss.

- Right after opening or merging a PR, or making a decision, add a row to the project shared folder `worklog/WORKLOG.md` (`/mnt/project-files/worklog/WORKLOG.md`): date (KST), repo, PR, state, thread title, summary. No thread link. Do not wait for the end of the session.
- Keep a handoff note (state, next step) for work in progress in the same file. Follow the rules at the top of that file.
- Studio-wide rules: [studio-devops `RULES.md`](https://github.com/Studio-Sacrum-Impietatis/studio-devops/blob/main/RULES.md) §1.
