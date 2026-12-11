<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Normaliza `domains` em bancos criados com a migration original do
 * stancl/tenancy (`2019_09_15_000020_create_domains_table`), cuja FK
 * `tenant_id` apontava para `tenants.id`. O tenant model real é
 * App\Models\Central\Organization (`organizations`).
 *
 * Idempotente: em banco limpo (schema já correto) não faz nada além de
 * remover o registro obsoleto da tabela `migrations`, se existir.
 */
return new class extends Migration
{
    private const FK_NAME = 'domains_tenant_id_foreign';

    public function up(): void
    {
        $this->ensurePrimaryKey();
        $this->ensureForeignKeyToOrganizations();

        DB::table('migrations')
            ->where('migration', '2019_09_15_000020_create_domains_table')
            ->delete();
    }

    /**
     * Sem reversão: voltar a FK para `tenants` reintroduziria o bug.
     */
    public function down(): void
    {
        // Intencionalmente irreversível.
    }

    private function ensurePrimaryKey(): void
    {
        $hasPk = DB::selectOne(
            "select 1 as ok from pg_constraint
             where conrelid = 'domains'::regclass and contype = 'p'",
        );

        if (! $hasPk) {
            DB::statement('ALTER TABLE domains ALTER COLUMN id SET NOT NULL');
            DB::statement('ALTER TABLE domains ADD PRIMARY KEY (id)');
        }
    }

    private function ensureForeignKeyToOrganizations(): void
    {
        $foreignKeys = DB::select(
            "select c.conname, c.confrelid::regclass::text as ref_table, c.confdeltype
             from pg_constraint c
             join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
             where c.conrelid = 'domains'::regclass
               and c.contype = 'f'
               and a.attname = 'tenant_id'",
        );

        $hasCorrectFk = false;

        foreach ($foreignKeys as $fk) {
            if ($fk->ref_table === 'organizations' && $fk->confdeltype === 'c') {
                $hasCorrectFk = true;

                continue;
            }

            DB::statement(sprintf('ALTER TABLE domains DROP CONSTRAINT "%s"', $fk->conname));
        }

        if ($hasCorrectFk) {
            return;
        }

        $orphans = DB::table('domains')
            ->whereNotIn('tenant_id', DB::table('organizations')->select('id'))
            ->pluck('domain', 'id');

        if ($orphans->isNotEmpty()) {
            throw new RuntimeException(sprintf(
                'Não é possível criar a FK domains.tenant_id -> organizations.id: %d domínio(s) sem organização correspondente (%s). '
                .'Corrija ou remova esses registros e rode a migration novamente.',
                $orphans->count(),
                $orphans->map(fn ($domain, $id) => "{$id}={$domain}")->implode(', '),
            ));
        }

        DB::statement(sprintf(
            'ALTER TABLE domains ADD CONSTRAINT "%s" FOREIGN KEY (tenant_id) REFERENCES organizations(id) ON DELETE CASCADE',
            self::FK_NAME,
        ));
    }
};
