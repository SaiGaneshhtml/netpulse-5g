import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { apiUrl } from './api-url';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const isApi = request.url.startsWith('/api/');
  const isSignIn = request.url.startsWith('/api/auth/') && request.url !== '/api/auth/me';
  const token = auth.token();

  // The API may live on another address (Render), so API paths are completed here, in one place.
  const target = isApi ? request.clone({ url: apiUrl(request.url) }) : request;
  const outgoing = isApi && !isSignIn && token ? target.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : target;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && isApi && !isSignIn) auth.logout('expired');
      return throwError(() => error);
    })
  );
};
