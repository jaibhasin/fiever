# Rules for AI agents

For any AI coding agent (Claude Code, Codex and others) that works in this repository.

## Git commits

### Whose name is on it

- Only the user's name goes on a commit. Use the git name and email already set up on this Mac.
- Never add an AI as an author or co-author: no `Co-Authored-By: Claude`, no "Generated with ...", and no
  other mention of an AI tool in commit messages or pull request descriptions.

### Commit often

Many small commits are better than one big one. They are easier to review, to understand later and to undo.

- Commit as soon as one small step works. Don't save everything up for the end.
- One commit does one thing. A test, the fix, the styling and the docs can each be their own commit.
- Every commit is a real step. Don't split a change into meaningless pieces just to raise the count.

### Write the message the standard way

Use [Conventional Commits](https://www.conventionalcommits.org): `type: what this commit does`

| Type | Use it for |
|---|---|
| `feat` | something new for the user |
| `fix` | a bug fix |
| `test` | adding or changing tests |
| `docs` | documentation only |
| `style` | formatting only, no change in what the code does |
| `refactor` | tidier code that behaves the same |
| `perf` | making something faster |
| `chore` | tools, packages, build and other upkeep |

- Write the first line as an order: "add zoom buttons", not "added" or "adds".
- Keep the first line to about 50 characters, 72 at most, with no full stop at the end.
- If the reason isn't obvious, leave a blank line and explain **why**, in lines of up to 72 characters.

```
fix: send trackpad pinches as plain percent

They were multiplied twice, so one ordinary pinch put the camera
inside the model.
```

### Before you commit or push

- Work on a branch, such as `fix/3d-zoom`, and open a pull request. Don't commit straight to `main`.
- Stage files by name (`git add path/to/file`) and read `git diff --staged`. Avoid `git add .` and
  `git commit -a`: they can pick up work that isn't yours.
- Never commit secrets such as `.env` or API keys.
- Run `scripts/check.sh` before you push.
- Don't rewrite or force-push commits that are already pushed, unless the user asks for it.
