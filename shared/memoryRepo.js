// Same methods as server/mongoRepo.js, kept in memory. For the demo and tests.
export function memoryRepo(data = {}, onChange = () => {}) {
  const rows = (c) => (data[c] ||= []);
  const matches = (q) => (row) => Object.entries(q).every(([k, v]) => row[k] === v);
  return {
    async find(c, q) { return rows(c).filter(matches(q)).map((r) => ({ ...r })); },
    async insert(c, row) { rows(c).push({ ...row }); onChange(data); },
    async update(c, q, patch) {
      const hit = rows(c).filter(matches(q));
      hit.forEach((r) => Object.assign(r, patch));
      onChange(data);
      return hit.length;
    },
    async remove(c, q) {
      data[c] = rows(c).filter((r) => !matches(q)(r));
      onChange(data);
    },
  };
}
