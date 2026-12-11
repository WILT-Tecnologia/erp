<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Schema canônico de `domains` (substitui a migration publicada pelo
 * stancl/tenancy `2019_09_15_000020_create_domains_table`).
 *
 * O tenant model da aplicação é App\Models\Central\Organization, então
 * `tenant_id` referencia `organizations.id`, e não `tenants.id`.
 *
 * Bancos legados que ainda têm a tabela criada pela migration antiga do pacote
 * são ignorados aqui e normalizados por `2026_11_22_000000_repair_domains_schema`.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('domains')) {
            return;
        }

        Schema::create('domains', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('domain', 255)->unique();
            $table->string('tenant_id');

            $table->timestamps();
            $table->foreign('tenant_id')->references('id')->on('organizations')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('domains');
    }
};
