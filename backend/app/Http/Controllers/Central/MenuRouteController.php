<?php

namespace App\Http\Controllers\Central;

use App\Http\Controllers\Controller;
use App\Http\Requests\Central\StoreMenuRouteRequest;
use App\Http\Requests\Central\UpdateMenuRouteRequest;
use App\Http\Resources\Central\MenuRouteResource;
use App\Models\Central\MenuRoute;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MenuRouteController extends Controller
{
    /**
     * Lista paginada e "flat" das rotas de menu (para a tabela do CRUD).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $perPage = min((int) $request->query('per_page', 15), 100);

        $menuRoutes = MenuRoute::query()
            ->with(['parent', 'permissions'])
            ->withCount('children')
            ->when($request->boolean('roots'), fn ($q) => $q->whereNull('parent_id'))
            ->when($request->query('category'), fn ($q, $category) => $q->where('category', $category))
            ->when($request->has('is_active'), function ($q) use ($request) {
                $q->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
            })
            ->when($request->query('search'), fn ($q, $search) => $q->where(function ($q) use ($search) {
                $q->where('title', 'ilike', "%{$search}%")
                  ->orWhere('slug', 'ilike', "%{$search}%")
                  ->orWhereHas('parent', fn ($q) => $q->where('title', 'ilike', "%{$search}%"))
                  ->orWhereHas('children', fn ($q) => $q->where(function ($q) use ($search) {
                      $q->where('title', 'ilike', "%{$search}%")->orWhere('slug', 'ilike', "%{$search}%");
                  }));
            }))
            ->orderBy('category')
            ->orderBy('sort_order')
            ->paginate($perPage);

        return MenuRouteResource::collection($menuRoutes);
    }

    /**
     * Árvore de rotas ativas (raízes + filhos recursivos), consumida pela sidebar.
     */
    public function tree(): AnonymousResourceCollection
    {
        $menuRoutes = MenuRoute::query()
            ->active()
            ->roots()
            ->with(['permissions', 'childrenRecursive'])
            ->orderBy('sort_order')
            ->get();

        return MenuRouteResource::collection($menuRoutes);
    }

    /**
     * Cria uma nova rota de menu.
     */
    public function store(StoreMenuRouteRequest $request): MenuRouteResource
    {
        $menuRoute = DB::connection('pgsql')->transaction(function () use ($request) {
            $menuRoute = MenuRoute::create($request->safe()->except(['permission_ids', 'children']));
            $menuRoute->permissions()->sync($request->validated('permission_ids'));

            if ($request->has('children')) {
                $this->syncChildren($menuRoute, $request->validated('children', []));
            }

            return $menuRoute;
        });

        return new MenuRouteResource($menuRoute->load(['parent', 'permissions'])->loadCount('children'));
    }

    /**
     * Exibe uma rota específica.
     */
    public function show(MenuRoute $menuRoute): MenuRouteResource
    {
        return new MenuRouteResource($menuRoute->load([
            'parent',
            'permissions',
            'childrenRecursive',
        ])->loadCount('children'));
    }

    /**
     * Atualiza uma rota de menu.
     */
    public function update(UpdateMenuRouteRequest $request, MenuRoute $menuRoute): MenuRouteResource
    {
        DB::connection('pgsql')->transaction(function () use ($request, $menuRoute) {
            $oldSlug = $menuRoute->slug;
            $menuRoute->update($request->safe()->except(['permission_ids', 'children']));

            if ($request->has('permission_ids')) {
                $menuRoute->permissions()->sync($request->validated('permission_ids'));
            }

            if ($request->has('children')) {
                $this->syncChildren($menuRoute, $request->validated('children', []));
            } elseif ($oldSlug !== $menuRoute->slug) {
                $this->reprefixDescendants($menuRoute, $oldSlug);
            }
        });

        return new MenuRouteResource($menuRoute->fresh(['parent', 'permissions'])->loadCount('children'));
    }

    /**
     * Sincroniza as rotas-filhas cadastradas dentro do formulário do pai:
     * cria as novas, atualiza as existentes e remove as que saíram do
     * payload. Filhos herdam categoria e permissões do pai. Quando um filho
     * traz `children`, o mesmo sync é aplicado a ele (qualquer profundidade).
     */
    private function syncChildren(MenuRoute $parent, array $children): void
    {
        $keptIds = collect($children)->pluck('id')->filter()->all();

        $removed = $parent->children()->whereNotIn('id', $keptIds)->withCount('children')->get();
        $blocked = $removed->filter(fn (MenuRoute $child) => $child->children_count > 0);

        if ($blocked->isNotEmpty()) {
            throw ValidationException::withMessages([
                'children' => 'As rotas ' . $blocked->pluck('title')->join(', ')
                    . ' possuem rotas-filhas vinculadas. Remova ou mova os filhos antes de excluir.',
            ]);
        }

        $removed->each(fn (MenuRoute $child) => $child->delete());

        $permissionIds = $parent->permissions()->pluck('permission_definitions.id')->all();

        foreach ($children as $data) {
            $attributes = [
                'title' => $data['title'],
                'slug' => $data['slug'],
                'icon' => $data['icon'] ?? null,
                'sort_order' => $data['sort_order'],
                'is_active' => $data['is_active'] ?? true,
                'category' => $parent->category,
                'parent_id' => $parent->id,
            ];

            if (! empty($data['id'])) {
                $child = $parent->children()->findOrFail($data['id']);
                $oldSlug = $child->slug;
                $child->update($attributes);

                // Com filhas no payload, os slugs delas já vêm com o novo prefixo.
                if ($oldSlug !== $child->slug && ! array_key_exists('children', $data)) {
                    $this->reprefixDescendants($child, $oldSlug);
                }
            } else {
                // Reaproveita um filho excluído antes com o mesmo slug (o índice único inclui os excluídos).
                $child = MenuRoute::onlyTrashed()->where('slug', $data['slug'])->first();

                if ($child) {
                    $child->restore();
                    $child->update($attributes);
                } else {
                    $child = MenuRoute::create($attributes);
                }
            }

            $child->permissions()->sync($permissionIds);

            if (array_key_exists('children', $data) && is_array($data['children'])) {
                $this->syncChildren($child, $data['children']);
            }
        }
    }

    /**
     * Quando o slug de um item muda, reescreve o prefixo dos descendentes
     * (ex.: /admin → /painel leva /admin/dashboard → /painel/dashboard).
     */
    private function reprefixDescendants(MenuRoute $menuRoute, string $oldSlug): void
    {
        foreach ($menuRoute->children()->get() as $child) {
            $childOldSlug = $child->slug;

            if (str_starts_with($childOldSlug, $oldSlug . '/')) {
                $child->update(['slug' => $menuRoute->slug . substr($childOldSlug, strlen($oldSlug))]);
                $this->reprefixDescendants($child, $childOldSlug);
            }
        }
    }

    /**
     * Remove uma rota de menu.
     *
     * Bloqueado se existirem rotas-filhas vinculadas — o usuário precisa
     * remover ou mover os filhos antes de excluir o pai.
     */
    public function destroy(MenuRoute $menuRoute): JsonResponse
    {
        if ($menuRoute->children()->exists()) {
            return response()->json([
                'message' => 'Esta rota possui rotas-filhas vinculadas. Remova ou mova os filhos antes de excluir.',
                'children' => $menuRoute->children()->get(['id', 'title', 'slug']),
            ], 422);
        }

        $menuRoute->delete();

        return response()->json(null, 204);
    }
}
