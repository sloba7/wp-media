export type DiffPart = { text: string; type: 'same' | 'added' | 'removed' }

/** Word-level diff (LCS). Good enough for alt text / titles / captions. */
export function diffWords(a: string, b: string): DiffPart[] {
  const x = a ? a.split(/(\s+)/) : []
  const y = b ? b.split(/(\s+)/) : []
  const n = x.length
  const m = y.length
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: DiffPart[] = []
  const push = (text: string, type: DiffPart['type']) => {
    const last = out[out.length - 1]
    if (last && last.type === type) last.text += text
    else out.push({ text, type })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      push(x[i], 'same')
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) push(x[i++], 'removed')
    else push(y[j++], 'added')
  }
  while (i < n) push(x[i++], 'removed')
  while (j < m) push(y[j++], 'added')
  return out
}
