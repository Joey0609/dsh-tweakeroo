// Pure playback mechanics. Positions are UTF-16 offsets into the host's immutable text.
const STREAM_CPS = 65 // Former silky pace, before backlog acceleration.
let streamSegmenter

export function streamBoundary(text, end) {
  if (end <= 0 || end >= text.length) return Math.max(0, Math.min(text.length, end))
  if (text.charCodeAt(end) < 128 && text.charCodeAt(end - 1) < 128) {
    return text[end - 1] === '\r' && text[end] === '\n' ? end + 1 : end
  }
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    streamSegmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    // Bound segmentation work even when the answer is a single very long line.
    const start = Math.max(0, end - 48)
    const part = streamSegmenter.segment(text.slice(start, end + 48)).containing(end - 1 - start)
    return start + part.index + part.segment.length
  }
  return /[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end]) ? end + 1 : end
}

export function advanceRevealCount(shown, target, dtMs, clock) {
  if (shown >= target) return target
  const backlog = target - shown
  // Limit ordinary bursts, but don't leave a multi-kilobyte paste queued for seconds.
  const cps = STREAM_CPS + Math.max(Math.min(720, backlog * 2.4), backlog * 1.8)
  const budget = (clock?.credit || 0) + cps * Math.min(100, Math.max(0, dtMs)) / 1000
  const step = Math.floor(budget)
  // Older callers of the exported helper passed a pace name in this position.
  if (clock && typeof clock === 'object') clock.credit = step >= backlog ? 0 : budget - step
  return Math.min(target, shown + step)
}

export function advanceStreamFrame(clock, shown, text, dtMs) {
  if (shown >= text.length) return text.length
  // Accumulate *all* frames since the last commit, including high-refresh frames
  // that do not warrant another Markdown render. Never bank time when idle.
  clock.elapsed = (clock.elapsed || 0) + Math.max(0, Math.min(100, dtMs))
  const interval = text.length > 4000 ? 28 : 16
  if (clock.elapsed < interval) return shown
  const next = advanceRevealCount(shown, text.length, clock.elapsed, clock)
  clock.elapsed = 0
  return next > shown ? streamBoundary(text, next) : shown
}
