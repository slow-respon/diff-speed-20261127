# diff-speed — a faster drop-in for makefun-diff 1.0.0

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/slow-respon/diff-speed-20261127/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/slow-respon/diff-speed-20261127/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

An entry for the make.fun **"Diff two texts faster, 27 November 2026"**
bounty (`diff-speed-01-run-20261126`, $100 total, 10 paid places, entries
close 29 November 2026 13:07 WIB). `solve.js` answers exactly as
makefun-diff 1.0.0 does on every case — same Myers edit script, same
deletion tie-break, same patch format — only faster.

## How it is faster

1. **Lines become small integer ids** (one intern pass per case), so the
   search compares integers instead of strings and repeated lines share
   one id.
2. **The search keeps flat `Int32Array` V-slices** — one per edit distance,
   kept as the backtrack trace — instead of allocating a linked path
   object per diagonal per step. The recurrence is the reference's own,
   guard for guard.
3. **The patch is emitted as small pieces** (op, line text, newline) joined
   once, with no per-line string built for lines the patch never shows.

## Layout

- `solve.js` — the entry: `run(input)` returns makefun-diff's patch of
  `{ old, new }` as one JSON string.
- `main.ts` — the harness driver: reads `/input/cases.json`, answers each
  case with `run`, writes `/output/answers.json`.

## License

MIT — see `LICENSE`.
