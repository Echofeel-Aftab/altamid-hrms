import { PhotoComponent } from '../shared/photo.component';
import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { I18n } from '../core/i18n';
import { BoardRow, clock, PunchState } from '../core/models';
import { SessionStore } from '../core/session.store';
import { DataColumn, DataTableComponent } from '../shared/data-table.component';
import { LeaveTypePickComponent } from '../shared/leave-type-pick.component';
import { PunchClockComponent } from '../shared/punch-clock.component';
import { Sweet } from '../shared/sweet';

interface CalDay {
  day: string;
  status: string;
  label: string;
  firstIn?: string;
  lastOut?: string;
  hours?: string;
  regularized?: boolean;
  leave?: { name: string; status: string; portion: string } | null;
  punches: Array<{ kind: string; note: string; at: string }>;
  request: { id: string; kind: string; status: string; inTime: string; outTime: string; hours?: string; place: string; reason: string } | null;
}

interface TipRow {
  label: string;
  value: string;
}

interface CalendarView {
  month: string;
  year: string;
  today: string;
  shiftStart: string;
  shiftEnd: string;
  canEditHolidays: boolean;
  leaveTypes: Array<{ id: string; name: string; entitled: number; left: number }>;
  holidays: Array<{ id: string; day: string; name: string }>;
  days: CalDay[];
}

interface TeamPerson {
  name: string;
  code: string;
  status: string;
  label: string;
}

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
interface ReaderRow { id: string; name: string; kind: string; location: string; path: string; url?: string; sample?: string; hint?: string; lastSeen: string }
interface LiveRow { id: string; name: string; code: string; kind: string; at: string; reader: string }

type DeskTab = 'today' | 'month' | 'team' | 'holidays' | 'devices';

@Component({
  selector: 'app-attendance',
  imports: [FormsModule, DataTableComponent, LeaveTypePickComponent, PunchClockComponent, PhotoComponent],
  template: `
    <div class="page-head att-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-clock"></i></span>
        <p class="eyebrow">{{ i18n.t('Time') }}</p>
        <h1>{{ i18n.t('Attendance') }}</h1>
        <p class="lede">{{ tabLede }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }
    @if (ok) { <p class="form-ok">{{ ok }}</p> }

    <div class="seg-tabs att-tabs" role="tablist" [attr.aria-label]="i18n.t('Attendance sections')">
      <button type="button" role="tab" [attr.aria-selected]="tab === 'today'" [class.is-on]="tab === 'today'" (click)="setTab('today')">
        <i class="bi bi-sun"></i> {{ i18n.t('Today') }}
      </button>
      <button type="button" role="tab" [attr.aria-selected]="tab === 'month'" [class.is-on]="tab === 'month'" (click)="setTab('month')">
        <i class="bi bi-calendar3"></i> {{ i18n.t('My month') }}
        @if (picked.length) { <span class="chip is-warn">{{ picked.length }}</span> }
      </button>
      <button type="button" role="tab" [attr.aria-selected]="tab === 'team'" [class.is-on]="tab === 'team'" (click)="setTab('team')">
        <i class="bi bi-people"></i> {{ i18n.t("Who's in") }}
        @if (inNow) { <span class="chip">{{ inNow }}</span> }
      </button>
      <button type="button" role="tab" [attr.aria-selected]="tab === 'holidays'" [class.is-on]="tab === 'holidays'" (click)="setTab('holidays')">
        <i class="bi bi-balloon"></i> {{ i18n.t('Holidays') }}
        @if (calendar?.holidays?.length) { <span class="chip">{{ calendar!.holidays.length }}</span> }
      </button>
      @if (canConnect) {
        <button type="button" role="tab" [attr.aria-selected]="tab === 'devices'" [class.is-on]="tab === 'devices'" (click)="setTab('devices')">
          <i class="bi bi-fingerprint"></i> {{ i18n.t('Devices') }}
          @if (readers.length) { <span class="chip">{{ readers.length }}</span> }
        </button>
      }
    </div>

    @if (tab === 'today') {
      <div class="desk-board att-desk">
        <div class="desk-tile is-hero">
          @if (mine) {
            <app-punch-clock [state]="mine" (changed)="punched($event)" />
          } @else {
            <section class="card clock-card is-empty">
              <strong>{{ i18n.t('No punch clock yet') }}</strong>
              <p class="muted">{{ i18n.t('Ask HR to link this sign-in to a person.') }}</p>
            </section>
          }
        </div>
        <div class="desk-tile">
          <section class="card att-snap">
            <div class="card-head">
              <h2><i class="bi bi-activity"></i> {{ i18n.t('Right now') }}</h2>
              <button type="button" class="btn btn-ghost btn-sm" (click)="setTab('team')">{{ i18n.t('Open board') }}</button>
            </div>
            <div class="att-kpis">
              <button type="button" class="att-kpi" (click)="setTab('team')">
                <strong>{{ inNow }}</strong>
                <span>{{ i18n.t('Checked in') }}</span>
              </button>
              <button type="button" class="att-kpi" (click)="setTab('team')">
                <strong>{{ outNow }}</strong>
                <span>{{ i18n.t('Checked out') }}</span>
              </button>
              <button type="button" class="att-kpi" (click)="setTab('month')">
                <strong>{{ monthPresent }}</strong>
                <span>{{ i18n.t('Present') }} · {{ monthShort }}</span>
              </button>
              <button type="button" class="att-kpi" (click)="setTab('month')">
                <strong>{{ monthAbsent }}</strong>
                <span>{{ i18n.t('Absent') }} · {{ monthShort }}</span>
              </button>
            </div>
            <div class="att-quick">
              <button type="button" class="btn btn-primary btn-sm" (click)="jumpMonth('leave')"><i class="bi bi-calendar-plus"></i> {{ i18n.t('Apply leave') }}</button>
              <button type="button" class="btn btn-secondary btn-sm" (click)="jumpMonth('regularization')"><i class="bi bi-arrow-repeat"></i> {{ i18n.t('Regularize') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="setTab('month')"><i class="bi bi-calendar3"></i> {{ i18n.t('Open calendar') }}</button>
            </div>
          </section>
        </div>
        <div class="desk-tile">
          <section class="card att-live-card">
            <div class="card-head">
              <h2><i class="bi bi-broadcast"></i> {{ i18n.t('Latest punches') }}</h2>
              @if (canConnect) { <button type="button" class="btn btn-ghost btn-sm" (click)="setTab('devices')">{{ i18n.t('Devices') }}</button> }
            </div>
            @if (!livePreview.length) {
              <p class="muted">{{ i18n.t('No recent punches to show.') }}</p>
            } @else {
              <ul class="att-live">
                @for (row of livePreview; track row.id) {
                  <li>
                    <span class="li-person">
                      <app-photo size="xs" [code]="row.code" [name]="row.name" />
                      <span><strong>{{ row.name }}</strong><small class="muted">{{ row.code }}{{ row.reader ? ' · ' + row.reader : '' }}</small></span>
                    </span>
                    <strong class="att-live-when">{{ row.kind === 'in' ? i18n.t('In') : i18n.t('Out') }} · {{ row.at }}</strong>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
        <div class="desk-tile">
          <section class="card att-preview">
            <div class="card-head">
              <h2><i class="bi bi-people"></i> {{ i18n.t("Who's in") }}</h2>
              <button type="button" class="btn btn-ghost btn-sm" (click)="setTab('team')">{{ i18n.t('See all') }}</button>
            </div>
            @if (loadingBoard) { <p class="muted">{{ i18n.t('Loading…') }}</p> }
            @else if (!boardPreview.length) { <p class="muted">{{ i18n.t('No one has punched yet today.') }}</p> }
            @else {
              <ul class="att-live">
                @for (row of boardPreview; track row.code) {
                  <li>
                    <span class="li-person">
                      <app-photo size="xs" [code]="row.code" [name]="row.name" />
                      <span><strong>{{ row.name }}</strong><small class="muted">{{ row.code }}</small></span>
                    </span>
                    <span class="pill" [class.is-ok]="row.state === 'in'">{{ row.state === 'in' ? i18n.t('In') : i18n.t('Out') }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      </div>
    }

    @if (tab === 'month' && calendar) {
      <div class="page-split att-month-split">
        <section class="card">
          <div class="cal-head card-head">
            <button type="button" class="btn btn-ghost btn-sm" (click)="move(-1)" [attr.aria-label]="i18n.t('Previous month')"><i class="bi bi-chevron-left"></i></button>
            <h2>{{ monthLabel }}</h2>
            <button type="button" class="btn btn-ghost btn-sm" (click)="move(1)" [attr.aria-label]="i18n.t('Next month')"><i class="bi bi-chevron-right"></i></button>
          </div>
          <p class="muted">{{ i18n.t('Shift') }} {{ calendar.shiftStart }}–{{ calendar.shiftEnd }}. {{ i18n.t('Select one day or several, then use the actions on the right.') }}</p>
          <div class="cal-grid" [attr.aria-label]="i18n.t('Attendance calendar')">
            @for (name of dowNames; track $index) { <div class="cal-dow">{{ name }}</div> }
            @for (blank of blanks; track blank) { <div class="cal-day is-pad"></div> }
            @for (day of calendar.days; track day.day; let index = $index) {
              <div
                class="cal-day-wrap"
                (mouseenter)="showTip(day, index)"
                (mouseleave)="hideTip(day.day)"
                (focusin)="showTip(day, index)"
                (focusout)="hideTip(day.day)">
                <button
                  type="button"
                  [class]="dayClass(day)"
                  [attr.aria-pressed]="isPicked(day.day)"
                  [attr.aria-describedby]="tipDay === day.day ? tipId(day.day) : null"
                  (click)="choose(day)">
                  <strong>{{ dateNumber(day.day) }}</strong>
                  <small>{{ day.label }}</small>
                </button>
                @if (tipDay === day.day) {
                  <div
                    class="cal-day-tip"
                    [class.is-above]="tipAbove"
                    [class.is-start]="tipAlign === 'start'"
                    [class.is-end]="tipAlign === 'end'"
                    role="tooltip"
                    [id]="tipId(day.day)">
                    <strong>{{ day.label || day.day }}</strong>
                    <dl>
                      @for (row of tipRows(day); track row.label) {
                        <dt>{{ i18n.t(row.label) }}</dt>
                        <dd>{{ row.value }}</dd>
                      }
                    </dl>
                  </div>
                }
              </div>
            }
          </div>
          <ul class="cal-legend">
            <li><i class="is-present"></i> {{ i18n.t('Present') }}</li>
            <li><i class="is-missed"></i> {{ i18n.t('Missed') }}</li>
            <li><i class="is-absent"></i> {{ i18n.t('Absent') }}</li>
            <li><i class="is-leave"></i> {{ i18n.t('Leave') }}</li>
            <li><i class="is-onduty"></i> {{ i18n.t('On duty') }}</li>
            <li><i class="is-wfh"></i> {{ i18n.t('WFH') }}</li>
            <li><i class="is-pending"></i> {{ i18n.t('Waiting') }}</li>
            <li><i class="is-regpending"></i> {{ i18n.t('Reg applied') }}</li>
            <li><i class="is-holiday"></i> {{ i18n.t('Holiday') }}</li>
          </ul>
        </section>
        <section class="card day-panel card-scroll-pane">
          @if (!picked.length) {
            <h2><i class="bi bi-calendar-range"></i> {{ i18n.t('Choose days') }}</h2>
            <p class="muted">{{ i18n.t('Past days can be regularized. Future days can be leave, work from home, or on duty.') }}</p>
            @if (todayDay) {
              <button type="button" class="btn btn-secondary btn-sm" (click)="choose(todayDay)">{{ i18n.t('Select today') }}</button>
            }
          } @else {
            <div class="card-head">
              <h2>{{ selectionLabel }}</h2>
              <button type="button" class="btn btn-ghost btn-sm" (click)="clearDays()">{{ i18n.t('Clear') }}</button>
            </div>
            <div class="day-picks">
              @for (day of picked; track day) {
                <button type="button" class="day-pick" (click)="drop(day)">{{ holidayWhen(day) }}</button>
              }
            </div>
            @if (selected) {
              @if (!selected.punches.length) { <p class="muted">{{ i18n.t('No punches on') }} {{ selected.day }}.</p> }
              <ul class="plain-list">
                @for (item of selected.punches; track item.at + item.kind) {
                  <li><strong>{{ item.kind === 'in' ? i18n.t('In') : i18n.t('Out') }}</strong> {{ item.at }} <span class="muted">{{ item.note }}</span></li>
                }
              </ul>
              @if (selected.request) { <p>{{ requestLine }}</p> }
            }
            @if (store.me?.employeeId) {
              <div class="actions">
                <button type="button" class="btn btn-primary btn-sm" (click)="panel = 'leave'">{{ i18n.t('Apply leave') }}</button>
                @if (pastOnly) {
                  <button type="button" class="btn btn-secondary btn-sm" (click)="panel = 'regularization'">{{ i18n.t('Regularize') }}</button>
                  <button type="button" class="btn btn-ghost btn-sm" (click)="panel = 'extratime'">{{ i18n.t('Extra time') }}</button>
                }
                <button type="button" class="btn btn-ghost btn-sm" (click)="panel = 'wfh'">{{ i18n.t('Work from home') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" (click)="panel = 'onduty'">{{ i18n.t('On duty') }}</button>
              </div>
              @if (!pastOnly) { <p class="muted">{{ i18n.t('Regularization and extra time stay off while a future day is selected.') }}</p> }
              @if (pastOnly && holidayPicked) {
                <p class="muted fine">{{ i18n.t('Extra time on a company holiday can earn fixed comp-off days and a payroll pay-multiplier hint when Rules → Holiday work is on.') }}</p>
              }
            }
            @if (panel === 'leave') {
              <form class="day-form" (ngSubmit)="applyLeave()">
                <label for="cal-type">{{ i18n.t('Leave type') }}</label>
                <app-leave-type-pick controlId="cal-type" [types]="calendar.leaveTypes" [(value)]="leaveTypeId"></app-leave-type-pick>
                @if (picked.length === 1) {
                  <label class="check" for="cal-half"><input id="cal-half" name="half" type="checkbox" [(ngModel)]="halfDay"> {{ i18n.t('Half day') }}</label>
                }
                <label for="cal-reason">{{ i18n.t('Reason') }}</label>
                <textarea id="cal-reason" name="reason" rows="2" [(ngModel)]="leaveReason"></textarea>
                <div class="actions"><button class="btn btn-primary" type="submit" [disabled]="busy">{{ submitLabel('Submit leave') }}</button></div>
              </form>
            }
            @if (panel === 'regularization') {
              <form class="day-form" (ngSubmit)="regularize()">
                <div class="split">
                  <div><label for="reg-in">{{ i18n.t('In') }}</label><input id="reg-in" name="inTime" type="time" [(ngModel)]="inTime" required></div>
                  <div><label for="reg-out">{{ i18n.t('Out') }}</label><input id="reg-out" name="outTime" type="time" [(ngModel)]="outTime" required></div>
                </div>
                <label for="reg-reason">{{ i18n.t('Reason') }}</label>
                <textarea id="reg-reason" name="regReason" rows="2" [(ngModel)]="regReason" required></textarea>
                <div class="actions"><button class="btn btn-primary" type="submit" [disabled]="busy">{{ submitLabel('Send for approval') }}</button></div>
              </form>
            }
            @if (panel === 'wfh') {
              <form class="day-form" (ngSubmit)="workFromHome()">
                <div class="split">
                  <div><label for="wfh-in">{{ i18n.t('In') }}</label><input id="wfh-in" name="wfhIn" type="time" [(ngModel)]="inTime" required></div>
                  <div><label for="wfh-out">{{ i18n.t('Out') }}</label><input id="wfh-out" name="wfhOut" type="time" [(ngModel)]="outTime" required></div>
                </div>
                <label for="wfh-reason">{{ i18n.t('Reason') }}</label>
                <textarea id="wfh-reason" name="wfhReason" rows="2" [(ngModel)]="wfhReason" required></textarea>
                <div class="actions"><button class="btn btn-primary" type="submit" [disabled]="busy">{{ submitLabel('Send for approval') }}</button></div>
              </form>
            }
            @if (panel === 'extratime') {
              <form class="day-form" (ngSubmit)="extraTime()">
                <label for="extra-hours">{{ i18n.t('Hours') }}</label>
                <input id="extra-hours" name="hours" type="number" min="0.5" max="12" step="0.5" [(ngModel)]="extraHours" required>
                <label for="extra-reason">{{ i18n.t('Reason') }}</label>
                <textarea id="extra-reason" name="extraReason" rows="2" [(ngModel)]="extraReason" required></textarea>
                <div class="actions"><button class="btn btn-primary" type="submit" [disabled]="busy">{{ submitLabel('Send for approval') }}</button></div>
              </form>
            }
            @if (panel === 'onduty') {
              <form class="day-form" (ngSubmit)="onDuty()">
                <label for="duty-place">{{ i18n.t('Where you will be') }}</label>
                <input id="duty-place" name="place" [(ngModel)]="place" required>
                <label for="duty-reason">{{ i18n.t('Reason') }}</label>
                <textarea id="duty-reason" name="dutyReason" rows="2" [(ngModel)]="dutyReason" required></textarea>
                <div class="actions"><button class="btn btn-primary" type="submit" [disabled]="busy">{{ submitLabel('Send for approval') }}</button></div>
              </form>
            }
            @if (team.length) {
              <div class="team-block">
                <h3>{{ i18n.t('Team on') }} {{ selected?.day }}</h3>
                <ul class="plain">
                  @for (person of team; track person.code) {
                    <li><span class="li-person"><app-photo size="xs" [code]="person.code" [name]="person.name" /><span><strong>{{ person.name }}</strong><span class="muted"> · {{ person.code }} · {{ person.label || i18n.t('Scheduled') }}</span></span></span></li>
                  }
                </ul>
              </div>
            }
          }
        </section>
      </div>
    }

    @if (tab === 'team') {
      <app-data-table tableId="who-is-in" title="Who is in" empty="No one has punched yet today." [rows]="board" [columns]="boardColumns" [loading]="loadingBoard" />
    }

    @if (tab === 'holidays' && calendar) {
      <section class="card att-holidays">
        <div class="card-head">
          <h2><i class="bi bi-balloon"></i> {{ i18n.t('Company holidays') }} · {{ calendar.year }}</h2>
        </div>
        <p class="muted">{{ i18n.t('These days are off for everyone. They show on the calendar and are not counted as leave.') }}</p>
        @if (calendar.canEditHolidays) {
          <form class="inline-add" (ngSubmit)="addHoliday()">
            <div><label for="hol-day">{{ i18n.t('Date') }}</label><input id="hol-day" name="holidayDay" type="date" [(ngModel)]="holidayDay" required></div>
            <div><label for="hol-name">{{ i18n.t('Name') }}</label><input id="hol-name" name="holidayName" [(ngModel)]="holidayName" maxlength="80" required></div>
            <button class="btn btn-primary" type="submit" [disabled]="busy">{{ i18n.t('Add holiday') }}</button>
          </form>
        }
        @if (!calendar.holidays.length) { <p class="muted">{{ i18n.t('No company holidays in') }} {{ calendar.year }}.</p> }
        <div class="holiday-year">
          @for (group of holidayGroups; track group.key) {
            <section class="holiday-month">
              <h3>{{ group.label }}</h3>
              <ul class="holiday-list">
                @for (item of group.items; track item.id) {
                  <li class="holiday-row">
                    <time class="holiday-date" [attr.datetime]="item.day">
                      <span class="holiday-dow">{{ holidayDow(item.day) }}</span>
                      <span class="holiday-num">{{ dateNumber(item.day) }}</span>
                      <span class="holiday-mon">{{ holidayMon(item.day) }}</span>
                    </time>
                    <div class="holiday-meta">
                      <strong class="holiday-name">{{ item.name }}</strong>
                      <small>{{ i18n.t('For everyone · not leave') }}</small>
                    </div>
                    @if (calendar.canEditHolidays) {
                      <button type="button" class="btn btn-ghost btn-sm holiday-remove" (click)="removeHoliday(item)">{{ i18n.t('Remove') }}</button>
                    }
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      </section>
    }

    @if (tab === 'devices' && canConnect) {
      <div class="desk-board att-devices">
        <div class="desk-tile is-hero">
        <section class="card">
          <h2><i class="bi bi-fingerprint"></i> {{ i18n.t('Readers') }}</h2>
          <p class="muted">{{ i18n.t('There is no database connection string into vendor software. The reader (or a bridge PC / middleware) POSTs each punch to the address below. Match the machine user id to Biometric / badge ID on the person, or use the EMP code. Altamid does not store the finger, face, or card.') }}</p>
          <form class="reader-add" (ngSubmit)="addReader()">
            <label class="sr" for="reader-name">{{ i18n.t('Reader name') }}</label>
            <input id="reader-name" name="readerName" [(ngModel)]="readerName" [placeholder]="i18n.t('Gate reader')" required>
            <label class="sr" for="reader-kind">{{ i18n.t('Kind') }}</label>
            <select id="reader-kind" name="readerKind" [(ngModel)]="readerKind">
              <option value="fingerprint">{{ i18n.t('Fingerprint') }}</option>
              <option value="face">{{ i18n.t('Face') }}</option>
              <option value="card">{{ i18n.t('Card') }}</option>
            </select>
            <label class="sr" for="reader-place">{{ i18n.t('Location') }}</label>
            <input id="reader-place" name="readerPlace" [(ngModel)]="readerPlace" [placeholder]="i18n.t('Location')">
            <button class="btn btn-secondary" type="submit" [disabled]="busy">{{ i18n.t('Connect') }}</button>
          </form>
          @if (!readers.length) { <p class="muted">{{ i18n.t('No reader is connected yet.') }}</p> }
          <div class="att-reader-grid">
            @for (reader of readers; track reader.id) {
              <article class="feed-item">
                <div class="row-between">
                  <h3>{{ reader.name }}</h3>
                  <span class="pill">{{ reader.kind }}</span>
                </div>
                <p class="muted">{{ reader.location || i18n.t('No location') }} · {{ reader.lastSeen ? i18n.t('Last punch') + ' ' + reader.lastSeen : i18n.t('Waiting for the first punch') }}</p>
                <label class="sr" [for]="'reader-url-' + reader.id">{{ i18n.t('Post address') }}</label>
                <input [id]="'reader-url-' + reader.id" [value]="readerUrl(reader)" readonly>
                <p class="muted">{{ reader.hint || i18n.t('Configure vendor software or a bridge to HTTP POST here when a punch lands.') }}</p>
                <p class="muted">{{ i18n.t('Sample JSON') }} <span class="mono">{{ reader.sample || samplePunch }}</span></p>
                <p class="muted fine">{{ i18n.t('Also accepted:') }} <span class="mono">userId</span>, <span class="mono">empCode</span>, <span class="mono">badgeId</span>, <span class="mono">deviceCode</span>; {{ i18n.t('times as') }} <span class="mono">at</span> / <span class="mono">timestamp</span> / <span class="mono">punchedAt</span>.</p>
                <div class="actions"><button type="button" class="btn btn-ghost" (click)="removeReader(reader.id)">{{ i18n.t('Remove') }}</button></div>
              </article>
            }
          </div>
        </section>
        </div>
        <div class="desk-tile">
        <section class="card">
          <h2><i class="bi bi-broadcast"></i> {{ i18n.t('Live punches') }}</h2>
          @if (!live.length) { <p class="muted">{{ i18n.t('No punches in the last few hours.') }}</p> }
          <ul class="plain att-live">
            @for (row of live; track row.id) {
              <li><span class="li-person"><app-photo size="xs" [code]="row.code" [name]="row.name" /><span><strong>{{ row.name }}</strong> <span class="muted">{{ row.code }} · {{ row.reader }}</span></span></span><strong>{{ row.kind === 'in' ? i18n.t('In') : i18n.t('Out') }} · {{ row.at }}</strong></li>
            }
          </ul>
        </section>
        </div>
      </div>
    }
  `,
})
export class AttendanceComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly sweet = inject(Sweet);
  readonly i18n = inject(I18n);
  readonly store = inject(SessionStore);
  readonly dow = DOW;
  tab: DeskTab = 'today';
  mine: PunchState | null = null;
  board: BoardRow[] = [];
  loadingBoard = true;
  calendar: CalendarView | null = null;
  picked: string[] = [];
  selected: CalDay | null = null;
  team: TeamPerson[] = [];
  panel = '';
  month = '';
  blanks: number[] = [];
  leaveTypeId = '';
  leaveReason = '';
  halfDay = false;
  wfhReason = '';
  extraHours = 1;
  extraReason = '';
  inTime = '09:30';
  outTime = '18:30';
  regReason = '';
  place = '';
  dutyReason = '';
  holidayDay = '';
  holidayName = '';
  error = '';
  ok = '';
  busy = false;
  readers: ReaderRow[] = [];
  live: LiveRow[] = [];
  readerName = '';
  readerKind = 'fingerprint';
  readerPlace = '';
  tipDay = '';
  tipAbove = false;
  tipAlign: 'center' | 'start' | 'end' = 'center';
  get dowNames(): string[] {
    const fmt = new Intl.DateTimeFormat(this.i18n.locale(), { weekday: 'short', timeZone: 'UTC' });
    return DOW.map((_, index) => fmt.format(new Date(Date.UTC(2024, 0, 1 + index))));
  }

  readonly samplePunch = '{ "code": "EMP005", "kind": "in" }';
  private liveTimer = 0;
  private readonly tabKey = 'altamid.attendance.tab';
  readonly boardColumns: DataColumn<BoardRow>[] = [
    { key: 'name', label: 'Person', text: (row) => row.name, person: (row) => ({ code: row.code, name: row.name }) },
    { key: 'code', label: 'Code', text: (row) => row.code },
    { key: 'state', label: 'Now', text: (row) => (row.state === 'in' ? this.i18n.t('In') : this.i18n.t('Out')), pill: true },
    { key: 'at', label: 'Last punch', text: (row) => clock(row.at) },
    { key: 'where', label: 'Where', text: (row) => row.where || '—' },
  ];

  get requestLine(): string {
    const item = this.selected?.request;
    if (!item) return '';
    const name = this.requestKindLabel(item.kind) || this.i18n.t('Request');
    const when = item.hours ? ` · ${item.hours} h` : item.inTime ? ` · ${item.inTime}–${item.outTime}` : item.place ? ` · ${item.place}` : '';
    return `${name} · ${item.status}${when}.`;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.tipDay = '';
  }

  tipId(day: string): string {
    return 'att-cal-tip-' + day;
  }

  dayClass(day: CalDay): string {
    const bits = ['cal-day', 'is-' + day.status];
    if (this.isPicked(day.day)) bits.push('is-selected');
    if (day.regularized && day.status === 'present') bits.push('is-regularized');
    if (day.status === 'holiday' && this.calendar && day.day >= this.calendar.today) bits.push('is-holiday-upcoming');
    return bits.join(' ');
  }

  showTip(day: CalDay, index: number): void {
    this.tipDay = day.day;
    const col = (this.blanks.length + index) % 7;
    this.tipAbove = index >= 21;
    this.tipAlign = col <= 1 ? 'start' : col >= 5 ? 'end' : 'center';
  }

  hideTip(day: string): void {
    if (this.tipDay === day) this.tipDay = '';
  }

  tipRows(day: CalDay): TipRow[] {
    const cal = this.calendar;
    const t = (text: string) => this.i18n.t(text);
    const none = t('None');
    const shift = cal?.shiftStart && cal?.shiftEnd ? `${cal.shiftStart}–${cal.shiftEnd}` : none;
    const actual = day.firstIn || day.lastOut
      ? `${day.firstIn || '—'} ${t('to')} ${day.lastOut || '—'}`
      : none;
    const app = day.request
      ? `${this.requestKindLabel(day.request.kind)} · ${day.request.status}`
      : none;
    const reason =
      (day.request?.reason || '').trim() ||
      (day.leave ? day.leave.name + (day.leave.portion === 'half' ? ' · ' + t('half') : '') : '') ||
      none;
    const leaveStatus = day.leave?.status
      ? day.leave.status === 'approved'
        ? t('Approved')
        : day.leave.status === 'pending'
          ? t('Pending')
          : day.leave.status
      : none;
    const regLabel =
      day.status === 'regpending' || (day.request?.kind === 'regularization' && day.request.status === 'pending')
        ? t('Pending approval')
        : day.regularized
          ? t('Yes')
          : none;
    const swipes = day.punches?.length
      ? day.punches.map((row) => row.at + ' ' + (row.kind === 'out' ? t('out') : t('in'))).join(', ')
      : none;
    return [
      { label: 'Day type', value: day.label || day.status || none },
      { label: 'Shift', value: shift },
      { label: 'Actual', value: actual },
      { label: 'Regularized', value: regLabel },
      { label: 'Hours', value: day.hours || none },
      { label: 'Reason', value: reason },
      { label: 'Leave status', value: leaveStatus },
      { label: 'Application', value: app },
      { label: 'Raw swipes', value: swipes },
    ];
  }

  private requestKindLabel(kind: string): string {
    if (kind === 'wfh') return this.i18n.t('Work from home');
    if (kind === 'onduty') return this.i18n.t('On duty');
    if (kind === 'extratime') return this.i18n.t('Extra time');
    if (kind === 'regularization') return this.i18n.t('Regularization');
    return kind;
  }

  get pastOnly(): boolean {
    return !!this.picked.length && this.picked.every((day) => !!this.calendar && day <= this.calendar.today);
  }

  get holidayPicked(): boolean {
    if (!this.calendar?.days?.length || !this.picked.length) return false;
    return this.picked.some((day) => this.calendar!.days.find((row) => row.day === day)?.status === 'holiday');
  }

  get selectionLabel(): string {
    if (this.picked.length === 1) {
      const label = this.selected?.day === this.picked[0] ? this.selected.label : '';
      return this.picked[0] + (label ? ' · ' + label : '');
    }
    return this.picked.length + ' ' + this.i18n.t('days selected');
  }

  get monthLabel(): string {
    if (!this.calendar) return '';
    const [year, month] = this.calendar.month.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleString(this.i18n.locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  get monthShort(): string {
    if (!this.calendar) return '';
    const [year, month] = this.calendar.month.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleString(this.i18n.locale(), { month: 'short', timeZone: 'UTC' });
  }

  get canConnect(): boolean {
    return !!this.store.me?.access?.includes('attendance.devices');
  }

  get canLive(): boolean {
    return !!this.store.me?.access?.includes('attendance.live') || this.canConnect;
  }

  get tabLede(): string {
    const t = (text: string) => this.i18n.t(text);
    const lines: Record<DeskTab, string> = {
      today: t('Check in, see who is around, and jump into leave or regularization without scrolling the whole desk.'),
      month: t('Select one day or several, then apply leave, regularize, work from home, extra time, or on duty.'),
      team: t('Everyone who has punched today, with their last punch and where they checked in.'),
      holidays: t('Company holidays for everyone. They show on the calendar and are not counted as leave.'),
      devices: t('Connect fingerprint, face, or card readers and watch live punches as they arrive.'),
    };
    return lines[this.tab];
  }

  get inNow(): number {
    return this.board.filter((row) => row.state === 'in').length;
  }

  get outNow(): number {
    return this.board.filter((row) => row.state === 'out').length;
  }

  get monthPresent(): number {
    return (this.calendar?.days || []).filter((day) => day.status === 'present').length;
  }

  get monthAbsent(): number {
    return (this.calendar?.days || []).filter((day) => day.status === 'absent' || day.status === 'missed').length;
  }

  get todayDay(): CalDay | null {
    return this.calendar?.days.find((day) => day.day === this.calendar?.today) || null;
  }

  get boardPreview(): BoardRow[] {
    return this.board.slice(0, 6);
  }

  get livePreview(): LiveRow[] {
    if (this.live.length) return this.live.slice(0, 6);
    return this.board.slice(0, 6).map((row, index) => ({
      id: 'board-' + row.code + index,
      name: row.name,
      code: row.code,
      kind: row.state === 'in' ? 'in' : 'out',
      at: clock(row.at),
      reader: row.where || '',
    }));
  }

  setTab(tab: DeskTab): void {
    if (tab === 'devices' && !this.canConnect) tab = 'today';
    this.tab = tab;
    try { sessionStorage.setItem(this.tabKey, tab); } catch { /* ignore */ }
  }

  jumpMonth(action: string): void {
    this.setTab('month');
    if (this.todayDay && !this.picked.length) void this.choose(this.todayDay);
    this.panel = action;
  }

  readerUrl(reader: ReaderRow): string {
    if (reader.url?.startsWith('http')) return reader.url;
    if (typeof location !== 'undefined' && reader.path) return location.origin + reader.path;
    return reader.url || reader.path;
  }

  async ngOnInit(): Promise<void> {
    this.month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7);
    this.place = this.store.me?.workplace?.location || this.store.me?.company.city || '';
    this.readerPlace = this.store.me?.company.city || '';
    try {
      const saved = sessionStorage.getItem(this.tabKey) as DeskTab | null;
      if (saved && ['today', 'month', 'team', 'holidays', 'devices'].includes(saved)) this.tab = saved;
    } catch { /* ignore */ }
    await Promise.all([this.loadPunch(), this.loadCalendar(), this.loadReaders()]);
    if (this.tab === 'devices' && !this.canConnect) this.tab = 'today';
    if (this.canLive) this.liveTimer = window.setInterval(() => void this.loadLive(), 8000);
  }

  ngOnDestroy(): void {
    if (this.liveTimer) window.clearInterval(this.liveTimer);
  }

  async addReader(): Promise<void> {
    this.error = '';
    this.busy = true;
    try {
      await this.api.post('/v1/attendance/devices', { name: this.readerName, kind: this.readerKind, location: this.readerPlace });
      this.readerName = '';
      this.readerPlace = this.store.me?.company.city || '';
      this.ok = this.i18n.t('Reader connected. Paste its address into the device software.');
      await this.loadReaders();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not connect that reader.');
    } finally {
      this.busy = false;
    }
  }

  async removeReader(id: string): Promise<void> {
    const reader = this.readers.find((row) => row.id === id);
    const yes = await this.sweet.confirm({
      title: reader ? `${this.i18n.t('Remove')} ${reader.name}?` : this.i18n.t('Remove this reader?'),
      text: this.i18n.t('Punches from this device will no longer be accepted until it is connected again.'),
      confirmText: this.i18n.t('Remove'),
      danger: true,
    });
    if (!yes) return;
    this.error = '';
    try {
      await this.api.post('/v1/attendance/devices/remove', { id });
      await this.loadReaders();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not remove that reader.');
    }
  }

  private async loadReaders(): Promise<void> {
    if (!this.canConnect) return;
    try {
      this.readers = await this.api.get<ReaderRow[]>('/v1/attendance/devices');
      await this.loadLive();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load readers.');
    }
  }

  private async loadLive(): Promise<void> {
    if (!this.canLive) return;
    try {
      this.live = await this.api.get<LiveRow[]>('/v1/attendance/live');
    } catch {
      this.live = [];
    }
  }

  async move(by: number): Promise<void> {
    const [year, month] = this.month.split('-').map(Number);
    const next = new Date(Date.UTC(year, month - 1 + by, 1));
    this.month = next.toISOString().slice(0, 7);
    this.selected = null;
    this.team = [];
    await this.loadCalendar();
  }

  isPicked(day: string): boolean {
    return this.picked.includes(day);
  }

  submitLabel(single: string): string {
    const label = this.i18n.t(single);
    return this.picked.length > 1 ? label + ' · ' + this.picked.length + ' ' + this.i18n.t('days') : label;
  }

  clearDays(): void {
    this.picked = [];
    this.selected = null;
    this.team = [];
    this.panel = '';
  }

  async drop(day: string): Promise<void> {
    const found = this.calendar?.days.find((item) => item.day === day);
    if (found) {
      await this.choose(found);
      return;
    }
    this.picked = this.picked.filter((item) => item !== day);
    this.selected = this.calendar?.days.find((item) => item.day === this.picked[this.picked.length - 1]) || null;
    await this.loadTeam();
  }

  async choose(day: CalDay): Promise<void> {
    this.panel = '';
    this.ok = '';
    this.error = '';
    if (this.picked.includes(day.day)) this.picked = this.picked.filter((item) => item !== day.day);
    else this.picked = [...this.picked, day.day].sort();
    this.selected = this.picked.includes(day.day) ? day : this.calendar?.days.find((item) => item.day === this.picked[this.picked.length - 1]) || null;
    if (!this.calendar) return;
    if (!this.leaveTypeId && this.calendar.leaveTypes[0]) this.leaveTypeId = this.calendar.leaveTypes[0].id;
    this.inTime = this.calendar.shiftStart;
    this.outTime = this.calendar.shiftEnd;
    await this.loadTeam();
  }

  async applyLeave(): Promise<void> {
    const days = [...this.picked].sort();
    if (!days.length) return;
    const together = days.length === 1 || this.runsTogether(days);
    if (together) {
      await this.send('/v1/leave', {
        leaveTypeId: this.leaveTypeId,
        startsOn: days[0],
        endsOn: days[days.length - 1],
        portion: this.halfDay && days.length === 1 ? 'half' : 'full',
        reason: this.leaveReason,
      }, days.length === 1 ? this.i18n.t('Leave request sent.') : this.i18n.t('Leave sent for those days.'), true);
      return;
    }
    await this.sendSeparateLeave(days);
  }

  async workFromHome(): Promise<void> {
    const body = this.timeBody('wfh', { inTime: this.inTime, outTime: this.outTime, reason: this.wfhReason });
    if (!body) return;
    await this.send('/v1/attendance/requests', body, this.sent('Work from home'), true);
  }

  async extraTime(): Promise<void> {
    const body = this.timeBody('extratime', { hours: this.extraHours, reason: this.extraReason });
    if (!body) return;
    await this.send('/v1/attendance/requests', body, this.sent('Extra time'), true);
  }

  async regularize(): Promise<void> {
    const body = this.timeBody('regularization', { inTime: this.inTime, outTime: this.outTime, reason: this.regReason });
    if (!body) return;
    await this.send('/v1/attendance/requests', body, this.sent('Regularization'), true);
  }

  async onDuty(): Promise<void> {
    const body = this.timeBody('onduty', { place: this.place, reason: this.dutyReason });
    if (!body) return;
    await this.send('/v1/attendance/requests', body, this.sent('On duty'), true);
  }

  async addHoliday(): Promise<void> {
    await this.send('/v1/attendance/holidays', { day: this.holidayDay, name: this.holidayName }, this.i18n.t('Holiday added.'));
    this.holidayName = '';
  }

  async removeHoliday(item: { id: string; day: string; name: string }): Promise<void> {
    const when = this.holidayWhen(item.day);
    const yes = await this.sweet.confirm({
      title: `${this.i18n.t('Remove')} “${item.name}”?`,
      text: `${when} ${this.i18n.t('will no longer be a company holiday.')}`,
      confirmText: this.i18n.t('Remove'),
      danger: true,
    });
    if (!yes) return;
    await this.send('/v1/attendance/holidays/delete', { id: item.id }, this.i18n.t('Holiday removed.'));
  }

  get holidayGroups(): Array<{ key: string; label: string; items: Array<{ id: string; day: string; name: string }> }> {
    const groups = new Map<string, Array<{ id: string; day: string; name: string }>>();
    for (const item of this.calendar?.holidays || []) {
      const key = item.day.slice(0, 7);
      const bucket = groups.get(key) || [];
      bucket.push(item);
      groups.set(key, bucket);
    }
    return [...groups.entries()].map(([key, items]) => ({
      key,
      label: new Date(key + '-01T00:00:00Z').toLocaleString(this.i18n.locale(), { month: 'long', timeZone: 'UTC' }),
      items,
    }));
  }

  holidayWhen(day: string): string {
    return new Date(day + 'T12:00:00+05:30').toLocaleDateString(this.i18n.locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  }

  holidayDow(day: string): string {
    return new Date(day + 'T12:00:00+05:30').toLocaleDateString(this.i18n.locale(), { weekday: 'short', timeZone: 'Asia/Kolkata' });
  }

  holidayMon(day: string): string {
    return new Date(day + 'T12:00:00+05:30').toLocaleDateString(this.i18n.locale(), { month: 'short', timeZone: 'Asia/Kolkata' });
  }

  dateNumber(day: string): string {
    return String(Number(day.slice(8)));
  }

  async punched(state: PunchState): Promise<void> {
    this.mine = state;
    await Promise.all([this.loadPunch(), this.loadCalendar()]);
  }

  private sent(name: string): string {
    const label = this.i18n.t(name);
    return this.picked.length > 1
      ? label + ' ' + this.i18n.t('sent for') + ' ' + this.picked.length + ' ' + this.i18n.t('days') + '.'
      : label + ' ' + this.i18n.t('sent for approval.');
  }

  private timeBody(kind: string, extra: Record<string, unknown>): Record<string, unknown> | null {
    const days = [...this.picked].sort();
    if (!days.length) return null;
    return { kind, day: days[0], days, ...extra };
  }

  private runsTogether(days: string[]): boolean {
    for (let index = 1; index < days.length; index += 1) {
      if (this.nextDay(days[index - 1]) !== days[index]) return false;
    }
    return true;
  }

  private nextDay(day: string): string {
    const date = new Date(day + 'T12:00:00+05:30');
    date.setTime(date.getTime() + 24 * 60 * 60 * 1000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
  }

  private async sendSeparateLeave(days: string[]): Promise<void> {
    this.busy = true;
    this.error = '';
    this.ok = '';
    try {
      for (const day of days) {
        await this.api.post('/v1/leave', { leaveTypeId: this.leaveTypeId, startsOn: day, endsOn: day, portion: 'full', reason: this.leaveReason });
      }
      this.ok = this.i18n.t('Leave sent for those days.');
      this.panel = '';
      this.leaveReason = '';
      this.picked = [];
      await this.loadCalendar();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not save that.');
      await this.loadCalendar();
    } finally {
      this.busy = false;
    }
  }

  private async send(path: string, body: unknown, message: string, clearPick = false): Promise<void> {
    this.busy = true;
    this.error = '';
    this.ok = '';
    try {
      await this.api.post(path, body);
      this.ok = message;
      this.panel = '';
      this.leaveReason = '';
      this.regReason = '';
      this.wfhReason = '';
      this.extraReason = '';
      this.place = '';
      this.dutyReason = '';
      if (clearPick) this.picked = [];
      await this.loadCalendar();
      await this.loadTeam();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not save that.');
    } finally {
      this.busy = false;
    }
  }

  private teamToken = 0;

  private async loadTeam(): Promise<void> {
    const role = this.store.me?.role;
    const day = this.selected?.day;
    if (!day || (role !== 'owner' && role !== 'hr' && role !== 'manager')) {
      this.team = [];
      return;
    }
    const token = ++this.teamToken;
    try {
      const data = await this.api.get<{ people: TeamPerson[] }>('/v1/attendance/day?day=' + day);
      if (token !== this.teamToken || this.selected?.day !== day) return;
      this.team = data.people;
    } catch {
      if (token === this.teamToken) this.team = [];
    }
  }

  private async loadPunch(): Promise<void> {
    this.loadingBoard = true;
    try {
      const data = await this.api.get<{ mine: PunchState | null; board: BoardRow[] }>('/v1/attendance');
      this.mine = data.mine;
      this.board = data.board;
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load attendance.');
    } finally {
      this.loadingBoard = false;
    }
  }

  private async loadCalendar(): Promise<void> {
    try {
      const data = await this.api.get<CalendarView>('/v1/attendance/calendar?month=' + this.month);
      this.calendar = data;
      const first = data.days[0]?.day || data.month + '-01';
      const sunday = new Date(first + 'T12:00:00+05:30').getUTCDay();
      const lead = (sunday + 6) % 7;
      this.blanks = Array.from({ length: lead }, (_, index) => index);
      if (!this.leaveTypeId && data.leaveTypes[0]) this.leaveTypeId = data.leaveTypes[0].id;
      if (!this.picked.length) {
        const today = data.days.find((day) => day.day === data.today) || null;
        this.selected = today;
        if (today) this.picked = [today.day];
      } else {
        this.selected = data.days.find((day) => day.day === this.selected?.day) || data.days.find((day) => this.picked.includes(day.day)) || null;
      }
      if (this.selected) await this.loadTeam();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load the calendar.');
    }
  }
}
