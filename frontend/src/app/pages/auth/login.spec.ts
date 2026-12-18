import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Login } from './login';

function setup(login: ReturnType<typeof vi.fn>, query: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    imports: [Login],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { login } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }
    ]
  });
  const router = TestBed.inject(Router);
  const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(Login);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const fill = (username: string, password: string) => {
    for (const [id, value] of [['#username', username], ['#password', password]]) {
      const input = el.querySelector<HTMLInputElement>(id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  };
  const submit = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  return { fixture, el, fill, submit, navigateByUrl };
}

describe('Login', () => {
  it('asks for both fields', async () => {
    const login = vi.fn();
    const { el, submit } = setup(login);
    await submit();
    expect(el.textContent).toContain('Enter your username.');
    expect(el.textContent).toContain('Enter your password.');
    expect(login).not.toHaveBeenCalled();
  });

  it('shows a loading state while signing in, then goes where the person was heading', async () => {
    const pending = new Subject<void>();
    const { el, fill, submit, fixture, navigateByUrl } = setup(vi.fn(() => pending), { next: '/kpis' });
    fill('sam', 'secret');
    await submit();
    const button = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Signing in');

    pending.next();
    pending.complete();
    await fixture.whenStable();
    expect(navigateByUrl).toHaveBeenCalledWith('/kpis');
  });

  it('does not follow a link that leaves the app', async () => {
    const { fill, submit, navigateByUrl } = setup(vi.fn(() => of(undefined)), { next: '//evil.example' });
    fill('sam', 'secret');
    await submit();
    expect(navigateByUrl).toHaveBeenCalledWith('/overview');
  });

  it('shows the error and lets the person try again', async () => {
    const wrong = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 401, error: { message: 'Invalid username or password.' } })));
    const { el, fill, submit } = setup(wrong);
    fill('sam', 'bad');
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Invalid username or password.');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('explains why the person is here after signing out or expiry', () => {
    expect(setup(vi.fn(), { reason: 'signed-out' }).el.textContent).toContain('You signed out.');
    TestBed.resetTestingModule();
    expect(setup(vi.fn(), { reason: 'expired' }).el.textContent).toContain('Your session ended.');
  });
});
