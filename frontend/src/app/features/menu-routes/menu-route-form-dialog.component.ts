import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { startWith } from 'rxjs';

import { Modal } from '../../layout/modal/modal';
import { NumberFieldComponent } from '../../shared/components/fields/number-field/number-field.component';
import { SwitchFieldComponent } from '../../shared/components/fields/switch-field/switch-field.component';
import { TextFieldComponent } from '../../shared/components/fields/text-field/text-field.component';
import { IconPickerDialogComponent } from '../../shared/components/icon-picker-dialog/icon-picker-dialog.component';
import { NotificationService } from '../../shared/services/notification.service';
import { type MenuRoute, type MenuRouteFormValue } from './menu-route.model';
import { openChildFormDialog } from './menu-route-child-form-dialog.component';
import { MenuRouteChildrenGridComponent } from './menu-route-children-grid.component';
import {
  childPrefixOf,
  type MenuRouteChildRow,
  toChildPayload,
  toChildRows,
  trimSlashes,
  upsertRow,
} from './menu-route-slug.util';

export interface MenuRouteFormDialogData {
  menuRoute?: MenuRoute;
}

@Component({
  selector: 'app-menu-route-form-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    Modal,
    MatButtonModule,
    MatTabsModule,
    MenuRouteChildrenGridComponent,
    TextFieldComponent,
    NumberFieldComponent,
    SwitchFieldComponent,
  ],
  templateUrl: './menu-route-form-dialog.component.html',
})
export class MenuRouteFormDialogComponent {
  data = inject<MenuRouteFormDialogData>(MAT_DIALOG_DATA);

  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<MenuRouteFormDialogComponent>);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);

  readonly isEdit = !!this.data.menuRoute;

  readonly form = this.fb.nonNullable.group({
    title: [this.data.menuRoute?.title ?? '', Validators.required],
    slug: [this.data.menuRoute?.slug ?? '', Validators.required],
    icon: [this.data.menuRoute?.icon ?? ''],
    category: [this.data.menuRoute?.category ?? '', Validators.required],
    sort_order: [this.data.menuRoute?.sort_order ?? 0, Validators.required],
    is_active: [this.data.menuRoute?.is_active ?? true],
  });

  private readonly slugValue = toSignal(
    this.form.controls.slug.valueChanges.pipe(startWith(this.form.controls.slug.value)),
    { initialValue: this.form.controls.slug.value },
  );

  /** Caminho completo deste item, ex.: `/admin`. */
  readonly fullSlug = computed(() => {
    const slug = trimSlashes(this.slugValue() ?? '');
    return slug ? `/${slug}` : '';
  });

  /** Prefixo exibido nas rotas filhas, ex.: `/admin/`. */
  readonly childPrefix = computed(() => childPrefixOf(this.fullSlug()));

  /** Árvore de rotas filhas em memória — aplicada no backend quando o item é salvo. */
  readonly children = signal<MenuRouteChildRow[]>(
    toChildRows(this.data.menuRoute?.children, this.data.menuRoute?.slug ?? ''),
  );

  openChildForm(child?: MenuRouteChildRow): void {
    openChildFormDialog(this.dialog, this.childPrefix(), this.children(), child)
      .afterClosed()
      .subscribe((row) => {
        if (!row) return;
        this.children.update((rows) => upsertRow(rows, row));
      });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notification.warning('Preencha todos os campos obrigatórios antes de salvar.');
      return;
    }
    const value = this.form.getRawValue();

    const payload: MenuRouteFormValue = {
      title: value.title,
      slug: this.fullSlug() || null,
      icon: value.icon || null,
      category: value.category,
      parent_id: null,
      sort_order: value.sort_order,
      is_active: value.is_active,
      children: toChildPayload(this.children(), this.childPrefix()),
    };
    this.dialogRef.close(payload);
  }

  cancel(): void {
    this.dialogRef.close();
  }

  openIconPicker(): void {
    const ref = this.dialog.open(IconPickerDialogComponent, {
      width: '480px',
      data: { selected: this.form.controls.icon.value || null },
    });
    ref.afterClosed().subscribe((name) => {
      if (!name) return;
      this.form.controls.icon.setValue(name);
    });
  }
}
