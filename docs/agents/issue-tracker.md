# GitHub Issues

Track specifications and implementation work in [4ndrs/PureMPV](https://github.com/4ndrs/PureMPV/issues).
Verify the destination with `gh repo view --json nameWithOwner` before writing.

- List open work with `gh issue list --state open`. Read the full issue with
  `gh issue view N --json title,body,labels,comments,blockedBy`.
- Create a specification with `gh issue create --title "..." --body-file -`.
  Give each independently testable change an issue with observable acceptance
  criteria. Use `--parent N` and, when needed, `--blocked-by N` on creation.
- If the CLI lacks these flags, put `Part of #N` and any blockers at the top
  of the child issue and link it from the parent. Start work once all blockers close.
- Use `gh issue edit N --add-label ... --remove-label ...` for
  [triage](triage-labels.md). Close implementation issues through their PRs.
  When closing manually, explain the resolution in a comment first.

**PRs as a request surface: no.** Review external contributions as pull requests.
