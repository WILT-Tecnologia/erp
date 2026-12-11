import { Component, computed, inject, input, model, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';

import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { DataGridComponent } from '../../shared/components/data-grid/data-grid.component';
import { type GridColumn } from '../../shared/components/data-grid/data-grid.types';
import { NotificationService } from '../../shared/services/notification.service';
import { type MenuRouteChildRow, sortRows } from './menu-route-slug.util';

/**
 * Tabela "Rotas filhas" compartilhada pelos dialogs de item de menu e de rota
 * filha. Ativar/desativar e excluir alteram `rows` aqui mesmo; adicionar e
 * editar são delegados ao dialog hospedeiro (que abre o formulário da filha).
 */
@Component({
  selector: 'app-menu-route-children-grid',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatMenuModule, DataGridComponent],
  templateUrl: './menu-route-children-grid.component.html',
})
export class MenuRouteChildrenGridComponent {
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);

  readonly rows = model.required<MenuRouteChildRow[]>();
  /** Prefixo das filhas, ex.: `/admin/`. */
  readonly prefix = input.required<string>();
  readonly persistKey = input('menu-route-children');

  readonly add = output<void>();
  readonly edit = output<MenuRouteChildRow>();

  readonly sortedRows = computed(() => sortRows(this.rows()));

  readonly columns: GridColumn<MenuRouteChildRow>[] = [
    { key: 'is_active', label: 'Ativo', type: 'status', valueFn: (row) => (row.is_active ? 'Sim' : 'Não') },
    { key: 'title', label: 'Título', sortable: true },
    {
      key: 'segment',
      label: 'Rota',
      sortable: true,
      monospace: true,
      valueFn: (row) => this.prefix() + row.segment,
    },
    { key: 'icon', label: 'Ícone', type: 'icon', valueFn: (row) => row.icon },
    { key: 'sort_order', label: 'Ordem', sortable: true },
    { key: 'children', label: 'Filhas', valueFn: (row) => String(row.children.length) },
  ];

  readonly statusFn = (row: MenuRouteChildRow): boolean => row.is_active;

  toggle(row: MenuRouteChildRow): void {
    this.rows.update((rows) => rows.map((r) => (r.key === row.key ? { ...r, is_active: !r.is_active } : r)));
  }

  remove(row: MenuRouteChildRow): void {
    if (row.children.length > 0) {
      this.notification.warning(`"${row.title}" possui rotas filhas próprias. Remova-as antes de excluí-la.`);
      return;
    }
    const ref = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Excluir rota filha',
        message: `Deseja excluir "${row.title}"? A exclusão será aplicada ao salvar.`,
      },
    });
    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;
      this.rows.update((rows) => rows.filter((r) => r.key !== row.key));
    });
  }
}
