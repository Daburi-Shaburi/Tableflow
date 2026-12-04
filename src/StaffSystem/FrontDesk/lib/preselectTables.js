/**
 * Pre-selects the best-fitting available table(s) for a party's pax count:
 * - Single-table fit (e.g., 1–4 pax on 4-seat tables -> Table 1, or smallest fitting table)
 * - Multi-table fit (e.g., 5–8 pax -> 2 tables, 9–12 pax -> 3 tables, etc.)
 *   preferring the fewest tables needed, minimal leftover seats, and lowest table numbers.
 *
 * @param {Array<{ table_id: number, table_number: number, capacity: number, state: string }>} tables
 * @param {number} rawPax
 * @returns {number[]} Array of pre-selected table_id values
 */
export function preselectTablesForPax(tables = [], rawPax = 0) {
  const pax = Number(rawPax) || 0;
  const available = (tables || [])
    .filter((t) => t && t.state === 'available')
    .sort((a, b) => Number(a.table_number) - Number(b.table_number));

  if (available.length === 0 || pax <= 0) {
    return [];
  }

  // 1. Prefer a single available table that fits pax (smallest sufficient capacity, lowest table_number)
  const singleFits = available.filter((t) => (Number(t.capacity) || 0) >= pax);
  if (singleFits.length > 0) {
    singleFits.sort((a, b) => {
      const capDiff = (Number(a.capacity) || 0) - (Number(b.capacity) || 0);
      return capDiff !== 0 ? capDiff : Number(a.table_number) - Number(b.table_number);
    });
    return [singleFits[0].table_id];
  }

  // 2. Otherwise combine available tables until seats >= pax
  const firstCap = Number(available[0].capacity) || 0;
  const allSameCapacity = available.every((t) => (Number(t.capacity) || 0) === firstCap);

  if (allSameCapacity || available.length > 18) {
    const chosen = [];
    let seats = 0;
    for (const t of available) {
      chosen.push(t.table_id);
      seats += Number(t.capacity) || 0;
      if (seats >= pax) break;
    }
    return chosen;
  }

  // Exact minimal-table-count, minimal-waste combination search when capacities differ
  let best = null;
  const current = [];

  function search(startIdx, sumSeats) {
    if (best && current.length > best.count) return;
    if (sumSeats >= pax) {
      const candidate = {
        ids: [...current],
        count: current.length,
        waste: sumSeats - pax,
      };
      if (
        !best ||
        candidate.count < best.count ||
        (candidate.count === best.count && candidate.waste < best.waste)
      ) {
        best = candidate;
      }
      return;
    }

    for (let i = startIdx; i < available.length; i++) {
      current.push(available[i].table_id);
      search(i + 1, sumSeats + (Number(available[i].capacity) || 0));
      current.pop();
    }
  }

  search(0, 0);
  return best ? best.ids : available.map((t) => t.table_id);
}
