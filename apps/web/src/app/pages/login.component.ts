import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { safeReturnUrl } from '../core/auth-nav';
import { PasswordToggleDirective } from '../shared/password-toggle.directive';

import { I18n } from '../core/i18n';
type Mode = 'password' | 'otp';
type OtpChannel = 'email' | 'sms';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, PasswordToggleDirective],
  template: `
    <div class="auth-page">
      <div class="auth-scene" aria-hidden="true">
        <div class="auth-grid"></div>
        <div class="auth-glow auth-glow-a"></div>
        <div class="auth-glow auth-glow-b"></div>
      </div>
      <main class="auth-shell">
        <section class="auth-hero">
          <p class="auth-kicker">Altamid Solutions</p>
          <h2>{{ i18n.t('Run HR and payroll without the spreadsheet gymnastics.') }}</h2>
          <p>{{ i18n.t('People, attendance, leave, and announcements in the same navy-and-gold workspace as the rest of Altamid.') }}</p>
          <ul class="auth-pills">
            <li><i class="bi bi-people"></i> {{ i18n.t('People') }}</li>
            <li><i class="bi bi-clock"></i> {{ i18n.t('Attendance') }}</li>
            <li><i class="bi bi-calendar2-week"></i> {{ i18n.t('Leave') }}</li>
            <li><i class="bi bi-megaphone"></i> {{ i18n.t('Announcements') }}</li>
          </ul>
        </section>
        <form class="auth-card" (ngSubmit)="submit()">
          <div class="auth-lang">
            <label for="auth-lang"><i class="bi bi-translate" aria-hidden="true"></i><span class="auth-lang-word">{{ i18n.t('Language') }}</span></label>
            <select id="auth-lang" name="language" [ngModel]="i18n.code()" (ngModelChange)="i18n.choose($event)" [attr.aria-label]="i18n.t('Language')">
              @for (lang of i18n.languages; track lang.id) { <option [value]="lang.id">{{ lang.native }} · {{ lang.name }}</option> }
            </select>
          </div>
          <div class="auth-brand">
            <span class="brand-mark"><img src="brand/logo-icon.png" alt="Altamid"></span>
            <strong>Altamid</strong>
            <span>HRMS & Payroll</span>
          </div>
          <h1>{{ step === 'mfa' ? i18n.t('Authenticator') : i18n.t('Sign in') }}</h1>
          <p class="auth-lead">{{ i18n.t(lead) }}</p>
          @if (notice) { <div class="form-ok">{{ i18n.t(notice) }}</div> }
          @if (error) { <div class="form-error">{{ i18n.t(error) }}</div> }

          @if (step === 'mfa') {
            <div class="auth-field">
              <label for="mfa">{{ i18n.t('Authenticator or backup code') }}</label>
              <div class="auth-input">
                <i class="bi bi-phone"></i>
                <input id="mfa" name="mfa" inputmode="numeric" autocomplete="one-time-code" [(ngModel)]="mfaCode" [placeholder]="i18n.t('6-digit code')" required>
              </div>
            </div>
            <button class="btn btn-gold" type="submit" [disabled]="busy"><i class="bi bi-shield-check"></i> {{ busy ? i18n.t('Checking…') : i18n.t('Continue') }}</button>
            <button class="btn btn-ghost" type="button" (click)="resetFlow()" [disabled]="busy">{{ i18n.t('Back') }}</button>
          } @else {
            <div class="auth-modes" role="tablist" [attr.aria-label]="i18n.t('Sign-in method')">
              <button type="button" role="tab" [attr.aria-selected]="mode === 'password'" [class.is-on]="mode === 'password'" (click)="mode = 'password'">
                <i class="bi bi-key" aria-hidden="true"></i> {{ i18n.t('Password') }}
              </button>
              <button type="button" role="tab" [attr.aria-selected]="mode === 'otp'" [class.is-on]="mode === 'otp'" (click)="mode = 'otp'">
                <i class="bi bi-phone" aria-hidden="true"></i> {{ i18n.t('One-time code') }}
              </button>
            </div>

            @if (mode === 'password') {
              <div class="auth-field">
                <label for="email">{{ i18n.t('Work email') }}</label>
                <div class="auth-input">
                  <i class="bi bi-envelope"></i>
                  <input id="email" name="email" type="email" autocomplete="username" [(ngModel)]="email" placeholder="you@company.com" required>
                </div>
              </div>
              <div class="auth-field">
                <label for="password">{{ i18n.t('Password') }}</label>
                <div class="auth-input">
                  <i class="bi bi-shield-lock"></i>
                  <input id="password" name="password" type="password" autocomplete="current-password" [(ngModel)]="password" [placeholder]="i18n.t('Password')" required>
                </div>
              </div>
              <a class="auth-forgot" routerLink="/forgot">{{ i18n.t('Forgot password?') }}</a>
              <button class="btn btn-gold" type="submit" [disabled]="busy"><i class="bi bi-box-arrow-in-right"></i> {{ busy ? i18n.t('Signing in…') : i18n.t('Sign in') }}</button>
            } @else {
              <div class="auth-modes auth-modes-sub" role="tablist" [attr.aria-label]="i18n.t('Code channel')">
                <button type="button" role="tab" [attr.aria-selected]="otpChannel === 'email'" [class.is-on]="otpChannel === 'email'" (click)="otpChannel = 'email'">{{ i18n.t('Email') }}</button>
                <button type="button" role="tab" [attr.aria-selected]="otpChannel === 'sms'" [class.is-on]="otpChannel === 'sms'" (click)="otpChannel = 'sms'">{{ i18n.t('Mobile') }}</button>
              </div>
              @if (!otpSent) {
                <div class="auth-field">
                  <label for="otp-id">{{ otpChannel === 'email' ? i18n.t('Work email') : i18n.t('Mobile number') }}</label>
                  <div class="auth-input">
                    <i class="bi" [class]="otpChannel === 'email' ? 'bi-envelope' : 'bi-phone'"></i>
                    <input id="otp-id" name="otpId" [type]="otpChannel === 'email' ? 'email' : 'tel'" [(ngModel)]="otpIdentity" [placeholder]="otpChannel === 'email' ? 'you@company.com' : '10-digit mobile'" required>
                  </div>
                </div>
                <button class="btn btn-gold" type="submit" [disabled]="busy"><i class="bi bi-send"></i> {{ busy ? i18n.t('Sending…') : i18n.t('Send code') }}</button>
              } @else {
                <div class="auth-field">
                  <label for="otp-code">{{ i18n.t('One-time code') }}</label>
                  <div class="auth-input">
                    <i class="bi bi-key"></i>
                    <input id="otp-code" name="otpCode" inputmode="numeric" autocomplete="one-time-code" [(ngModel)]="otpCode" [placeholder]="i18n.t('6-digit code')" required>
                  </div>
                </div>
                <button class="btn btn-gold" type="submit" [disabled]="busy"><i class="bi bi-box-arrow-in-right"></i> {{ busy ? i18n.t('Signing in…') : i18n.t('Sign in') }}</button>
                <button class="btn btn-ghost" type="button" (click)="otpSent = false; otpCode = ''" [disabled]="busy">{{ i18n.t('Send again') }}</button>
              }
            }
            <p class="auth-switch">{{ i18n.t('New company?') }} <a routerLink="/start">{{ i18n.t('Create your workspace') }}</a></p>
          }
        </form>
      </main>
    </div>
  `,
  styles: [`
    .auth-modes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      align-items: stretch;
      gap: 4px;
      box-sizing: border-box;
      width: 100%;
      margin: 0 0 18px;
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: #eef2f6;
    }
    .auth-modes button {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      height: 40px;
      margin: 0;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--navy-800);
      font: inherit;
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      transition: background .15s ease, color .15s ease;
    }
    .auth-modes button i { font-size: 15px; line-height: 1; color: inherit; opacity: 0.7; }
    .auth-modes button:hover { background: rgba(255, 255, 255, 0.7); }
    .auth-modes button.is-on {
      background: var(--navy-800);
      color: #fff;
    }
    .auth-modes button.is-on i { color: var(--gold-400); opacity: 1; }
    .auth-modes-sub { margin-top: -6px; margin-bottom: 16px; }
    .auth-lang { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin: 0 0 12px; }
    .auth-lang label { display: inline-flex; align-items: center; gap: 6px; margin: 0; color: var(--muted); font-size: 12px; font-weight: 700; }
    .auth-lang select { width: auto; min-width: 150px; height: 34px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: #fff; color: var(--navy-800); font: inherit; font-size: 13px; font-weight: 600; }
    :host-context(html.theme-dark) .auth-lang label { color: #c5d0da; }
    :host-context(html.theme-dark) .auth-lang select { background: #121920; border-color: var(--border); color: #eef3f8; }
    .auth-card .btn-ghost { margin-top: 10px; width: 100%; }
    :host-context(html.theme-dark) .auth-modes {
      background: #121920;
      border-color: var(--border);
    }
    :host-context(html.theme-dark) .auth-modes button { color: #eef3f8; }
    :host-context(html.theme-dark) .auth-modes button:hover { background: rgba(255, 255, 255, 0.06); }
    :host-context(html.theme-dark) .auth-modes button.is-on {
      background: var(--gold-500);
      color: #1b222b;
    }
    :host-context(html.theme-dark) .auth-modes button.is-on i { color: #1b222b; }
  `],
})
export class LoginComponent implements OnInit {
  readonly i18n = inject(I18n);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  mode: Mode = 'password';
  step: 'sign' | 'mfa' = 'sign';
  email = '';
  password = '';
  otpChannel: OtpChannel = 'email';
  otpIdentity = '';
  otpCode = '';
  otpSent = false;
  mfaTicket = '';
  mfaCode = '';
  error = '';
  notice = '';
  busy = false;

  get lead(): string {
    if (this.step === 'mfa') return 'Enter the code from Google Authenticator, or an 8-digit backup code.';
    if (this.mode === 'otp') return this.otpSent ? 'Enter the code we sent you.' : 'We will send a short code to your email or mobile.';
    return 'Use the work email your company set up.';
  }

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'idle') {
      this.notice = 'You were signed out after 2 hours without activity. Sign in to pick up where you left off.';
    } else if (reason === 'expired') {
      this.notice = 'Your session ended. Sign in to continue where you left off.';
    }
  }

  resetFlow(): void {
    this.step = 'sign';
    this.mfaTicket = '';
    this.mfaCode = '';
    this.error = '';
  }

  async submit(): Promise<void> {
    this.error = '';
    this.busy = true;
    try {
      if (this.step === 'mfa') {
        await this.finish(await this.api.post<LoginResult>('/v1/auth/mfa/verify', { ticket: this.mfaTicket, code: this.mfaCode }));
        return;
      }
      if (this.mode === 'password') {
        await this.finish(await this.api.post<LoginResult>('/v1/auth/login', { email: this.email, password: this.password }));
        return;
      }
      if (!this.otpSent) {
        const result = await this.api.post<{ message: string }>('/v1/auth/otp/start', {
          channel: this.otpChannel,
          identity: this.otpIdentity,
        });
        this.otpSent = true;
        this.notice = result.message;
        return;
      }
      await this.finish(await this.api.post<LoginResult>('/v1/auth/otp/verify', {
        channel: this.otpChannel,
        identity: this.otpIdentity,
        code: this.otpCode,
      }));
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Sign-in failed.';
    } finally {
      this.busy = false;
    }
  }

  private async finish(result: LoginResult): Promise<void> {
    if (result.mfaRequired && result.ticket) {
      this.step = 'mfa';
      this.mfaTicket = result.ticket;
      this.notice = '';
      return;
    }
    if (!result.token) throw new Error('Sign-in failed.');
    this.api.setToken(result.token);
    void this.api.get('/v1/me');
    void this.api.get('/v1/home');
    const back = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    await this.router.navigateByUrl(back || '/');
  }
}

interface LoginResult {
  token?: string;
  mfaRequired?: boolean;
  ticket?: string;
  name?: string;
}
