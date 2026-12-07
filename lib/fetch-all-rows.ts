// Supabase/PostgREST caps each response (1,000 rows by default) without an error,
// so totals silently go wrong once a table grows past it. Read page by page.
// Callers must order by a unique column last (e.g. "id") so pages never overlap.
export const PAGE_SIZE = 1000

type PageResult<T> = { data: T[] | null; error: unknown }

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) return rows
  }
}
