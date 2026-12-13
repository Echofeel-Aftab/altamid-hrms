import { PhotoComponent } from '../shared/photo.component';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { I18n } from '../core/i18n';

interface ExceptionRow {
  id: string;
  name: string;
  code: string;
  department: string;
  flags: string[];
  detail: string;
}

interface ExceptionView {
  day: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  closed: string;
  counts: { late: number; absent: number; waiting: number; early: number; open: number };
  rows: ExceptionRow[];
}

@Component({
  selector: 'app-exceptions',
  imports: [FormsModule, RouterLink, PhotoComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-exclamation-circle"></i></span>
        <p class="eyebrow">{{ i18n.t('Attendance') }}</p>
        <h1>{{ i18n.t('Exceptions') }}</h1>
        <p class="lede">{{ i18n.t('Late arrivals, early exits, and missed punches against the company shift. Approved leave, work from home, on duty, weekly offs, and holidays stay off this list.') }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }
    @if (ok) { <p class="form-ok">{{ ok }}</p> }
    @if (view) {
      <div class="headcount">
        <article class="card"><strong>{{ view.counts.late }}</strong><span>{{ i18n.t('Late') }}</span></article>
        <article class="card"><strong>{{ view.counts.early }}</strong><span>{{ i18n.t('Left early') }}</span></article>
        <article class="card"><strong>{{ view.counts.absent }}</strong><span>{{ i18n.t('No punch') }}</span></article>
        <article class="card"><strong>{{ view.counts.open + view.counts.waiting }}</strong><span>{{ i18n.t('Open or not in') }}</span></article>
      </div>
      <section class="card">
        <form class="people-filters" (ngSubmit)="load()">
          <label class="sr" for="ex-day">{{ i18n.t('Day') }}</label>
          <input id="ex-day" type="date" name="day" [(ngModel)]="day" (ngModelChange)="load()">
          <label class="sr" for="ex-flag">{{ i18n.t('Show') }}</label>
          <select id="ex-flag" name="flag" [(ngModel)]="flag">
            <option value="">{{ i18n.t('All exceptions') }}</option>
            <option value="late">{{ i18n.t('Late') }}</option>
            <option value="early">{{ i18n.t('Left early') }}</option>
            <option value="absent">{{ i18n.t('No punch') }}</option>
            <option value="open">{{ i18n.t('No punch out') }}</option>
            <option value="waiting">{{ i18n.t('Not in yet') }}</option>
          </select>
        </form>
        <p class="muted">{{ i18n.t('Shift') }} {{ view.shiftStart }}–{{ view.shiftEnd }}. {{ i18n.t('A punch is late after') }} {{ view.graceMinutes }} {{ i18n.t('minutes') }}.</p>
        @if (view.closed) {
          <p class="muted">{{ view.closed }}. {{ i18n.t('Nothing is expected.') }}</p>
        } @else if (!shown.length) {
          <p class="muted">{{ i18n.t('No exceptions for this day.') }}</p>
        } @else {
          <ul class="plain">
            @for (row of shown; track row.id) {
              <li>
                <span class="li-person">
                  <app-photo size="sm" [personId]="row.id" [name]="row.name" />
                  <span>
                  <a [routerLink]="'/people/' + row.id"><strong>{{ row.name }}</strong></a>
                  <span class="muted">{{ row.code }}{{ row.department ? ' · ' + row.department : '' }} · {{ row.detail }}</span>
                  </span>
                </span>
                <span class="ex-actions">
                  <span class="pill">{{ label(row.flags[0]) }}</span>
                  @if (!isFuture()) {
                    <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy === row.id" (click)="regularize(row)" [attr.title]="i18n.t('Raise a regularization request with the shift times. It still needs approval.')"><i class="bi bi-clock-history"></i> {{ busy === row.id ? i18n.t('Sending…') : i18n.t('Regularize') }}</button>
                  }
                </span>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: [`
    .ex-actions { display: inline-flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: flex-end; }
  `],
})
export class ExceptionsComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly i18n = inject(I18n);
  view: ExceptionView | null = null;
  day = '';
  flag = '';
  error = '';
  ok = '';
  busy = '';

  isFuture(): boolean {
    return this.day > new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  /** The server checks scope, the day and duplicates; this only asks for the request. */
  async regularize(row: ExceptionRow): Promise<void> {
    this.error = '';
    this.ok = '';
    this.busy = row.id;
    try {
      await this.api.post('/v1/attendance/exceptions/regularize', { personId: row.id, day: this.day });
      this.ok = this.i18n.t('Regularization sent for') + ' ' + row.name + ' ' + this.i18n.t('on') + ' ' + this.day + '. ' + this.i18n.t('It now waits for approval.');
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not send the regularization.');
    } finally {
      this.busy = '';
    }
  }

  get shown(): ExceptionRow[] {
    const rows = this.view?.rows || [];
    return this.flag ? rows.filter((row) => row.flags.includes(this.flag)) : rows;
  }

  async ngOnInit(): Promise<void> {
    this.day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    await this.load();
  }

  label(flag: string): string {
    const names: Record<string, string> = { late: 'Late', early: 'Left early', absent: 'No punch', open: 'No punch out', waiting: 'Not in yet' };
    return names[flag] ? this.i18n.t(names[flag]) : flag;
  }

  async load(): Promise<void> {
    this.error = '';
    try {
      this.view = await this.api.get<ExceptionView>('/v1/attendance/exceptions?day=' + this.day);
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load exceptions.');
    }
  }
}
