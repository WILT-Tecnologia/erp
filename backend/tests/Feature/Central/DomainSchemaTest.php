<?php

use App\Models\Central\Domain;
use App\Models\Central\Organization;
use Illuminate\Support\Facades\DB;

it('domains tem primary key uuid em id', function () {
    $pk = DB::selectOne(
        "select a.attname, format_type(a.atttypid, a.atttypmod) as type
         from pg_constraint c
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.conrelid = 'domains'::regclass and c.contype = 'p'",
    );

    expect($pk)->not->toBeNull()
        ->and($pk->attname)->toBe('id')
        ->and($pk->type)->toBe('uuid');
});

it('domains.tenant_id referencia organizations com cascade', function () {
    $fks = DB::select(
        "select c.confrelid::regclass::text as ref_table, c.confdeltype
         from pg_constraint c
         join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.conrelid = 'domains'::regclass and c.contype = 'f' and a.attname = 'tenant_id'",
    );

    expect($fks)->toHaveCount(1)
        ->and($fks[0]->ref_table)->toBe('organizations')
        ->and($fks[0]->confdeltype)->toBe('c');
});

it('cria domínio via HasDomains e resolve a organização pelo domínio', function () {
    $org = makeOrganization();

    $domain = $org->domains()->create(['domain' => 'igreja-teste.localhost']);

    expect($domain)->toBeInstanceOf(Domain::class)
        ->and($domain->tenant_id)->toBe($org->id)
        ->and($domain->organization->is($org))->toBeTrue()
        ->and($org->fresh()->domains)->toHaveCount(1);
});

it('remove os domínios em cascata ao apagar a organização', function () {
    $org = makeOrganization();
    $org->domains()->create(['domain' => 'cascata.localhost']);

    DB::table('organizations')->where('id', $org->id)->delete();

    expect(Domain::where('tenant_id', $org->id)->count())->toBe(0);
});

/**
 * Cria a organização sem disparar o pipeline do stancl (CreateDatabase/MigrateDatabase):
 * aqui só interessa a relação `domains`, não o provisionamento do schema do tenant.
 */
function makeOrganization(): Organization
{
    return Organization::withoutEvents(fn () => Organization::factory()->create());
}
