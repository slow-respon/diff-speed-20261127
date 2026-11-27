// Fast drop-in for makefun-diff 1.0.0 (MIT, original work for the
// diff-speed-01-run-20261126 bounty). Returns exactly makefun-diff's patch
// for every input, using the same rule its header states: common prefix,
// then common suffix, then Myers's greedy search with the deletion
// tie-break, no edge pruning, snakes over every run of equal lines, and
// the same patch format (context 3, hunks merged within 6 kept lines).
//
// Speed comes from three changes over the reference:
//  1. Lines are interned to small integer ids once per case (a line is its
//     text without the newline, plus one bit for "ends with \n"), so every
//     comparison in the search is one integer compare instead of a string
//     compare, and repeated lines share one id.
//  2. The search keeps only furthest-x values per diagonal in flat
//     Int32Arrays (one slice per d, kept as the backtrack trace) instead
//     of allocating a linked path object per diagonal per d. The recurrence
//     is the reference's own, guard for guard: a deletion is a candidate
//     only while an old line is left, an insertion only while a new line
//     is left, the deletion wins ties, and a diagonal with no candidate
//     stays undefined (-1). The slices are 1-based with -1 sentinels at
//     both ends, so the out-of-range diagonals need no branch, and the
//     inner loop is unrolled two diagonals at a time. Only the diagonal
//     k = N-M can reach both ends, so only it is tested for termination.
//  3. The patch is emitted as small pieces (op, line text, newline) into
//     one array joined once, with no per-line string built for lines the
//     patch never shows.
//
// Coordinates are counts of lines consumed (x old, y new), so the
// reference's oldPos (last line consumed, -1 for none) is x-1: its
// canRemove (oldPos+1 < oldLen) is V < N here, and its canAdd
// (oldPos-k < newLen) is V-k <= M here.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = input.old;
  const newText = input.new;

  // Lines: split('\n'); line i is parts[i] plus '\n', except a last part
  // that is not '' is a bare line with no '\n'. The empty text has no lines.
  const ap = oldText.split('\n');
  const bp = newText.split('\n');
  const aLast = ap.length - 1;
  const bLast = bp.length - 1;
  const n = aLast + (ap[aLast] !== '' ? 1 : 0);
  const m = bLast + (bp[bLast] !== '' ? 1 : 0);

  // Intern each part string once; a line id is pid*2 + (has newline ? 1 : 0).
  // Two lines are equal exactly when their ids are equal.
  const ids = new Map();
  let nextPid = 0;
  const A = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const s = ap[i];
    let p = ids.get(s);
    if (p === undefined) { p = nextPid++; ids.set(s, p); }
    A[i] = p * 2 + (i < aLast ? 1 : 0);
  }
  const B = new Int32Array(m);
  for (let j = 0; j < m; j++) {
    const s = bp[j];
    let p = ids.get(s);
    if (p === undefined) { p = nextPid++; ids.set(s, p); }
    B[j] = p * 2 + (j < bLast ? 1 : 0);
  }

  // Common prefix, then common suffix of what is left (the header's rule).
  let prefix = 0;
  while (prefix < n && prefix < m && A[prefix] === B[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && A[n - 1 - suffix] === B[m - 1 - suffix]) suffix++;
  const N = n - prefix - suffix;
  const M = m - prefix - suffix;
  const a0 = prefix; // middle of A: A[a0 .. a0+N)
  const b0 = prefix; // middle of B: B[b0 .. b0+M)

  // Myers on the middle, as flat V slices. trace[d] is an Int32Array of
  // length d+3; entry j (1..d+1) is the furthest old position reached on
  // diagonal k = 2*j-d-2 after d edits, or -1 when the diagonal has no
  // path; entries 0 and d+2 are -1 sentinels for the diagonals just
  // outside the range, so no branch tests the range.
  const trace = [];
  let D = -1;
  const kTerm = N - M; // only this diagonal can reach both ends
  {
    const v0 = new Int32Array(3);
    v0[0] = -1;
    v0[2] = -1;
    let x = 0;
    let y = 0;
    while (x < N && y < M && A[a0 + x] === B[b0 + y]) { x++; y++; }
    v0[1] = x;
    trace.push(v0);
    if (x >= N && y >= M) D = 0;
  }
  for (let d = 1; D < 0 && d <= N + M; d++) {
    const prev = trace[d - 1];
    const cur = new Int32Array(d + 3);
    cur[0] = -1;
    cur[d + 2] = -1;
    let j = 1;
    for (; j <= d; j += 2) {
      // Diagonal j, k = 2*j-d-2; its down-candidate is prev[j-1], its
      // up-candidate prev[j].
      const k = (j << 1) - d - 2;
      const pd = prev[j - 1];
      const pu = prev[j];
      const canDown = pd >= 0 && pd < N;
      const canUp = pu >= 0 && pu - k <= M;
      if (!canDown && !canUp) { cur[j] = -1; }
      else {
        const byDown = canDown ? pd + 1 : -2;
        const byUp = canUp ? pu : -2;
        let x = byDown >= byUp ? byDown : byUp;
        let y = x - k;
        while (x < N && y < M && A[a0 + x] === B[b0 + y]) { x++; y++; }
        cur[j] = x;
        if (k === kTerm && x >= N) D = d;
      }
      // Diagonal j+1, k+2; its down-candidate is prev[j], up prev[j+1].
      const k2 = k + 2;
      const pd2 = prev[j];
      const pu2 = prev[j + 1];
      const canDown2 = pd2 >= 0 && pd2 < N;
      const canUp2 = pu2 >= 0 && pu2 - k2 <= M;
      if (!canDown2 && !canUp2) { cur[j + 1] = -1; }
      else {
        const byDown2 = canDown2 ? pd2 + 1 : -2;
        const byUp2 = canUp2 ? pu2 : -2;
        let x2 = byDown2 >= byUp2 ? byDown2 : byUp2;
        let y2 = x2 - k2;
        while (x2 < N && y2 < M && A[a0 + x2] === B[b0 + y2]) { x2++; y2++; }
        cur[j + 1] = x2;
        if (k2 === kTerm && x2 >= N) D = d;
      }
    }
    if (j === d + 1) {
      const k = (j << 1) - d - 2;
      const pd = prev[j - 1];
      const pu = prev[j];
      const canDown = pd >= 0 && pd < N;
      const canUp = pu >= 0 && pu - k <= M;
      if (!canDown && !canUp) { cur[j] = -1; }
      else {
        const byDown = canDown ? pd + 1 : -2;
        const byUp = canUp ? pu : -2;
        let x = byDown >= byUp ? byDown : byUp;
        let y = x - k;
        while (x < N && y < M && A[a0 + x] === B[b0 + y]) { x++; y++; }
        cur[j] = x;
        if (k === kTerm && x >= N) D = d;
      }
    }
    trace.push(cur);
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');

  // Backtrack the winning path into runs, in order. Each step undoes one
  // edit (recomputing the reference's choice from the trace) and the snake
  // that followed it.
  const rev = []; // [kind, count] in reverse order; kind 0 keep, 1 del, 2 ins
  {
    let k = N - M;
    let x = N;
    let y = M;
    for (let d = D; d >= 1; d--) {
      const prev = trace[d - 1];
      const j = (k + d + 2) >> 1;
      const pd = prev[j - 1];
      const pu = prev[j];
      const canDown = pd >= 0 && pd < N;
      const canUp = pu >= 0 && pu - k <= M;
      const byDown = canDown ? pd + 1 : -2;
      const byUp = canUp ? pu : -2;
      let xStart;
      let kind;
      let kPrev;
      if (byDown >= byUp) { xStart = byDown; kind = 1; kPrev = k - 1; }
      else { xStart = byUp; kind = 2; kPrev = k + 1; }
      const keep = x - xStart;
      if (keep > 0) rev.push([0, keep]);
      rev.push([kind, 1]);
      const jPrev = (kPrev + d + 1) >> 1;
      x = prev[jPrev];
      y = x - kPrev;
      k = kPrev;
    }
    if (x > 0) rev.push([0, x]); // the d=0 snake from (0, 0)
  }
  const runs = [];
  for (let i = rev.length - 1; i >= 0; i--) {
    const kind = rev[i][0];
    const count = rev[i][1];
    const last = runs.length ? runs[runs.length - 1] : null;
    if (last && last[0] === kind) last[1] += count;
    else runs.push([kind, count]);
  }
  if (prefix > 0) runs.unshift([0, prefix]);
  if (suffix > 0) runs.push([0, suffix]);

  // The change runs: each a stretch of deletions and insertions between
  // two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (let t = 0; t < runs.length; t++) {
    const kind = runs[t][0];
    const count = runs[t][1];
    if (kind === 0) { o += count; p += count; continue; }
    let c = changes.length ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (kind === 1) { c.dels += count; o += count; deleted += count; }
    else { c.ins += count; p += count; inserted += count; }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (let t = 0; t < changes.length; t++) {
    const c = changes[t];
    const h = hunks.length ? hunks[hunks.length - 1] : null;
    const prevC = h ? h[h.length - 1] : null;
    if (prevC !== null && c.o - (prevC.o + prevC.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (let t = 0; t < hunks.length; t++) {
    const h = hunks[t];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let u = 0; u < h.length; u++) {
      const c = h[u];
      for (; at < c.o; at++) pushLine(out, '=', ap, aLast, at);
      for (let i = 0; i < c.dels; i++) pushLine(out, '-', ap, aLast, c.o + i);
      for (let i = 0; i < c.ins; i++) pushLine(out, '+', bp, bLast, c.p + i);
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) pushLine(out, '=', ap, aLast, at);
  }
  return out.join('');
}

/** One patch line: its op, the line's text, a newline, and "%" on a line of
 *  its own when the line ends its text with no newline. */
function pushLine(out, op, parts, last, i) {
  out.push(op, parts[i]);
  if (i < last) out.push('\n');
  else out.push('\n%\n');
}
