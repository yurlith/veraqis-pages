// VERAQIS — a second look before a ZIP is called intact.
//
// The analysis core tests what it can decode (Stored and Deflate) and compares the two descriptions of a file
// only in part. Before a verdict of "intact" is shown, the reader of the full engine page goes over the same
// bytes: it also unpacks bzip2 and LZMA, compares every pair of descriptions and looks for bytes that belong to
// no file. It can only make a verdict worse, never better.

const UNSOUND = new Set(['bad', 'cut', 'lost']);

/** @param {Blob} file @param {object} result of analyzeArchive @returns {Promise<object>} the same result, corrected if needed */
export async function secondLook(file, result) {
  if (!result || !/^INTACT/.test(result.verdict || '')) return result;
  const [{ checkFile, MAX_CHECK }, { t }] = await Promise.all([import('../studio/engine/check.js'), import('../studio/engine/messages.js')]);
  if (file.size > MAX_CHECK) { result.limitations.push('This file is too large for the second check, which also compares the two descriptions of every file and unpacks bzip2 and LZMA.'); return result; }
  const r = await checkFile(new Uint8Array(await file.arrayBuffer()), file.name || '');
  if (r.format !== 'zip' || r.verdict !== 'damaged') return result;
  const at = new Map(result.entries.map((e) => [e.localHeaderOffset, e])); let content = 0;
  for (const e of r.entries) {
    const x = at.get(e.offset); if (!x || !UNSOUND.has(e.state)) continue; content++;
    x.status = 'DAMAGED'; x.crcOk = false; x.reasons.push(e.why ? t(e.why.id, e.why.v) : t('st.' + e.state));
  }
  const found = r.problems.map((p) => t(p.id, p.v)); result.warnings.push(...found);
  const count = (s) => result.entries.filter((e) => e.status === s).length;
  Object.assign(result.counts, { verified: count('VERIFIED'), structurallyValid: count('STRUCTURALLY_VALID'), potentiallyRecoverable: count('POTENTIALLY_RECOVERABLE'), damaged: count('DAMAGED'), unknown: count('UNKNOWN') });
  result.verdict = result.counts.damaged === result.entries.length ? 'DAMAGED' : 'PARTIALLY_RECOVERABLE';
  if (result.diagnosis) Object.assign(result.diagnosis, { code: content ? 'CONTENT_CORRUPT' : 'INDEX_DAMAGED', dataLooksIntact: !content, verifiedEntries: result.counts.verified, evidence: found.length ? found.slice(0, 8) : [`${content} of ${result.entries.length} files do not match what is stored about them`] });
  return result;
}
