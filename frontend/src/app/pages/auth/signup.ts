import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, messageOf } from '../../core/auth.service';
import { Brand } from '../../ui/brand';

export const USERNAME_PATTERN = /^[a-z][a-z0-9_.-]{2,31}$/i;

@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink, Brand],
  styleUrl: './auth-form.css',
  template: `
    <div class="wrap">
      <header class="page bar"><app-brand /></header>
      <main class="center">
        <section class="card panel" aria-labelledby="title">
          <div>
            <h1 id="title">Create account</h1>
            <p class="muted small">Accounts can download KPI and alarm data. Everything here is demo data.</p>
          </div>

          @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label for="username">Username</label>
              <input id="username" class="input" formControlName="username" autocomplete="username" autocapitalize="none" spellcheck="false"
                [attr.aria-invalid]="shown('username')" [attr.aria-describedby]="shown('username') ? 'username-hint username-error' : 'username-hint'" />
              <p class="muted small" id="username-hint">3 to 32 characters: letters, numbers, dot, dash or underscore. Start with a letter.</p>
              @if (shown('username')) {
                <p class="field-error" id="username-error">{{ usernameError() }}</p>
              }
            </div>

            <div class="field">
              <label for="password">Password</label>
              <div class="input-group">
                <input id="password" class="input" formControlName="password" autocomplete="new-password"
                  [type]="reveal() ? 'text' : 'password'" [attr.aria-invalid]="shown('password')" [attr.aria-describedby]="shown('password') ? 'password-hint password-error' : 'password-hint'" />
                <button type="button" class="btn btn-secondary" (click)="reveal.set(!reveal())" [attr.aria-pressed]="reveal()">
                  {{ reveal() ? 'Hide' : 'Show' }}<span class="sr-only"> password</span>
                </button>
              </div>
              <p class="muted small" id="password-hint">At least 8 characters.</p>
              @if (shown('password')) { <p class="field-error" id="password-error">Use at least 8 characters.</p> }
            </div>

            <button type="submit" class="btn btn-primary" [disabled]="loading()">{{ loading() ? 'Creating account' : 'Create account' }}</button>
          </form>

          <div class="alt">
            <span>Already have an account? <a routerLink="/login">Sign in</a></span>
            <a routerLink="/">Back to the start page</a>
          </div>
        </section>
      </main>
    </div>
  `
})
export class Signup {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(USERNAME_PATTERN)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]]
  });
  protected readonly reveal = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  private readonly submitted = signal(false);

  protected shown(name: 'username' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected usernameError(): string {
    const errors = this.form.controls.username.errors;
    if (errors?.['taken']) return 'That username is taken. Try another.';
    if (errors?.['required']) return 'Choose a username.';
    return 'Use 3 to 32 letters, numbers, dots, dashes or underscores, and start with a letter.';
  }

  protected submit(): void {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid) return;

    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    this.auth.signup(username, password).subscribe({
      next: () => void this.router.navigate(['/overview']),
      error: (e: unknown) => {
        this.loading.set(false);
        if (e instanceof HttpErrorResponse && e.status === 409) {
          this.form.controls.username.setErrors({ taken: true });
          this.form.controls.username.markAsTouched();
        } else {
          this.error.set(messageOf(e));
        }
      }
    });
  }
}
