import { type MenuRoute, type MenuRouteChildFormValue } from './menu-route.model';

/** Segmento(s) de rota sem barra inicial/final, ex.: `dashboard` ou `people/students`. */
export const SEGMENT_PATTERN = /^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/;

export const SEGMENT_ERRORS = {
  pattern: () => 'Use apenas o segmento, sem "/" no início ou no fim.',
  duplicate: () => 'Já existe uma rota filha com este segmento.',
};

/** Linha da tabela "Rotas filhas" — mantida em memória até o Salvar do item raiz. */
export interface MenuRouteChildRow {
  /** Chave local estável (linhas novas ainda não têm `id`). */
  key: string;
  id?: string;
  title: string;
  /** Só o segmento final, ex.: `dashboard`. */
  segment: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  /** Rotas filhas desta rota (qualquer profundidade). */
  children: MenuRouteChildRow[];
}

export function trimSlashes(value: string, keepLeading = false): string {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, '');
  return keepLeading ? `/${trimmed}` : trimmed;
}

/** `/admin/dashboard` com pai `/admin` → `dashboard`. */
export function stripPrefix(slug: string, parentSlug: string): string {
  const prefix = `${trimSlashes(parentSlug, true)}/`.replace(/\/{2,}/g, '/');
  return trimSlashes(slug.startsWith(prefix) ? slug.slice(prefix.length) : slug);
}

/** Prefixo exibido antes do segmento das filhas, ex.: `/admin` → `/admin/`. */
export function childPrefixOf(slug: string): string {
  return `${slug || '/'}/`.replace(/\/{2,}/g, '/');
}

/** Converte a árvore vinda da API em linhas editáveis (recursivo). */
export function toChildRows(routes: MenuRoute[] | undefined, parentSlug: string): MenuRouteChildRow[] {
  return (routes ?? []).map((route) => ({
    key: route.id,
    id: route.id,
    title: route.title,
    segment: stripPrefix(route.slug ?? '', parentSlug),
    icon: route.icon ?? '',
    sort_order: route.sort_order,
    is_active: route.is_active,
    children: toChildRows(route.children, route.slug ?? ''),
  }));
}

/** Monta o payload aninhado das filhas a partir do prefixo do pai, ex.: `/admin/`. */
export function toChildPayload(rows: MenuRouteChildRow[], prefix: string): MenuRouteChildFormValue[] {
  return rows.map((row) => {
    const slug = `${prefix}${trimSlashes(row.segment)}`;
    return {
      ...(row.id ? { id: row.id } : {}),
      title: row.title,
      slug,
      icon: row.icon || null,
      sort_order: row.sort_order,
      is_active: row.is_active,
      children: toChildPayload(row.children, childPrefixOf(slug)),
    };
  });
}

export function sortRows(rows: MenuRouteChildRow[]): MenuRouteChildRow[] {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
}

/** Substitui a linha com a mesma `key` ou adiciona ao final. */
export function upsertRow(rows: MenuRouteChildRow[], row: MenuRouteChildRow): MenuRouteChildRow[] {
  return rows.some((existing) => existing.key === row.key)
    ? rows.map((existing) => (existing.key === row.key ? row : existing))
    : [...rows, row];
}

/** Próxima ordem sugerida (de 10 em 10). */
export function nextOrder(rows: MenuRouteChildRow[]): number {
  return rows.reduce((max, row) => Math.max(max, row.sort_order), 0) + 10;
}
