/** @param {string} a @param {string} b */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const al = a.length;
  const bl = b.length;
  if (al > 28 || bl > 28) return Math.max(al, bl);
  const row = new Uint16Array(bl + 1);
  for (let j = 0; j <= bl; j++) row[j] = j;
  for (let i = 1; i <= al; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= bl; j++) {
      const tmp = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return row[bl];
}

/** @param {string} qNorm @param {string} termNorm */
export function fuzzyTermScore(qNorm, termNorm) {
  if (!qNorm || !termNorm) return 0;
  if (termNorm.includes(qNorm) || qNorm.includes(termNorm)) return 1;
  if (qNorm.length < 3 || termNorm.length < 3) return 0;
  const dist = levenshtein(qNorm.slice(0, 24), termNorm.slice(0, 24));
  const maxLen = Math.max(qNorm.length, termNorm.length);
  if (dist <= 1 && maxLen >= 4) return 0.62;
  if (dist <= 2 && maxLen >= 5) return 0.52;
  if (dist / maxLen <= 0.22) return 0.48;
  return 0;
}