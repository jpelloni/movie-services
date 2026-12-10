import type { PageRequest } from "../repositories/types.js";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: PaginationMeta;
}

export function toPageRequest(page: number, pageSize: number): PageRequest {
  return { offset: (page - 1) * pageSize, limit: pageSize };
}

export function paginated<T>(data: T[], page: number, pageSize: number, totalItems: number): Paginated<T> {
  return {
    data,
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) },
  };
}
