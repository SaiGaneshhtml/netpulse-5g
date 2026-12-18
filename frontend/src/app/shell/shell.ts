import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { LiveService } from '../core/live.service';
import { Brand } from '../ui/brand';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Brand],
  styleUrl: './shell.css',
  template: `
    <header class="top">
      <div class="page row">
        <app-brand />

        <div class="who">
          <span class="conn" [class]="live.state()" role="status">
            <span class="dot" aria-hidden="true"></span>
            {{ live.state() === 'live' ? 'Live' : live.state() === 'connecting' ? 'Connecting' : 'Reconnecting' }}
          </span>
          @if (auth.isGuest()) {
            <span class="chip">Guest</span>
          } @else {
            <span class="name">{{ auth.user()?.username }}</span>
            <span class="chip">{{ auth.role() === 'admin' ? 'Admin' : 'User' }}</span>
          }
          <button type="button" class="btn btn-quiet" (click)="leave()">{{ auth.isGuest() ? 'Leave demo' : 'Sign out' }}</button>
        </div>
      </div>

      <nav class="page nav" aria-label="Main">
        @for (item of items; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="current" #link="routerLinkActive" [attr.aria-current]="link.isActive ? 'page' : null">{{ item.name }}</a>
        }
      </nav>
    </header>

    @if (auth.isGuest()) {
      <div class="banner" role="status">
        <div class="page banner-row">
          <p>You're viewing demo data. Sign up to download it.</p>
          <span class="banner-actions">
            <a routerLink="/signup" class="btn btn-primary">Create account</a>
            <a routerLink="/login" class="btn btn-secondary">Sign in</a>
          </span>
        </div>
      </div>
    }

    <main class="page content"><router-outlet /></main>
  `
})
export class Shell implements OnInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  protected readonly live = inject(LiveService);
  protected readonly items = [
    { name: 'Overview', path: '/overview' },
    { name: 'KPIs', path: '/kpis' },
    { name: 'Alarms', path: '/alarms' },
    { name: 'Inventory', path: '/inventory' }
  ];

  ngOnInit(): void {
    this.live.start();
  }

  ngOnDestroy(): void {
    this.live.stop();
  }

  protected leave(): void {
    this.live.stop();
    this.auth.logout('signed-out', this.auth.isGuest() ? '/' : '/login');
  }
}
