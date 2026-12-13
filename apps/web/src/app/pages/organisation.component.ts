import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { Org } from '../core/models';
import { SessionStore } from '../core/session.store';
import { OrgChartComponent } from '../shared/org-chart.component';
import { I18n } from '../core/i18n';

type OrgTab = 'chart' | 'structure' | 'teams';

@Component({
  selector: 'app-organisation',
  imports: [FormsModule, OrgChartComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-diagram-3"></i></span>
        <p class="eyebrow">{{ i18n.t('Structure') }}</p>
        <h1>{{ i18n.t('Organisation') }}</h1>
        <p class="lede">{{ tabLede }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }

    <div class="seg-tabs page-tabs" role="tablist" [attr.aria-label]="i18n.t('Organisation sections')">
      <button type="button" role="tab" [attr.aria-selected]="tab === 'chart'" [class.is-on]="tab === 'chart'" (click)="setTab('chart')">
        <i class="bi bi-diagram-2"></i> {{ i18n.t('Chart') }}
        @if (org?.counts?.active) { <span class="chip">{{ org!.counts!.active }}</span> }
      </button>
      <button type="button" role="tab" [attr.aria-selected]="tab === 'structure'" [class.is-on]="tab === 'structure'" (click)="setTab('structure')">
        <i class="bi bi-ladder"></i> {{ i18n.t('Structure') }}
      </button>
      <button type="button" role="tab" [attr.aria-selected]="tab === 'teams'" [class.is-on]="tab === 'teams'" (click)="setTab('teams')">
        <i class="bi bi-people"></i> {{ i18n.t('Teams') }}
        @if (org?.teams?.length) { <span class="chip">{{ org!.teams!.length }}</span> }
      </button>
    </div>

    @if (tab === 'chart') {
      @if (org?.chartLimited) { <p class="banner">{{ i18n.t('This company has more people than the chart can draw at once. Use People search, teams, and the ladder.') }}</p> }
      @if (org?.counts) {
        <div class="headcount">
          <article class="card"><strong>{{ org?.counts?.active }}</strong><span>{{ i18n.t('Active') }}</span></article>
          <article class="card"><strong>{{ org?.counts?.onboarding }}</strong><span>{{ i18n.t('Onboarding') }}</span></article>
          <article class="card"><strong>{{ org?.counts?.exited }}</strong><span>{{ i18n.t('Exited') }}</span></article>
          <article class="card"><strong>{{ org?.counts?.departments?.length }}</strong><span>{{ i18n.t('Departments') }}</span></article>
        </div>
        <section class="card">
          <h2><i class="bi bi-diagram-2"></i> {{ i18n.t('Reporting line') }}</h2>
          <div class="split-stats">
            <div>
              <h3>{{ i18n.t('By department') }}</h3>
              <ul class="plain">
                @for (row of org?.counts?.departments || []; track row.name) {
                  <li><span>{{ row.name }}</span><strong>{{ row.count }}</strong></li>
                }
              </ul>
            </div>
            <div>
              <h3>{{ i18n.t('By location') }}</h3>
              <ul class="plain">
                @for (row of org?.counts?.locations || []; track row.name) {
                  <li><span>{{ row.name }}</span><strong>{{ row.count }}</strong></li>
                }
              </ul>
            </div>
          </div>
          <app-org-chart [people]="org?.chart || []" />
        </section>
      }
    }

    @if (tab === 'structure') {
      <section class="card">
        <h2><i class="bi bi-ladder"></i> {{ i18n.t('Ladder') }}</h2>
        <p class="muted">{{ i18n.t('Higher on the list sits higher in the company. Team scope can approve only their own reports. Company scope, once the permission is turned on in Access, covers the company. A new role starts with no extra permissions.') }}</p>
        <ul class="plain">
          @for (role of org?.roles || []; track role.id) {
            <li><span>{{ role.name }}</span><strong>{{ role.scope === 'team' ? i18n.t('Own team') : i18n.t('Company') }}</strong></li>
          }
        </ul>
        @if (canEdit) {
          <form class="org-add" (ngSubmit)="addRole()">
            <input name="roleName" [(ngModel)]="roleName" [placeholder]="i18n.t('Role, such as VP')" [attr.aria-label]="i18n.t('Role name')">
            <select name="roleScope" [(ngModel)]="roleScope" [attr.aria-label]="i18n.t('Role scope')">
              <option value="company">{{ i18n.t('Company') }}</option>
              <option value="team">{{ i18n.t('Own team') }}</option>
            </select>
            <button class="btn btn-secondary" type="submit">{{ i18n.t('Add role') }}</button>
          </form>
        }
      </section>
      <div class="org-grid">
        <section class="card">
          <h2><i class="bi bi-diagram-3"></i> {{ i18n.t('Departments') }}</h2>
          <ul class="plain">@for (item of org?.departments || []; track item.id) { <li>{{ item.name }}</li> }</ul>
          @if (canEdit) {
            <form class="org-add" (ngSubmit)="add('departments', department)">
              <label class="sr" for="department">{{ i18n.t('Add a department') }}</label>
              <input id="department" name="department" [(ngModel)]="department" [placeholder]="i18n.t('New department')">
              <button class="btn btn-secondary" type="submit">{{ i18n.t('Add') }}</button>
            </form>
          }
        </section>
        <section class="card">
          <h2><i class="bi bi-person-badge"></i> {{ i18n.t('Designations') }}</h2>
          <ul class="plain">@for (item of org?.designations || []; track item.id) { <li>{{ item.name }}</li> }</ul>
          @if (canEdit) {
            <form class="org-add" (ngSubmit)="add('designations', designation)">
              <label class="sr" for="designation">{{ i18n.t('Add a designation') }}</label>
              <input id="designation" name="designation" [(ngModel)]="designation" [placeholder]="i18n.t('New designation')">
              <button class="btn btn-secondary" type="submit">{{ i18n.t('Add') }}</button>
            </form>
          }
        </section>
        <section class="card">
          <h2><i class="bi bi-geo-alt"></i> {{ i18n.t('Locations') }}</h2>
          <ul class="plain">@for (item of org?.locations || []; track item.id) { <li>{{ item.name }} <span class="muted">{{ item.city }} {{ item.state }}</span></li> }</ul>
          @if (canEdit) {
            <form class="org-add" (ngSubmit)="addLocation()">
              <label class="sr" for="location">{{ i18n.t('Add a location') }}</label>
              <input id="location" name="location" [(ngModel)]="location" [placeholder]="i18n.t('Name')">
              <input name="city" [(ngModel)]="city" [placeholder]="i18n.t('City')" [attr.aria-label]="i18n.t('City')">
              <button class="btn btn-secondary" type="submit">{{ i18n.t('Add') }}</button>
            </form>
          }
        </section>
        <section class="card">
          <h2><i class="bi bi-bar-chart-steps"></i> {{ i18n.t('Grades') }}</h2>
          <p class="muted">{{ i18n.t("A grade is the band, from the junior grades up. Access for a grade is set on that person's Access panel and applies to everyone on the grade.") }}</p>
          <ul class="plain">@for (item of org?.levels || []; track item.id) { <li><span>{{ item.name }}</span><strong>{{ item.rank }}</strong></li> }</ul>
          @if (!org?.levels?.length) { <p class="muted">{{ i18n.t('No grades yet.') }}</p> }
          @if (canEdit) {
            <form class="org-add" (ngSubmit)="addLevel()">
              <input name="levelName" [(ngModel)]="levelName" [placeholder]="i18n.t('Grade name')" [attr.aria-label]="i18n.t('Grade name')">
              <input name="levelRank" [(ngModel)]="levelRank" inputmode="numeric" [placeholder]="i18n.t('Rank')" [attr.aria-label]="i18n.t('Rank')">
              <button class="btn btn-secondary" type="submit">{{ i18n.t('Add grade') }}</button>
            </form>
          }
        </section>
      </div>
    }

    @if (tab === 'teams') {
      <section class="card">
        <h2><i class="bi bi-people"></i> {{ i18n.t('Teams') }}</h2>
        <p class="muted">{{ i18n.t('A department can hold many teams, each with a team lead. Everyone sees their team lead on Reporting line. Privileges stay on the role, the department, and the grade, not on each team.') }}</p>
        <ul class="plain team-list">@for (item of org?.teams || []; track item.id) {
          <li>
            <span><strong>{{ item.name }}</strong><small class="muted">{{ deptName(item.departmentId) }}{{ item.members !== undefined ? ' · ' + item.members + (item.members === 1 ? ' ' + i18n.t('person') : ' ' + i18n.t('people')) : '' }}</small></span>
            @if (canEdit) {
              <select [name]="'lead-' + item.id" [ngModel]="item.leadId || ''" (ngModelChange)="setLead(item.id, $event)" [attr.aria-label]="i18n.t('Team lead')">
                <option value="">{{ i18n.t('No team lead') }}</option>
                @for (person of leadChoices(); track person.id) { <option [value]="person.id">{{ person.name }} · {{ person.code }}</option> }
              </select>
            } @else {
              <em class="muted">{{ leadName(item.leadId) || i18n.t('No team lead') }}</em>
            }
          </li>
        }</ul>
        @if (!org?.teams?.length) { <p class="muted">{{ i18n.t('No teams yet.') }}</p> }
        @if (canEdit) {
          <form class="org-add" (ngSubmit)="addTeam()">
            <input name="teamName" [(ngModel)]="teamName" [placeholder]="i18n.t('Team name')" [attr.aria-label]="i18n.t('Team name')">
            <select name="teamDept" [(ngModel)]="teamDept" [attr.aria-label]="i18n.t('Team department')">
              <option value="">{{ i18n.t('Department') }}</option>
              @for (item of org?.departments || []; track item.id) { <option [value]="item.id">{{ item.name }}</option> }
            </select>
            <button class="btn btn-secondary" type="submit">{{ i18n.t('Add team') }}</button>
          </form>
        }
      </section>
    }
  `,
})
export class OrganisationComponent implements OnInit {
  readonly i18n = inject(I18n);
  private readonly api = inject(ApiService);
  private readonly store = inject(SessionStore);
  private readonly tabKey = 'altamid.organisation.tab';
  tab: OrgTab = 'chart';
  org: Org | null = null;
  department = '';
  designation = '';
  location = '';
  city = '';
  roleName = '';
  roleScope = 'company';
  levelName = '';
  levelRank = '10';
  teamName = '';
  teamDept = '';
  error = '';

  get canEdit(): boolean {
    return !!this.store.me?.access?.includes('people.edit');
  }

  get tabLede(): string {
    const lines: Record<OrgTab, string> = {
      chart: this.i18n.t('The reporting line, headcount, and org chart. Up to 400 people at a time.'),
      structure: this.i18n.t('Roles, departments, designations, locations, and grades that shape the company.'),
      teams: this.i18n.t('Teams inside departments, each with an optional team lead.'),
    };
    return lines[this.tab];
  }

  setTab(tab: OrgTab): void {
    this.tab = tab;
    try { sessionStorage.setItem(this.tabKey, tab); } catch { /* ignore */ }
  }

  async ngOnInit(): Promise<void> {
    this.city = this.store.me?.company.city || '';
    try {
      const saved = sessionStorage.getItem(this.tabKey) as OrgTab | null;
      if (saved && ['chart', 'structure', 'teams'].includes(saved)) this.tab = saved;
    } catch { /* ignore */ }
    await this.load();
  }

  async add(kind: 'departments' | 'designations', name: string): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/' + kind, { name });
      if (kind === 'departments') this.department = '';
      else this.designation = '';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not add that.');
    }
  }

  async addRole(): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/org/roles', { name: this.roleName, scope: this.roleScope });
      this.roleName = '';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not add that role.');
    }
  }

  async addLevel(): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/org/levels', { name: this.levelName, rank: Number(this.levelRank) });
      this.levelName = '';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not add that grade.');
    }
  }

  deptName(id: string): string {
    return this.org?.departments.find((item) => item.id === id)?.name || this.i18n.t('No department');
  }

  leadName(id?: string): string {
    return id ? this.org?.chart.find((item) => item.id === id)?.name || '' : '';
  }

  leadChoices() {
    return (this.org?.chart || []).filter((item) => item.status !== 'exited');
  }

  async setLead(id: string, leadId: string): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/org/teams/' + id + '/lead', { leadId });
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not set that team lead.');
      await this.load();
    }
  }

  async addTeam(): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/org/teams', { name: this.teamName, departmentId: this.teamDept });
      this.teamName = '';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not add that team.');
    }
  }

  async addLocation(): Promise<void> {
    this.error = '';
    try {
      await this.api.post('/v1/locations', { name: this.location, city: this.city, state: this.store.me?.company.state || '' });
      this.location = '';
      this.city = '';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not add that location.');
    }
  }

  private async load(): Promise<void> {
    try {
      this.org = await this.api.get<Org>('/v1/org');
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load organisation.');
    }
  }
}