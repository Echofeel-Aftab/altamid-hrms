import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { SessionStore } from '../core/session.store';
import { RichEditorComponent, RichViewComponent } from '../shared/rich-editor.component';
import { Sweet } from '../shared/sweet';
import { I18n } from '../core/i18n';

interface PortalChoice {
  id: string;
  label: string;
}

interface ApplicationRow {
  id: string;
  name: string;
  email: string;
  portal: string;
  status: string;
  createdAt: string;
}

interface Opening {
  id: string;
  code: string;
  title: string;
  department: string;
  location: string;
  workplace: string;
  employment: string;
  seats: number;
  description: string;
  requirements: string;
  salaryNote: string;
  status: string;
  portals: string[];
  internal: boolean;
  referral: boolean;
  agencyId: string;
  applyPath: string;
  applications: number;
  recent: ApplicationRow[];
}

type OpeningTab = 'details' | 'portals' | 'applications';

const PORTALS: PortalChoice[] = [
  { id: 'naukri', label: 'Naukri' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'indeed', label: 'Indeed' },
  { id: 'shine', label: 'Shine' },
  { id: 'foundit', label: 'Foundit' },
  { id: 'apna', label: 'Apna' },
  { id: 'internshala', label: 'Internshala' },
  { id: 'hirist', label: 'Hirist' },
  { id: 'cutshort', label: 'Cutshort' },
];

const WORKPLACE: Record<string, string> = {
  office: 'Office',
  hybrid: 'Hybrid',
  remote: 'Remote',
};

const EMPLOYMENT: Record<string, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  contract: 'Contract',
  intern: 'Intern',
};

@Component({
  selector: 'app-opening',
  imports: [FormsModule, RouterLink, RichEditorComponent, RichViewComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-briefcase"></i></span>
        <p class="eyebrow">{{ i18n.t('Hiring') }}</p>
        <h1>{{ job?.title || (isNew ? i18n.t('New job') : (job?.code || i18n.t('Job'))) }}</h1>
        @if (job) {
          <p class="lede opening-lede">
            <span class="pill" [class.ok]="job.status === 'open'" [class.warn]="job.status === 'draft'" [class.bad]="job.status === 'closed'">{{ statusLabel(job.status) }}</span>
            <span class="muted">{{ job.code }}</span>
            @if (job.applications) { <span class="muted">· {{ job.applications }} {{ job.applications === 1 ? i18n.t('application') : i18n.t('applications') }}</span> }
          </p>
        }
      </div>
      <div class="actions">
        <a class="btn btn-ghost" routerLink="/hiring"><i class="bi bi-arrow-left"></i> {{ i18n.t('All jobs') }}</a>
        @if (job && !editing && tab === 'details') {
          <button type="button" class="btn btn-ghost" (click)="startEdit()"><i class="bi bi-pencil"></i> {{ i18n.t('Edit') }}</button>
        }
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }
    @if (ok) { <p class="form-ok">{{ ok }}</p> }

    <div class="seg-tabs page-tabs" role="tablist" [attr.aria-label]="i18n.t('Job sections')">
      <button type="button" role="tab" [attr.aria-selected]="tab === 'details'" [class.is-on]="tab === 'details'" (click)="setTab('details')">
        <i class="bi bi-briefcase"></i> {{ i18n.t('Details') }}
      </button>
      @if (job) {
        <button type="button" role="tab" [attr.aria-selected]="tab === 'portals'" [class.is-on]="tab === 'portals'" (click)="setTab('portals')">
          <i class="bi bi-globe2"></i> {{ i18n.t('Portals') }}
          @if (chosen.size) { <span class="chip">{{ chosen.size }}</span> }
        </button>
        <button type="button" role="tab" [attr.aria-selected]="tab === 'applications'" [class.is-on]="tab === 'applications'" (click)="setTab('applications')">
          <i class="bi bi-people"></i> {{ i18n.t('Applications') }}
          @if (job.applications) { <span class="chip">{{ job.applications }}</span> }
        </button>
      }
    </div>

    @if (tab === 'details') {
      @if (!editing && job) {
        <section class="card opening-view">
          <div class="row-detail-head">
            <span class="row-detail-ico" aria-hidden="true"><i class="bi bi-briefcase"></i></span>
            <div>
              <h2>{{ job.title }}</h2>
              <p class="muted">{{ job.code }} · {{ employmentLabel(job.employment) }} · {{ workplaceLabel(job.workplace) }}</p>
            </div>
            <span class="pill" [class.ok]="job.status === 'open'" [class.warn]="job.status === 'draft'" [class.bad]="job.status === 'closed'">{{ statusLabel(job.status) }}</span>
          </div>

          <dl class="row-detail-kv opening-kv">
            <div>
              <dt>{{ i18n.t('Department') }}</dt>
              <dd>{{ job.department || '—' }}</dd>
            </div>
            <div>
              <dt>{{ i18n.t('Location') }}</dt>
              <dd>{{ job.location || '—' }}</dd>
            </div>
            <div>
              <dt>{{ i18n.t('Workplace') }}</dt>
              <dd>{{ workplaceLabel(job.workplace) }}</dd>
            </div>
            <div>
              <dt>{{ i18n.t('Employment') }}</dt>
              <dd>{{ employmentLabel(job.employment) }}</dd>
            </div>
            <div>
              <dt>{{ i18n.t('Openings') }}</dt>
              <dd>{{ job.seats }}</dd>
            </div>
            @if (agencyName) {
              <div>
                <dt>{{ i18n.t('Hiring agency') }}</dt>
                <dd>{{ agencyName }}</dd>
              </div>
            }
          </dl>

          <div class="opening-flags">
            <span class="pill" [class.ok]="job.internal" [class.warn]="!job.internal">{{ job.internal ? i18n.t('Employees can apply') : i18n.t('Employees cannot apply') }}</span>
            <span class="pill" [class.ok]="job.referral" [class.warn]="!job.referral">{{ job.referral ? i18n.t('Referrals open') : i18n.t('Referrals closed') }}</span>
            @if (chosen.size) {
              <span class="pill gold">{{ chosen.size }} {{ chosen.size === 1 ? i18n.t('portal ticked') : i18n.t('portals ticked') }}</span>
            }
          </div>

          <div class="opening-block">
            <h3 class="opening-h3"><i class="bi bi-file-text"></i> {{ i18n.t('Description') }}</h3>
            @if (job.description) {
              <app-rich-view class="career-copy" [value]="job.description" />
            } @else {
              <p class="muted">{{ i18n.t('No description yet.') }}</p>
            }
          </div>

          <div class="opening-block">
            <h3 class="opening-h3"><i class="bi bi-list-check"></i> {{ i18n.t('Requirements') }}</h3>
            @if (job.requirements) {
              <app-rich-view class="career-copy" [value]="job.requirements" />
            } @else {
              <p class="muted">{{ i18n.t('No requirements listed yet.') }}</p>
            }
          </div>

          @if (job.salaryNote) {
            <div class="opening-block">
              <h3 class="opening-h3"><i class="bi bi-cash-stack"></i> {{ i18n.t('Pay note for candidates') }}</h3>
              <p>{{ job.salaryNote }}</p>
            </div>
          }

          <div class="actions opening-actions">
            <button type="button" class="btn btn-ghost" (click)="startEdit()" [disabled]="busy"><i class="bi bi-pencil"></i> {{ i18n.t('Edit opening') }}</button>
            @if (job.status === 'draft' || job.status === 'closed') {
              <button type="button" class="btn btn-primary" (click)="save('open')" [disabled]="busy">
                {{ job.status === 'closed' ? i18n.t('Reopen this job') : i18n.t('Open this job') }}
              </button>
            }
            @if (job.status === 'open') {
              <button type="button" class="btn btn-ghost" (click)="save('closed')" [disabled]="busy">{{ i18n.t('Close applications') }}</button>
            }
            @if (job.status === 'draft') {
              <button type="button" class="btn btn-ghost" (click)="remove()" [disabled]="busy">{{ i18n.t('Delete draft') }}</button>
            }
          </div>
        </section>
      } @else {
        <form class="card" (ngSubmit)="save(job?.status || 'draft')">
          <h2><i class="bi bi-pencil-square"></i> {{ isNew ? i18n.t('Create the job') : i18n.t('Edit opening') }}</h2>
          <div class="split">
            <div>
              <label for="job-title">{{ i18n.t('Job title') }}</label>
              <input id="job-title" name="title" [(ngModel)]="title" maxlength="120" required>
            </div>
            <div>
              <label for="job-seats">{{ i18n.t('Openings') }}</label>
              <input id="job-seats" name="seats" type="number" min="1" max="50" [(ngModel)]="seats">
            </div>
          </div>
          <div class="split">
            <div>
              <label for="job-department">{{ i18n.t('Department') }}</label>
              <input id="job-department" name="department" [(ngModel)]="department" maxlength="80">
            </div>
            <div>
              <label for="job-location">{{ i18n.t('Location') }}</label>
              <input id="job-location" name="location" [(ngModel)]="location" maxlength="80" [placeholder]="i18n.t('Kochi, or Remote')">
            </div>
          </div>
          <div class="split">
            <div>
              <label for="job-workplace">{{ i18n.t('Workplace') }}</label>
              <select id="job-workplace" name="workplace" [(ngModel)]="workplace">
                <option value="office">{{ i18n.t('Office') }}</option>
                <option value="hybrid">{{ i18n.t('Hybrid') }}</option>
                <option value="remote">{{ i18n.t('Remote') }}</option>
              </select>
            </div>
            <div>
              <label for="job-employment">{{ i18n.t('Employment') }}</label>
              <select id="job-employment" name="employment" [(ngModel)]="employment">
                <option value="full-time">{{ i18n.t('Full-time') }}</option>
                <option value="part-time">{{ i18n.t('Part-time') }}</option>
                <option value="contract">{{ i18n.t('Contract') }}</option>
                <option value="intern">{{ i18n.t('Intern') }}</option>
              </select>
            </div>
          </div>
          @if (agencies.length) {
            <label for="job-agency">{{ i18n.t('Hiring through agency') }}</label>
            <select id="job-agency" name="agency" [(ngModel)]="agencyId">
              <option value="">{{ i18n.t('No agency') }}</option>
              @for (item of agencies; track item.id) { <option [value]="item.id">{{ item.name }}</option> }
            </select>
          }
          <label for="job-description">{{ i18n.t('Description') }}</label>
          <app-rich-editor inputId="job-description" name="description" [label]="i18n.t('Description')" [placeholder]="i18n.t('What the role is, the team, and a typical week.')" [max]="8000" [minHeight]="180" [(ngModel)]="description" />
          <label for="job-requirements">{{ i18n.t('Requirements') }}</label>
          <app-rich-editor inputId="job-requirements" name="requirements" [label]="i18n.t('Requirements')" [placeholder]="i18n.t('Skills, experience, and must-haves. A bullet list works well.')" [max]="4000" [(ngModel)]="requirements" />
          <label for="job-salary">{{ i18n.t('What candidates should know about pay') }}</label>
          <input id="job-salary" name="salaryNote" [(ngModel)]="salaryNote" maxlength="160" [placeholder]="i18n.t('Optional. Leave blank if you do not want it on the listing.')">
          <label class="check"><input type="checkbox" name="internal" [(ngModel)]="internal"> {{ i18n.t('Employees can apply') }}</label>
          <label class="check"><input type="checkbox" name="referral" [(ngModel)]="referral"> {{ i18n.t('Employees can refer someone') }}</label>
          <div class="actions opening-actions">
            <button class="btn btn-primary" type="submit" [disabled]="busy">{{ isNew ? i18n.t('Save draft') : i18n.t('Save changes') }}</button>
            @if (isNew || job?.status === 'draft' || job?.status === 'closed') {
              <button class="btn btn-ghost" type="button" (click)="save('open')" [disabled]="busy">
                {{ job?.status === 'closed' ? i18n.t('Save and reopen') : i18n.t('Save and open') }}
              </button>
            }
            @if (job?.status === 'open') {
              <button class="btn btn-ghost" type="button" (click)="save('closed')" [disabled]="busy">{{ i18n.t('Save and close applications') }}</button>
            }
            @if (!isNew) {
              <button class="btn btn-ghost" type="button" (click)="cancelEdit()" [disabled]="busy">{{ i18n.t('Cancel') }}</button>
            }
            @if (job?.status === 'draft') {
              <button class="btn btn-ghost" type="button" (click)="remove()" [disabled]="busy">{{ i18n.t('Delete draft') }}</button>
            }
          </div>
        </form>
      }
    }

    @if (tab === 'portals' && job) {
      <section class="card">
        <h2><i class="bi bi-globe2"></i> {{ i18n.t('Where this job is posted') }}</h2>
        <p class="muted">{{ i18n.t("The company website takes applications whenever the job is open. Tick a portal to include the job on that portal's feed and to give you an apply address tagged for it.") }}</p>
        <p>{{ i18n.t('Status') }}: <span class="pill" [class.ok]="job.status === 'open'" [class.warn]="job.status === 'draft'" [class.bad]="job.status === 'closed'">{{ statusLabel(job.status) }}</span></p>
        <article class="portal-card">
          <strong>{{ i18n.t('Company website') }}</strong>
          <p>{{ i18n.t('Candidates can apply here while the job is open.') }}</p>
          @if (job.status === 'open') {
            <div class="copy-row">
              <input [value]="absolute(job.applyPath + '?from=website')" readonly [attr.aria-label]="i18n.t('Website apply address')">
              <button type="button" class="btn btn-ghost" (click)="copy(absolute(job.applyPath + '?from=website'))">{{ i18n.t('Copy') }}</button>
            </div>
          } @else {
            <p class="muted">{{ i18n.t('Open the job to make the apply address live.') }}</p>
          }
        </article>
        <div class="portal-grid">
          @for (portal of portals; track portal.id) {
            <article class="portal-card">
              <label class="check">
                <input type="checkbox" [checked]="chosen.has(portal.id)" (change)="toggle(portal.id, $any($event.target).checked)">
                <strong>{{ portal.label }}</strong>
              </label>
              @if (chosen.has(portal.id) && job.status === 'open') {
                <div class="copy-row">
                  <input [value]="absolute(job.applyPath + '?from=' + portal.id)" readonly [attr.aria-label]="portal.label + ' ' + i18n.t('apply address')">
                  <button type="button" class="btn btn-ghost" (click)="copy(absolute(job.applyPath + '?from=' + portal.id))">{{ i18n.t('Copy') }}</button>
                </div>
              } @else if (chosen.has(portal.id)) {
                <p class="muted">{{ i18n.t('Included when you save. Open the job before you paste the address.') }}</p>
              } @else {
                <p class="muted">{{ i18n.t('Not posted here.') }}</p>
              }
            </article>
          }
        </div>
        <div class="actions portal-actions">
          <button type="button" class="btn btn-primary" (click)="savePortals()" [disabled]="busy">{{ i18n.t('Save portals') }}</button>
        </div>
      </section>
    }

    @if (tab === 'applications' && job) {
      <section class="card">
        <h2><i class="bi bi-people"></i> {{ i18n.t('Applications for this job') }}</h2>
        @if (!job.recent.length) {
          <p class="muted">{{ i18n.t('None yet. They show up here after someone applies, or after a portal sends one.') }}</p>
        } @else {
          <ul class="plain-list">
            @for (row of job.recent; track row.id) {
              <li><a [routerLink]="'/hiring/applications/' + row.id"><strong>{{ row.name }}</strong></a> · {{ row.portal }} · {{ row.status }} <span class="muted">{{ when(row.createdAt) }}</span></li>
            }
          </ul>
          <a routerLink="/hiring/applications">{{ i18n.t('Open the full list') }}</a>
        }
      </section>
    }
  `,
})
export class OpeningComponent implements OnInit {
  readonly i18n = inject(I18n);
  private readonly api = inject(ApiService);
  private readonly sweet = inject(Sweet);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(SessionStore);
  private readonly tabKey = 'altamid.opening.tab';
  tab: OpeningTab = 'details';
  readonly portals = PORTALS;
  job: Opening | null = null;
  editing = false;
  isNew = false;
  title = '';
  department = '';
  location = '';
  workplace = 'office';
  employment = 'full-time';
  seats = 1;
  description = '';
  requirements = '';
  salaryNote = '';
  internal = false;
  referral = false;
  agencyId = '';
  agencies: Array<{ id: string; name: string }> = [];
  chosen = new Set<string>();
  error = '';
  ok = '';
  busy = false;

  get agencyName(): string {
    if (!this.agencyId) return '';
    return this.agencies.find((item) => item.id === this.agencyId)?.name || '';
  }

  setTab(tab: OpeningTab): void {
    this.tab = tab;
    try { sessionStorage.setItem(this.tabKey, tab); } catch { /* ignore */ }
  }

  async ngOnInit(): Promise<void> {
    try {
      const saved = sessionStorage.getItem(this.tabKey) as OpeningTab | null;
      if (saved && ['details', 'portals', 'applications'].includes(saved)) this.tab = saved;
    } catch { /* ignore */ }
    try {
      const desk = await this.api.get<{ hireViaAgencies: boolean; vendors: Array<{ id: string; name: string; hireThrough: boolean }> }>('/v1/vendors');
      this.agencies = desk.hireViaAgencies ? desk.vendors.filter((item) => item.hireThrough) : [];
    } catch {
      this.agencies = [];
    }
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (!id || id === 'new') {
      this.isNew = true;
      this.editing = true;
      this.department = this.store.me?.workplace?.department || '';
      this.location = this.store.me?.workplace?.location || this.store.me?.company.city || '';
      if (this.tab !== 'details') this.setTab('details');
      return;
    }
    await this.load(id);
  }

  statusLabel(status: string): string {
    if (status === 'open') return this.i18n.t('Open');
    if (status === 'closed') return this.i18n.t('Closed');
    return this.i18n.t('Draft');
  }

  workplaceLabel(value: string): string {
    return this.i18n.t(WORKPLACE[value] || value);
  }

  employmentLabel(value: string): string {
    return this.i18n.t(EMPLOYMENT[value] || value);
  }

  startEdit(): void {
    this.editing = true;
    this.error = '';
    this.ok = '';
    this.setTab('details');
  }

  cancelEdit(): void {
    if (!this.job) return;
    this.applyJob(this.job);
    this.editing = false;
    this.error = '';
    this.ok = '';
  }

  toggle(id: string, on: boolean): void {
    if (on) this.chosen.add(id);
    else this.chosen.delete(id);
    this.chosen = new Set(this.chosen);
  }

  absolute(path: string): string {
    return location.origin + path;
  }

  when(value: string): string {
    return new Date(value).toLocaleString(this.i18n.locale(), { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  }

  async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.ok = this.i18n.t('Copied the apply address.');
      this.error = '';
    } catch {
      this.error = this.i18n.t('Could not copy that address.');
    }
  }

  async savePortals(): Promise<void> {
    if (!this.job) return;
    await this.save(this.job.status, true);
  }

  async save(status: string, portalsOnly = false): Promise<void> {
    this.busy = true;
    this.error = '';
    this.ok = '';
    const body = {
      title: this.title,
      department: this.department,
      location: this.location,
      workplace: this.workplace,
      employment: this.employment,
      seats: Number(this.seats),
      description: this.description,
      requirements: this.requirements,
      salaryNote: this.salaryNote,
      portals: [...this.chosen],
      internal: this.internal,
      referral: this.referral,
      agencyId: this.agencyId,
      status,
    };
    try {
      let saved = this.job
        ? await this.api.patch<Opening>('/v1/hiring/' + this.job.id, body)
        : await this.api.post<Opening>('/v1/hiring', body);
      if (!this.job && status !== 'draft') saved = await this.api.patch<Opening>('/v1/hiring/' + saved.id, body);
      if (!this.job) {
        this.isNew = false;
        await this.router.navigateByUrl('/hiring/' + saved.id);
      }
      await this.load(saved.id);
      this.editing = false;
      if (portalsOnly) this.ok = this.i18n.t('Portal choices saved.');
      else if (status === 'open') this.ok = this.i18n.t('This job is open. Applications can land from the website and the portals you ticked.');
      else if (status === 'closed') this.ok = this.i18n.t('Applications are closed. The ones already in are still here.');
      else this.ok = this.i18n.t('Draft saved.');
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not save this job.');
    } finally {
      this.busy = false;
    }
  }

  async remove(): Promise<void> {
    if (!this.job) return;
    const go = await this.sweet.confirm({
      title: 'Delete this draft?',
      text: 'This job draft is removed and cannot be restored.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!go) return;
    this.busy = true;
    this.error = '';
    try {
      await this.api.post('/v1/hiring/' + this.job.id + '/delete', {});
      await this.router.navigateByUrl('/hiring');
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not delete this draft.');
      this.busy = false;
    }
  }

  private async load(id: string): Promise<void> {
    const job = await this.api.get<Opening>('/v1/hiring/' + id);
    this.job = job;
    this.isNew = false;
    this.applyJob(job);
  }

  private applyJob(job: Opening): void {
    this.title = job.title;
    this.department = job.department;
    this.location = job.location;
    this.workplace = job.workplace;
    this.employment = job.employment;
    this.seats = job.seats;
    this.description = job.description;
    this.requirements = job.requirements;
    this.salaryNote = job.salaryNote;
    this.internal = job.internal;
    this.referral = job.referral;
    this.agencyId = job.agencyId || '';
    this.chosen = new Set(job.portals);
  }
}
