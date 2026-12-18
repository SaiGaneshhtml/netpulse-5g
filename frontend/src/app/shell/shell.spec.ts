import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { LiveService } from '../core/live.service';
import { Role } from '../core/models';
import { Shell } from './shell';

function setup(role: Role) {
  const live = { state: signal('live'), data: signal(null), start: vi.fn(), stop: vi.fn() };
  const auth = { user: signal({ username: 'sam', role }), role: signal(role), isGuest: signal(role === 'guest'), logout: vi.fn() };
  TestBed.configureTestingModule({
    imports: [Shell],
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }, { provide: LiveService, useValue: live }]
  });
  const fixture = TestBed.createComponent(Shell);
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, live, auth, fixture };
}

describe('Shell', () => {
  it('tells guests they are viewing demo data and offers sign-up', () => {
    const { el } = setup('guest');
    expect(el.querySelector('.banner')?.textContent).toContain("You're viewing demo data. Sign up to download it.");
    expect(el.textContent).toContain('Leave demo');
  });

  it('does not show the guest banner to accounts', () => {
    const { el } = setup('user');
    expect(el.querySelector('.banner')).toBeNull();
    expect(el.textContent).toContain('sam');
    expect(el.textContent).toContain('Sign out');
  });

  it('shows the admin role in words', () => {
    expect(setup('admin').el.textContent).toContain('Admin');
  });

  it('lists the four screens and marks the live connection', () => {
    const { el } = setup('user');
    expect([...el.querySelectorAll('nav a')].map(a => a.textContent?.trim())).toEqual(['Overview', 'KPIs', 'Alarms', 'Inventory']);
    expect(el.querySelector('.conn')?.textContent).toContain('Live');
  });

  it('starts the live updates and stops them when it closes', () => {
    const { live, fixture } = setup('user');
    expect(live.start).toHaveBeenCalled();
    fixture.destroy();
    expect(live.stop).toHaveBeenCalled();
  });

  it('sends guests to the start page and others to login when they leave', () => {
    const guest = setup('guest');
    guest.el.querySelector<HTMLButtonElement>('.who .btn')!.click();
    expect(guest.auth.logout).toHaveBeenCalledWith('signed-out', '/');
    TestBed.resetTestingModule();
    const user = setup('user');
    user.el.querySelector<HTMLButtonElement>('.who .btn')!.click();
    expect(user.auth.logout).toHaveBeenCalledWith('signed-out', '/login');
  });
});
