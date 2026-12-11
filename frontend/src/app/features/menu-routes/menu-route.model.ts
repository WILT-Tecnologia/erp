export interface MenuRoutePermission {
  id: string;
  name: string;
  label: string;
  description: string | null;
}

export interface MenuRoute {
  id: string;
  title: string;
  slug: string | null;
  icon: string | null;
  category: string;
  sort_order: number;
  parent_id: string | null;
  is_active: boolean;
  parent?: MenuRoute | null;
  permissions: MenuRoutePermission[];
  children: MenuRoute[];
  children_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface MenuRouteFormValue {
  title: string;
  slug: string | null;
  icon: string | null;
  category: string;
  sort_order: number;
  parent_id: string | null;
  is_active: boolean;
  /** Rotas-filhas cadastradas dentro do pai — quando enviado, o backend sincroniza (cria/atualiza/remove). */
  children?: MenuRouteChildFormValue[];
}

export interface MenuRouteChildFormValue {
  id?: string;
  title: string;
  /** Caminho completo, ex.: `/admin/dashboard`. */
  slug: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  /** Filhas desta rota — sincronizadas recursivamente pelo backend. */
  children?: MenuRouteChildFormValue[];
}
