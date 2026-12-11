import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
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
import { MenuRouteChildrenGridComponent } from './menu-route-children-grid.component';
import {
  childPrefixOf,
  type MenuRouteChildRow,
  nextOrder,
  SEGMENT_ERRORS,
  SEGMENT_PATTERN,
  trimSlashes,
  upsertRow,
} from './menu-route-slug.util';

export interface MenuRouteChildFormDialogData {
  child?: MenuRouteChildRow;
  /** Prefixo do pai exibido antes do segmento, ex.: `/admin/`. */
  prefix: string;
  /** Segmentos já usados pelos irmãos (exceto o próprio item em edição). */
  takenSegments: string[];
  /** Ordem sugerida para uma rota nova. */
  nextOrder: number;
}

let newRowSeq = 0;

/** Abre o formulário de uma rota filha sob `prefix`, entre os irmãos `siblings`. */
export function openChildFormDialog(
  dialog: MatDialog,
  prefix: string,
  siblings: MenuRouteChildRow[],
  child?: MenuRouteChildRow,
) {
  const others = siblings.filter((row) => row.key !== child?.key);
  return dialog.open<MenuRouteChildFormDialogComponent, MenuRouteChildFormDialogData, MenuRouteChildRow>(
    MenuRouteChildFormDialogComponent,
    {
      data: {
        child,
        prefix,
        takenSegments: others.map((row) => row.segment),
        nextOrder: nextOrder(siblings),
      },
    },
  );
}

@Component({
  selector: 'app-menu-route-child-form-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    Modal,
    MatButtonModule,
    MatTabsModule,
    TextFieldComponent,
    NumberFieldComponent,
    SwitchFieldComponent,
    MenuRouteChildrenGridComponent,
  ],
  templateUrl: './menu-route-child-form-dialog.component.html',
})
export class MenuRouteChildFormDialogComponent {
  readonly data = inject<MenuRouteChildFormDialogData>(MAT_DIALOG_DATA);

  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<MenuRouteChildFormDialogComponent>);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);

  readonly segmentErrors = SEGMENT_ERRORS;
  readonly isEdit = !!this.data.child;

  readonly form = this.fb.nonNullable.group({
    is_active: [this.data.child?.is_active ?? true],
    title: [this.data.child?.title ?? '', Validators.required],
    segment: [
      this.data.child?.segment ?? '',
      [Validators.required, Validators.pattern(SEGMENT_PATTERN), this.uniqueSegment()],
    ],
    icon: [this.data.child?.icon ?? ''],
    sort_order: [this.data.child?.sort_order ?? this.data.nextOrder, [Validators.required, Validators.min(0)]],
  });

  /** Filhas desta rota — em memória até o Salvar do item raiz. */
  readonly children = signal<MenuRouteChildRow[]>(this.data.child?.children ?? []);

  private readonly segmentValue = toSignal(
    this.form.controls.segment.valueChanges.pipe(startWith(this.form.controls.segment.value)),
    { initialValue: this.form.controls.segment.value },
  );

  /** Prefixo das filhas desta rota, ex.: `/admin/dashboard/`. */
  readonly childPrefix = computed(() =>
    childPrefixOf(`${this.data.prefix}${trimSlashes(this.segmentValue() ?? '')}`),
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
      this.notification.warning('Corrija os campos destacados antes de continuar.');
      return;
    }
    const value = this.form.getRawValue();
    const row: MenuRouteChildRow = {
      key: this.data.child?.key ?? `new-${++newRowSeq}`,
      id: this.data.child?.id,
      title: value.title.trim(),
      segment: trimSlashes(value.segment),
      icon: value.icon,
      sort_order: value.sort_order,
      is_active: value.is_active,
      children: this.children(),
    };
    this.dialogRef.close(row);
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

  private uniqueSegment() {
    const taken = new Set(this.data.takenSegments.map((segment) => segment.toLowerCase()));
    return (control: AbstractControl<string>): ValidationErrors | null =>
      taken.has(trimSlashes(control.value ?? '').toLowerCase()) ? { duplicate: true } : null;
  }
}
