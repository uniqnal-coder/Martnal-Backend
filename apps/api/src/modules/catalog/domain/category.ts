import type { CategoryIcon } from '@martnal/shared';

export interface CategoryRecord {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string | null;
  icon: CategoryIcon;
  imageUrl: string | null;
  imagePath: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** As the API returns it (see docs/API.md Category). */
export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: CategoryIcon;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
  children: Category[];
}

export interface CategoryInput {
  name: string;
  slug: string;
  description: string | null;
  icon: CategoryIcon;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
}

const bySort = (a: CategoryRecord, b: CategoryRecord) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/**
 * Top-level categories with their sub-categories. A parent's productCount includes its
 * children's products.
 */
export function buildCategoryTree(rows: CategoryRecord[], counts: Map<string, number>): Category[] {
  const view = (r: CategoryRecord, children: Category[]): Category => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    imageUrl: r.imageUrl,
    icon: r.icon,
    parentId: r.parentId,
    sortOrder: r.sortOrder,
    isActive: r.isActive,
    productCount: (counts.get(r.id) ?? 0) + children.reduce((n, c) => n + c.productCount, 0),
    children,
  });
  const ids = new Set(rows.map((r) => r.id));
  return rows
    .filter((r) => r.parentId === null || !ids.has(r.parentId))
    .sort(bySort)
    .map((parent) =>
      view(
        parent,
        rows
          .filter((r) => r.parentId === parent.id)
          .sort(bySort)
          .map((child) => view(child, [])),
      ),
    );
}

/** A category and its sub-categories' ids (product lists include sub-categories). */
export function withDescendants(rows: CategoryRecord[], id: string): string[] {
  return [id, ...rows.filter((r) => r.parentId === id).map((r) => r.id)];
}
