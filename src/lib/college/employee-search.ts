export interface SearchableEmployee {
  id: string;
  fullName: string;
  email: string;
  status: string;
}

/**
 * Filters employees by trimmed, case-insensitive substring match against
 * fullName or email across all statuses.
 */
export function filterEmployeesByQuery<T extends SearchableEmployee>(
  employees: T[],
  rawQuery: string
): T[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return employees;

  return employees.filter((emp) => {
    const name = (emp.fullName ?? "").toLowerCase();
    const email = (emp.email ?? "").toLowerCase();
    return name.includes(query) || email.includes(query);
  });
}
