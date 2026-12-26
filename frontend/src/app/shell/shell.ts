import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { LIVE } from '../core/sites';
import { LiveService } from '../core/live.service';
import { TourService } from '../core/tour.service';
import { AgentService } from '../core/agent.service';
import { AgentChat } from '../ui/agent-chat';
import { Footer } from '../ui/footer';
import { Tour } from '../ui/tour';
import { Brand } from '../ui/brand';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, AgentChat, Brand, Footer, Tour],
  styleUrl: './shell.css',
  template: `
    <header class="top">
      <div class="page row">
        <app-brand />
        <nav class="nav" aria-label="Main">
          @for (item of items; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="current" #link="routerLinkActive" [attr.aria-current]="link.isActive ? 'page' : null">{{ item.name }}</a>
          }
        </nav>

        <div class="who">
          <span class="conn" [class]="live.state()" role="status">
            <span class="dot" aria-hidden="true"></span>
            {{ live.state() === 'live' ? (live.transport() === 'polling' ? 'Live (refreshing)' : 'Live') : live.state() === 'connecting' ? 'Connecting' : 'Reconnecting' }}
          </span>
          @if (auth.isGuest()) {
            <span class="chip">Guest</span>
          } @else {
            <span class="name">{{ auth.user()?.username }}</span>
            <span class="chip">{{ auth.role() === 'admin' ? 'Admin' : 'User' }}</span>
          }
          <button type="button" class="btn btn-quiet help" (click)="tour.start()" aria-label="Open the welcome tour"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><path d="M6.2 6.3a1.9 1.9 0 113 1.5c-.7.5-1.2.8-1.2 1.6M8 11.6v.1" /></svg> Help</button>
          <button type="button" class="btn btn-quiet" (click)="leave()">{{ auth.isGuest() ? 'Leave demo' : 'Sign out' }}</button>
        </div>
      </div>
    </header>

    @if (auth.isGuest()) {
      <div class="banner" role="status">
        <div class="page banner-row">
          <p>{{ realData ? "You're viewing live data" : "You're viewing demo data" }}. Sign up to download it.</p>
          <span class="banner-actions">
            <a routerLink="/signup" class="btn btn-primary">Create account</a>
            <a routerLink="/login" class="btn btn-secondary">Sign in</a>
          </span>
        </div>
      </div>
    }

    <div [class.beside]="agent.open()">
      <main class="page content"><router-outlet /></main>
      <app-footer />
    </div>
    <app-agent-chat />
    <app-tour />
  `
})
export class Shell implements OnInit, OnDestroy {
  protected readonly realData = LIVE;
  protected readonly auth = inject(AuthService);
  protected readonly live = inject(LiveService);
  protected readonly tour = inject(TourService);
  protected readonly agent = inject(AgentService);
  protected readonly items = [
    { name: 'Overview', path: '/overview' },
    { name: 'KPIs', path: '/kpis' },
    { name: 'Alarms', path: '/alarms' },
    { name: 'Inventory', path: '/inventory' },
    { name: 'Guide', path: '/guide' }
  ];

  ngOnInit(): void {
    this.live.start();
    // New visitors get the welcome tour once.
    setTimeout(() => this.tour.startIfNew(), 700);
  }

  ngOnDestroy(): void {
    this.live.stop();
  }

  protected leave(): void {
    this.agent.clear();
    this.live.stop();
    this.auth.logout('signed-out', this.auth.isGuest() ? '/' : '/login');
  }
}
