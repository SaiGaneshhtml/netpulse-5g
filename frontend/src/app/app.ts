import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DisplayService } from './core/display.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />'
})
export class App {
  /** Created here so day and night colours are right on every page. */
  protected readonly display = inject(DisplayService);
}
