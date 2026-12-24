# Commit messages

The history explains decisions, so that they can be found years later without the original chat, board or author.

## Format

```
Stream media instead of buffering whole files per viewer

Why:
Every slow viewer held a full copy of the file. 12 browser pages and one
223 MB video took 7.1 GB.

What:
Return a stream over the shared array, so it is sent in small chunks.

Result:
7.1 GB -> 1.0 GB. Not checked with real phones.

Cost:
More small writes; processor time was not measured.

Area: server, memory
Branch: media-limits
```

| Part | Required | Rule |
|---|---|---|
| First line | yes | An order ("Add", not "Added"), up to 72 characters, no period |
| `Why:` | yes | The problem and its effect, not the change |
| `What:` | yes | The approach. The diff already lists the files |
| `Result:` | if anything was measured or tested | Numbers, and what was **not** checked |
| `Cost:` | if there is one | Drawbacks, new limits, alternatives not taken |
| `Area:` | yes | `server`, `client`, `engine`, `docs` or `tools`, then a topic |
| `Branch:` | added by the hook | Git does not store the branch of a commit |

One commit solves one problem. If `What:` needs "and also", make two commits.

## Setup, once per clone

```sh
git config core.hooksPath .githooks
git config commit.template .gitmessage
```

`commit-msg` is the hook that sees the text; `pre-commit` runs before it is written. Git does not enable hooks from a
repository by itself, and `git commit --no-verify` skips them.

## Search

```sh
git log -i --grep=memory
git log --grep='^Area: client'
git log --format='%h %s | %(trailers:key=Area,valueonly,separator=%x2C)'
git log -S'fitQuestionTable'
```

## Where the rules come from

- [Google: writing good CL descriptions](https://google.github.io/eng-practices/review/developer/cl-descriptions.html):
  the first line is an order and stands alone; the text says why, and names shortcomings.
- [Linux kernel: submitting patches](https://docs.kernel.org/process/submitting-patches.html): describe the problem first,
  back improvements with numbers, describe the costs, one problem per patch.
- [Chromium: contributing](https://chromium.googlesource.com/chromium/src/+/main/docs/contributing.md): `Key: value` lines in
  the last paragraph, readable by tools.
- [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`) is not used: it helps to generate version
  numbers, which this project does not do, and the original authors write plain sentences.
