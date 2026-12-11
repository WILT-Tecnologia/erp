<?php

namespace App\Http\Requests\Central\Concerns;

use App\Models\Central\MenuRoute;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

/**
 * Regras das rotas-filhas cadastradas dentro do formulário do pai
 * (aba "Rotas filhas" do CRUD de menu), em qualquer profundidade.
 */
trait ValidatesMenuRouteChildren
{
    protected function childrenRules(): array
    {
        return [
            'children' => ['sometimes', 'array'],
            'children.*.id' => ['nullable', 'uuid', 'exists:menu_routes,id'],
            'children.*.title' => ['required', 'string', 'max:150'],
            'children.*.slug' => ['required', 'string', 'max:255'],
            'children.*.icon' => ['nullable', 'string', 'max:100'],
            'children.*.sort_order' => ['required', 'integer', 'min:0'],
            'children.*.is_active' => ['nullable', 'boolean'],
            // Netos e demais níveis: validados em validateChildren().
            'children.*.children' => ['sometimes', 'array'],
        ];
    }

    /**
     * Valida a árvore de rotas-filhas (qualquer profundidade): cada filho
     * precisa começar com "{slug do pai}/", ser único no payload inteiro e
     * único na tabela (ignorando o próprio registro).
     */
    protected function validateChildren(Validator $validator, ?string $parentSlug, ?string $parentId): void
    {
        $children = $this->input('children');
        if (! is_array($children) || $parentSlug === null) {
            return;
        }

        $seen = [];
        $this->validateChildrenLevel($validator, $children, $parentSlug, $parentId, 'children', $seen);
    }

    /**
     * @param  array<int, mixed>  $children
     * @param  array<int, string>  $seen  slugs já vistos no payload
     */
    private function validateChildrenLevel(
        Validator $validator,
        array $children,
        string $parentSlug,
        ?string $parentId,
        string $path,
        array &$seen,
    ): void {
        $prefix = rtrim($parentSlug, '/') . '/';
        $nested = $path !== 'children';

        foreach ($children as $i => $child) {
            $key = "{$path}.{$i}";

            if (! is_array($child)) {
                $validator->errors()->add($key, 'Rota filha inválida.');
                continue;
            }

            $slug = $child['slug'] ?? null;
            $id = $child['id'] ?? null;

            // O 1º nível é coberto por childrenRules(); os demais são checados aqui.
            if ($nested) {
                if (! is_string($child['title'] ?? null) || trim($child['title']) === '' || mb_strlen($child['title']) > 150) {
                    $validator->errors()->add("{$key}.title", 'O título da rota filha é obrigatório (até 150 caracteres).');
                }
                if (! is_string($slug) || $slug === '' || strlen($slug) > 255) {
                    $validator->errors()->add("{$key}.slug", 'A rota da rota filha é obrigatória.');
                }
                if (! is_int($child['sort_order'] ?? null) || $child['sort_order'] < 0) {
                    $validator->errors()->add("{$key}.sort_order", 'A ordem da rota filha deve ser um inteiro ≥ 0.');
                }
                if (isset($child['icon']) && (! is_string($child['icon']) || strlen($child['icon']) > 100)) {
                    $validator->errors()->add("{$key}.icon", 'Ícone inválido.');
                }
                if (isset($child['is_active']) && ! is_bool($child['is_active'])) {
                    $validator->errors()->add("{$key}.is_active", 'O campo ativo deve ser verdadeiro ou falso.');
                }
                if ($id !== null && ! (is_string($id) && Str::isUuid($id))) {
                    $validator->errors()->add("{$key}.id", 'Identificador inválido.');
                    $id = null;
                }
            }

            if (isset($child['children']) && ! is_array($child['children'])) {
                $validator->errors()->add("{$key}.children", 'As rotas filhas devem ser uma lista.');
            }

            if (! is_string($slug) || $slug === '') {
                continue;
            }

            if (! str_starts_with($slug, $prefix) || strlen($slug) <= strlen($prefix)) {
                $validator->errors()->add("{$key}.slug", "A rota filha deve começar com {$prefix}.");
                continue;
            }

            if (in_array($slug, $seen, true)) {
                $validator->errors()->add("{$key}.slug", "A rota {$slug} está duplicada.");
                continue;
            }
            $seen[] = $slug;

            // Registros excluídos (soft delete) com o mesmo slug são restaurados no save.
            $taken = MenuRoute::query()
                ->where('slug', $slug)
                ->when($id, fn ($q) => $q->where('id', '!=', $id))
                ->exists();

            if ($taken) {
                $validator->errors()->add("{$key}.slug", "A rota {$slug} já está em uso.");
            }

            if ($id && ($parentId === null || ! MenuRoute::where('id', $id)->where('parent_id', $parentId)->exists())) {
                $validator->errors()->add("{$key}.id", 'Este item não é filho da rota em edição.');
                $id = null;
            }

            if (is_array($child['children'] ?? null)) {
                // Filho novo (sem id) não tem netos salvos: qualquer id abaixo dele é rejeitado.
                $this->validateChildrenLevel($validator, $child['children'], $slug, $id, "{$key}.children", $seen);
            }
        }
    }
}
