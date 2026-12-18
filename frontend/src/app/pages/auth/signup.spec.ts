import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { throwError, of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Signup } from './signup';

function setup(signup = vi.fn(() => of(undefined))) {
  TestBed.configureTestingModule({ imports: [Signup], providers: [provideRouter([]), { provide: AuthService, useValue: { signup } }] });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(Signup);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = async (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(id)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  };
  const submit = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  return { fixture, el, type, submit, signup, navigate };
}

describe('Signup', () => {
  it('shows what is wrong without calling the server', async () => {
    const { el, submit, signup } = setup();
    await submit();
    expect(el.textContent).toContain('Choose a username.');
    expect(el.textContent).toContain('Use at least 8 characters.');
    expect(signup).not.toHaveBeenCalled();
  });

  it('explains a bad username after the person leaves the field', async () => {
    const { el, type } = setup();
    await type('#username', '9lives');
    expect(el.querySelector('#username')!.getAttribute('aria-invalid')).toBe('true');
    expect(el.textContent).toContain('start with a letter');
  });

  it('toggles the password between hidden and visible', async () => {
    const { el, fixture } = setup();
    const password = el.querySelector<HTMLInputElement>('#password')!;
    const toggle = el.querySelector<HTMLButtonElement>('.input-group button')!;
    expect(password.type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('creates the account and opens the overview', async () => {
    const { type, submit, signup, navigate } = setup();
    await type('#username', 'New_User');
    await type('#password', 'long-enough-password');
    await submit();
    expect(signup).toHaveBeenCalledWith('New_User', 'long-enough-password');
    expect(navigate).toHaveBeenCalledWith(['/overview']);
  });

  it('says when the username is taken', async () => {
    const taken = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'That username is taken.' } })));
    const { el, type, submit, navigate } = setup(taken);
    await type('#username', 'sam');
    await type('#password', 'long-enough-password');
    await submit();
    expect(el.textContent).toContain('That username is taken. Try another.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows a server problem as an alert', async () => {
    const down = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 0 })));
    const { el, type, submit } = setup(down);
    await type('#username', 'sam');
    await type('#password', 'long-enough-password');
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Can't reach the server");
  });
});
