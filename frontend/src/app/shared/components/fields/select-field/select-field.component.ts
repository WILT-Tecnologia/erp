import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import { type CellTone, labelTone, type ToneMode } from '../../../utils/cell-tone.util';
import { BaseFieldComponent } from '../base-field.component';

export interface SelectFieldOption<T> {
  value: T;
  label: string;
}

@Component({
  selector: 'app-select-field',
  standalone: true,
  imports: [NgTemplateOutlet, ReactiveFormsModule, MatFormFieldModule, MatSelectModule],
  templateUrl: './select-field.component.html',
  host: { style: 'display: contents' },
})
export class SelectFieldComponent<T> extends BaseFieldComponent<T> {
  readonly options = input.required<SelectFieldOption<T>[]>();
  readonly multiple = input(false);
  readonly compareWith = input<(a: T, b: T) => boolean>((a, b) => a === b);
  /**
   * Coloração dos rótulos: 'auto' (padrão) pinta boolean-like (Sim/Não,
   * Ativo/Inativo) de verde/vermelho; 'status' também pinta os demais de
   * laranja; false desativa.
   */
  readonly tone = input<ToneMode>('auto');

  toneOf(label: string): CellTone {
    return labelTone(label, this.tone());
  }

  /** Opção correspondente ao valor atual (para o mat-select-trigger). */
  get selectedOption(): SelectFieldOption<T> | undefined {
    const value = this.innerControl.value;
    if (value === null || value === undefined) return undefined;
    const compare = this.compareWith();
    return this.options().find((option) => compare(option.value, value));
  }
}
