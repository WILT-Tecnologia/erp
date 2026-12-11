import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { type Admin } from '../../core/auth/admin.model';
import { Modal } from '../../layout/modal/modal';
import { EmailFieldComponent } from '../../shared/components/fields/email-field/email-field.component';
import { TextFieldComponent } from '../../shared/components/fields/text-field/text-field.component';
import { NotificationService } from '../../shared/services/notification.service';
import { PASSWORD_HINT, PASSWORD_PATTERN } from '../../shared/utils/validators.util';

export interface AdminFormDialogData {
  admin?: Admin;
}

const PASSWORD_VALIDATORS = [Validators.required, Validators.pattern(PASSWORD_PATTERN)];

@Component({
  selector: 'app-admin-form-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, Modal, MatButtonModule, MatIconModule, TextFieldComponent, EmailFieldComponent],
  templateUrl: './admin-form-dialog.component.html',
})
export class AdminFormDialogComponent {
  data = inject<AdminFormDialogData>(MAT_DIALOG_DATA);

  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<AdminFormDialogComponent>);
  private readonly notification = inject(NotificationService);

  readonly isEdit: boolean;
  readonly form: ReturnType<AdminFormDialogComponent['buildForm']>;
  readonly passwordHint = PASSWORD_HINT;
  readonly changingPassword = signal(false);
  readonly showPasswordFields = computed(() => !this.isEdit || this.changingPassword());

  constructor() {
    this.isEdit = !!this.data.admin;
    this.form = this.buildForm();
  }

  private buildForm() {
    return this.fb.nonNullable.group({
      name: [this.data.admin?.name ?? '', Validators.required],
      email: [this.data.admin?.email ?? '', [Validators.required, Validators.email]],
      password: [{ value: '', disabled: this.isEdit }, this.isEdit ? [] : PASSWORD_VALIDATORS],
      password_confirmation: [{ value: '', disabled: this.isEdit }, this.isEdit ? [] : [Validators.required]],
    });
  }

  togglePasswordChange(): void {
    const { password, password_confirmation } = this.form.controls;
    const enabling = !this.changingPassword();

    if (enabling) {
      password.setValidators(PASSWORD_VALIDATORS);
      password_confirmation.setValidators([Validators.required]);
      password.enable();
      password_confirmation.enable();
    } else {
      password.reset('');
      password_confirmation.reset('');
      password.clearValidators();
      password_confirmation.clearValidators();
      password.disable();
      password_confirmation.disable();
    }

    password.updateValueAndValidity();
    password_confirmation.updateValueAndValidity();
    this.changingPassword.set(enabling);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notification.warning('Preencha todos os campos obrigatórios antes de salvar.');
      return;
    }
    const value = this.form.getRawValue();
    const sendPassword = this.showPasswordFields();

    if (sendPassword && value.password !== value.password_confirmation) {
      this.form.controls.password_confirmation.setErrors({ mismatch: true });
      this.form.controls.password_confirmation.markAsTouched();
      return;
    }

    this.dialogRef.close({
      name: value.name,
      email: value.email,
      ...(sendPassword ? { password: value.password, password_confirmation: value.password_confirmation } : {}),
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }
}
