const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in YYYY-MM-DD form (rejects 0000-00-00, partial dates like 2021-00-00, and 2025-02-31). */
export const isRealDate = (v: string) => {
  if (!ISO.test(v) || v < "1900-01-01") return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
