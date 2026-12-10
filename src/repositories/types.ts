export type SortOrder = "asc" | "desc";

export interface PageRequest {
  /** Zero-based row offset. */
  offset: number;
  limit: number;
}

export interface PagedRows<T> {
  rows: T[];
  total: number;
}
