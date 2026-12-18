import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, messageOf } from '../../core/auth.service';
import { safeNext } from '../../core/guards';
import { Brand } from '../../ui/brand';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Brand],
  styleUrl: './auth-form.css',
  template: `
    <div class="wrap">
      <header class="page bar"><app-brand /></header>
      <main class="center">
        <section class="card panel" aria-labelledby="title">
          <h1 id="title">Sign in</h1>

          @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
          @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label for="username">Username</label>
              <input id="username" class="input" formControlName="username" autocomplete="username" autocapitalize="none" spellcheck="false"
                [attr.aria-invalid]="shown('username')" [attr.aria-describedby]="shown('username') ? 'username-error' : null" />
              @if (shown('username')) { <p class="field-error" id="username-error">Enter your username.</p> }
            </div>

            <div class="field">
              <label for="password">Password</label>
              <div class="input-group">
                <input id="password" class="input" formControlName="password" autocomplete="current-password"
                  [type]="reveal() ? 'text' : 'password'"
                  [attr.aria-invalid]="shown('password')" [attr.aria-describedby]="shown('password') ? 'password-error' : null" />
                <button type="button" class="btn btn-secondary" (click)="reveal.set(!reveal())" [attr.aria-pressed]="reveal()">
                  {{ reveal() ? 'Hide' : 'Show' }}<span class="sr-only"> password</span>
                </button>
              </div>
              @if (shown('password')) { <p class="field-error" id="password-error">Enter your password.</p> }
            </div>

            <button type="submit" class="btn btn-primary" [disabled]="loading()">{{ loading() ? 'Signing in' : 'Sign in' }}</button>
          </form>

          <div class="alt">
            <span>New here? <a routerLink="/signup">Create an account</a></span>
            <a routerLink="/">Back to the start page</a>
          </div>
        </section>
      </main>
    </div>
  `
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required]
  });
  protected readonly reveal = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  private readonly submitted = signal(false);

  protected readonly notice = signal(
    ({ expired: 'Your session ended. Please sign in again.', 'signed-out': 'You signed out.' } as Record<string, string>)[
      this.route.snapshot.queryParamMap.get('reason') ?? ''
    ] ?? ''
  );

  protected shown(name: 'username' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    this.error.set('');
    this.notice.set('');
    if (this.form.invalid) return;

    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    this.auth.login(username, password).subscribe({
      next: () => void this.router.navigateByUrl(safeNext(this.route.snapshot.queryParamMap.get('next'))),
      error: (e: unknown) => {
        this.loading.set(false);
        this.error.set(messageOf(e));
      }
    });
  }
}
