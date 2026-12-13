/** Directory search text. Matches official floor rooms and facilities. */

export function entrySearchBlob(entry) {
  const parts = [];
  const push = (value) => {
    if (value === 0 || value) parts.push(String(value));
  };
  push(entry.nameZh);
  push(entry.nameKo);
  push(entry.nameEn);
  push(entry.labelEn);
  push(entry.hoursEn);
  push(entry.labelZh);
  push(entry.labelKo);
  push(entry.faqId);
  push(entry.timetableCode);
  push(entry.entryId);
  push(entry.textZh);
  push(entry.textKo);
  push(entry.summaryZh);
  push(entry.summaryKo);
  push(entry.hoursZh);
  push(entry.hoursKo);
  for (const item of entry.facilitiesZh || []) push(item);
  for (const item of entry.facilitiesKo || []) push(item);
  for (const phone of entry.phones || []) {
    push(phone.number);
    push(phone.labelZh);
    push(phone.labelKo);
  }
  for (const floor of entry.floors || []) {
    push(floor.floor);
    push(floor.labelZh);
    push(floor.labelKo);
    for (const room of floor.roomsAndUsesZh || []) push(room);
    for (const room of floor.roomsAndUsesKo || []) push(room);
  }
  return parts.join("\n").toLowerCase();
}

export function blobMatchesQuery(blob, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  if (blob.includes(q)) return true;
  if (q.includes("打印") && (blob.includes("复印") || blob.includes("복사실") || blob.includes("출력"))) return true;
  return false;
}

/** Official timetable room abbreviation, e.g. "1경-00": the part before "-" is the building abbreviation. */
export function timetableBase(entry) {
  const code = entry && entry.timetableCode ? String(entry.timetableCode) : "";
  return code ? code.split("-")[0].trim().toLowerCase() : "";
}

/** True when the query is exactly this building's abbreviation ("1경", "1경-", "1경-00" or "1경-101"). */
export function timetableCodeMatches(entry, query) {
  const base = timetableBase(entry);
  const q = String(query || "").trim().toLowerCase().replace(/\s+/g, "").replace(/[\u2010-\u2015\u2212]/g, "-");
  if (!base || !q) return false;
  if (q === base) return true;
  return q.startsWith(base + "-") && /^-\d*$/.test(q.slice(base.length));
}

/** True when the query names this place itself (Chinese, Korean or English name/label), not just a room inside it. */
export function nameMatchesQuery(entry, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return false;
  if (timetableCodeMatches(entry, q)) return true;
  return [entry.nameZh, entry.nameKo, entry.nameEn, entry.labelZh, entry.labelKo, entry.labelEn]
    .some((name) => name && String(name).toLowerCase().includes(q));
}
