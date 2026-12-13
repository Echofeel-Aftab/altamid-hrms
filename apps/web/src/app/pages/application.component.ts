import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { SessionStore } from '../core/session.store';
import { ModalComponent } from '../shared/modal.component';
import { Sweet } from '../shared/sweet';
import { APPLICATION_STATUSES, scoreLabel } from './applications.component';
import { I18n } from '../core/i18n';

interface Segment { t: string; hit: boolean }
interface Point { text: string; status: 'met' | 'partly' | 'missing' | 'unknown'; hits: string[]; miss: string[] }
interface Component_ { key: string; label: string; weight: number; value: number; note: string }
interface HistoryRow { at: string; kind: string; detail: string; by: string; job: string; applicationId: string; current: boolean }

interface AiAnalysis {
  summary?: string;
  suitable?: boolean | null;
  whySuitable?: string;
  whyNot?: string;
  strengths?: string[];
  gaps?: string[];
  recommendation?: string;
  model?: string;
  at?: string;
  error?: string;
  note?: string;
}

interface Detail {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  resumeUrl: string;
  portal: string;
  status: string;
  note: string;
  message: string;
  jobTitle: string;
  jobCode: string;
  openingId: string;
  createdAt: string;
  decidedAt: string;
  resumeText: string;
  skills: string[];
  parseStatus: string;
  parseError: string;
  aiStatus: string;
  aiAnalysis: AiAnalysis | null;
  coolingUntil: string;
  coolingNote: string;
  formName: string;
  answers: Array<{ label: string; value: string }>;
  files?: Array<{ id: string; field: string; name: string; type: string; size: number }>;
  tracking?: Array<{ label: string; value: string }>;
  opening: { id: string; code: string; title: string; department: string; location: string; workplace: string; employment: string; status: string } | null;
  match: { score: number | null; reason: string; components: Component_[]; points: Point[]; matched: string[]; missing: string[] };
  highlights: { resume: Segment[]; message: Segment[] };
  repeat: {
    applications: Array<{ id: string; jobTitle: string; jobCode: string; status: string; statusLabel: string; createdAt: string; on: string[] }>;
    employees: Array<{ id: string; code: string; name: string; status: string; dateOfJoining: string; dateOfExit: string; on: string[] }>;
  };
  cooling: { until: string; untilLabel: string; reason: string; kind: string } | null;
  rules: { rejectDays: number; exitDays: number };
  history: HistoryRow[];
}

const HISTORY_ICON: Record<string, string> = {
  received: 'bi-inbox',
  status: 'bi-arrow-left-right',
  note: 'bi-chat-left-text',
  resume: 'bi-file-earmark-text',
  parsed: 'bi-file-earmark-check',
  skills: 'bi-tags',
  ai: 'bi-stars',
  cooling: 'bi-hourglass-split',
  joined: 'bi-person-check',
  left: 'bi-box-arrow-right',
};

@Component({
  selector: 'app-application',
  imports: [RouterLink, FormsModule, ModalComponent],
  template: `
    <a class="btn btn-ghost back-link" routerLink="/hiring/applications"><i class="bi bi-arrow-left"></i> {{ i18n.t('All applications') }}</a>
    @if (error) {
      <p class="form-error" data-inline-message role="alert"><i class="bi bi-exclamation-octagon"></i> {{ error }}</p>
      <p class="muted"><button type="button" class="btn btn-secondary btn-sm" (click)="retry()">{{ i18n.t('Try again') }}</button></p>
    }
    @if (loading && !row) { <p class="muted appl-loading"><i class="bi bi-arrow-repeat"></i> {{ i18n.t('Loading the application…') }}</p> }
    @if (row; as row) {
      <div class="page-head appl-head">
        <div class="appl-who">
          <span class="appl-avatar" aria-hidden="true">{{ initials(row.name) }}</span>
          <div>
            <p class="eyebrow">{{ i18n.t('Application') }}</p>
            <h1>{{ row.name }}</h1>
            <p class="muted">
              @if (row.opening) { <a [routerLink]="'/hiring/' + row.opening.id">{{ row.jobTitle }}</a> · {{ row.jobCode }} } @else { {{ row.jobTitle || i18n.t('General form') }} }
              · {{ row.portal }} · {{ when(row.createdAt) }}
            </p>
          </div>
        </div>
        <div class="appl-heappl-side">
          <span [class]="'pill ' + tone(row.status)">{{ statusLabel(row.status) }}</span>
          <div class="actions">
            @if (row.email) { <a class="btn btn-ghost btn-sm" [href]="'mailto:' + row.email"><i class="bi bi-envelope"></i> {{ i18n.t('Email') }}</a> }
            @if (row.phone) { <a class="btn btn-ghost btn-sm" [href]="'tel:' + row.phone"><i class="bi bi-telephone"></i> {{ i18n.t('Call') }}</a> }
          </div>
        </div>
      </div>

      @if (row.coolingUntil || row.cooling || row.repeat.applications.length || row.repeat.employees.length) {
        <div class="appl-flags">
          @if (row.coolingUntil) {
            <div class="appl-flag is-warn">
              <i class="bi bi-hourglass-split"></i>
              <div><strong>{{ i18n.t('Received inside the reapply gap') }}</strong><span>{{ row.coolingNote }}. {{ i18n.t('They could apply again from') }} {{ day(row.coolingUntil) }}.</span></div>
            </div>
          } @else if (row.cooling) {
            <div class="appl-flag is-warn">
              <i class="bi bi-hourglass-split"></i>
              <div><strong>{{ i18n.t('Inside the reapply gap until') }} {{ row.cooling.untilLabel }}</strong><span>{{ row.cooling.reason }}.</span></div>
            </div>
          }
          @if (row.repeat.applications.length) {
            <div class="appl-flag is-info">
              <i class="bi bi-arrow-repeat"></i>
              <div>
                <strong>{{ i18n.t('Repeat applicant') }} · {{ row.repeat.applications.length + 1 }} {{ i18n.t('applications') }}</strong>
                <span>{{ repeatSummary(row) }}</span>
              </div>
            </div>
          }
          @for (person of row.repeat.employees; track person.id) {
            <div class="appl-flag" [class.is-bad]="person.status === 'exited'" [class.is-info]="person.status !== 'exited'">
              <i class="bi" [class]="person.status === 'exited' ? 'bi-box-arrow-right' : 'bi-person-badge'"></i>
              <div>
                <strong>{{ person.status === 'exited' ? i18n.t('Former employee') : i18n.t('Already works here') }} · {{ person.code }}</strong>
                <span>{{ person.name }}, {{ i18n.t('joined') }} {{ day(person.dateOfJoining) }}@if (person.dateOfExit) {, {{ i18n.t('left') }} {{ day(person.dateOfExit) }}}. {{ i18n.t('Matched on') }} {{ joinOn(person.on) }}.</span>
              </div>
            </div>
          }
        </div>
      }

      <div class="appl-grid">
        <div class="appl-main">
          <section class="card appl-match">
            <div class="appl-card-head">
              <h2><i class="bi bi-bullseye"></i> {{ i18n.t('Match with the job description') }}</h2>
              @if (row.opening) { <a class="btn btn-ghost btn-sm" [routerLink]="'/hiring/' + row.opening.id"><i class="bi bi-briefcase"></i> {{ i18n.t('View job') }}</a> }
            </div>
            @if (row.match.score === null) {
              <div class="appl-empty">
                <i class="bi bi-file-earmark-text"></i>
                <p>{{ row.match.reason || (row.parseStatus === 'failed' ? row.parseError : i18n.t('Waiting for readable resume text.')) }}</p>
                <div class="actions">
                  @if (row.files?.length) { <button type="button" class="btn btn-primary btn-sm" [disabled]="busy" (click)="reparse()"><i class="bi bi-arrow-repeat"></i> {{ busy ? i18n.t('Reading…') : i18n.t('Re-read resume file') }}</button> }
                  @if (row.opening) { <button type="button" class="btn btn-ghost btn-sm" (click)="openResume()"><i class="bi bi-clipboard-plus"></i> {{ i18n.t('Paste resume text') }}</button> }
                </div>
              </div>
            } @else {
              <div class="appl-score">
                <div class="appl-ring" [class]="'appl-ring is-' + band(row.match.score)" [style.--p]="row.match.score">
                  <strong>{{ row.match.score }}<small>%</small></strong>
                  <span>{{ verdict(row.match.score) }}</span>
                </div>
                <div class="appl-parts">
                  @for (part of row.match.components; track part.key) {
                    <div class="appl-part">
                      <div class="appl-part-top"><span>{{ i18n.t(part.label) }}</span><strong>{{ part.value }}%</strong></div>
                      <div class="appl-bar"><span [style.width.%]="part.value" [class]="'is-' + band(part.value)"></span></div>
                      <small class="muted">{{ part.note }}</small>
                    </div>
                  }
                </div>
              </div>
            }
            @if (row.match.points.length) {
              <h3 class="appl-h3">{{ i18n.t('Job description points') }}</h3>
              <ul class="appl-points">
                @for (point of row.match.points; track $index) {
                  <li [class]="'is-' + point.status">
                    <i class="bi" [class]="pointIcon(point.status)"></i>
                    <div>
                      <span>{{ point.text }}</span>
                      @if (point.hits.length) {
                        <div class="chip-row">@for (word of point.hits; track word) { <span class="chip appl-hit">{{ word }}</span> }</div>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
            @if (row.match.missing.length) {
              <h3 class="appl-h3">{{ i18n.t('Not found in what they sent') }}</h3>
              <div class="chip-row">@for (word of row.match.missing; track word) { <span class="chip">{{ word }}</span> }</div>
            }
            <p class="muted appl-fine">{{ i18n.t('This is a word match between the job description and what the applicant sent: the resume text, cover note and form answers. It helps you sort, it does not decide. Read the resume before you decide.') }}</p>
          </section>

          <section class="card">
            <div class="appl-card-head">
              <h2><i class="bi bi-stars"></i> {{ i18n.t('AI suitability') }}</h2>
              <div class="actions">
                @if (row.opening && row.resumeText) {
                  <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy" (click)="aiReview()"><i class="bi bi-arrow-repeat"></i> {{ busy ? i18n.t('Working…') : (row.aiStatus === 'ready' ? i18n.t('Regenerate') : i18n.t('Run AI review')) }}</button>
                }
              </div>
            </div>
            @if (row.aiStatus === 'pending') {
              <p class="muted"><i class="bi bi-arrow-repeat"></i> {{ i18n.t('AI is reviewing this application…') }}</p>
            } @else if (row.aiAnalysis?.summary || row.aiAnalysis?.whySuitable || row.aiAnalysis?.whyNot) {
              <div class="appl-ai">
                @if (row.aiAnalysis?.suitable === true) { <span class="pill ok">{{ i18n.t('Looks suitable') }}</span> }
                @else if (row.aiAnalysis?.suitable === false) { <span class="pill bad">{{ i18n.t('Weak fit') }}</span> }
                @else { <span class="pill warn">{{ i18n.t('Unclear') }}</span> }
                @if (row.aiAnalysis?.recommendation) { <span class="chip">{{ i18n.t('Recommend:') }} {{ row.aiAnalysis?.recommendation }}</span> }
                @if (row.aiAnalysis?.summary) { <p>{{ row.aiAnalysis?.summary }}</p> }
                @if (row.aiAnalysis?.whySuitable) { <p><strong>{{ i18n.t('Why suitable:') }}</strong> {{ row.aiAnalysis?.whySuitable }}</p> }
                @if (row.aiAnalysis?.whyNot) { <p><strong>{{ i18n.t('Why not:') }}</strong> {{ row.aiAnalysis?.whyNot }}</p> }
                @if (row.aiAnalysis?.strengths?.length) {
                  <h3 class="appl-h3">{{ i18n.t('Strengths') }}</h3>
                  <div class="chip-row">@for (item of row.aiAnalysis?.strengths; track item) { <span class="chip appl-hit">{{ item }}</span> }</div>
                }
                @if (row.aiAnalysis?.gaps?.length) {
                  <h3 class="appl-h3">{{ i18n.t('Gaps') }}</h3>
                  <div class="chip-row">@for (item of row.aiAnalysis?.gaps; track item) { <span class="chip">{{ item }}</span> }</div>
                }
                <p class="muted appl-fine">@if (row.aiAnalysis?.model) { {{ i18n.t('Model') }} {{ row.aiAnalysis?.model }}. } {{ i18n.t('AI comments are guidance only — confirm against the resume.') }}</p>
              </div>
            } @else if (row.aiStatus === 'skipped' || row.aiAnalysis?.note) {
              <p class="muted">{{ row.aiAnalysis?.note || i18n.t('AI is not configured. Matching still works. Turn on AI under Settings → AI for written suitability comments.') }}</p>
            } @else if (row.aiStatus === 'failed') {
              <p class="form-error">{{ row.aiAnalysis?.error || i18n.t('AI review failed.') }}</p>
            } @else {
              <p class="muted">@if (!row.opening) { {{ i18n.t('Tie this application to a job to run AI review.') }} } @else if (!row.resumeText) { {{ i18n.t('Read the resume first, then run AI review.') }} } @else { {{ i18n.t('Run AI review for a short suitability note when AI is enabled in Settings.') }} }</p>
            }
          </section>

          <section class="card">
            <div class="appl-card-head">
              <h2><i class="bi bi-file-earmark-person"></i> {{ i18n.t('Resume') }}</h2>
              <div class="actions">
                @if (row.files?.length) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy" (click)="reparse()"><i class="bi bi-arrow-repeat"></i> {{ i18n.t('Re-read file') }}</button> }
                @if (resumeLink(row)) { <a class="btn btn-ghost btn-sm" [href]="resumeLink(row)" target="_blank" rel="noopener noreferrer"><i class="bi bi-box-arrow-up-right"></i> {{ i18n.t('Open resume link') }}</a> }
                <button type="button" class="btn btn-ghost btn-sm" (click)="openResume()"><i class="bi" [class]="row.resumeText ? 'bi-pencil' : 'bi-clipboard-plus'"></i> {{ row.resumeText ? i18n.t('Edit text') : i18n.t('Paste text') }}</button>
              </div>
            </div>
            @if (row.parseStatus === 'failed' && row.parseError) {
              <p class="form-error">{{ row.parseError }}</p>
            }
            @if (row.skills?.length) {
              <h3 class="appl-h3">{{ i18n.t('Key skills read from the resume') }}</h3>
              <div class="chip-row appl-skills">@for (skill of row.skills; track skill) { <span class="chip">{{ skill }}</span> }</div>
            }
            @if (row.resumeText) {
              <div class="appl-text">@for (seg of row.highlights.resume; track $index) {@if (seg.hit) {<mark>{{ seg.t }}</mark>} @else {<span>{{ seg.t }}</span>}}</div>
              <p class="muted appl-fine"><mark class="appl-key">{{ i18n.t('Highlighted') }}</mark> {{ i18n.t('words also appear in the job description. Edit text only if the auto-read missed something.') }}</p>
            } @else {
              <p class="muted">@if (row.files?.length) { {{ i18n.t('A resume file is attached. Use Re-read file, or paste the text if the file cannot be read (scans and old .doc).') }} } @else if (resumeLink(row)) { {{ i18n.t('The applicant sent a link. Paste the text to score and highlight.') }} } @else { {{ i18n.t('No resume was sent.') }} }</p>
            }
          </section>

          @if (row.message || row.answers.length) {
            <section class="card">
              <div class="appl-card-head"><h2><i class="bi bi-chat-square-text"></i> {{ i18n.t('What they told us') }}</h2>@if (row.formName) { <span class="chip">{{ row.formName }}</span> }</div>
              @if (row.message) {
                <h3 class="appl-h3">{{ i18n.t('Cover note') }}</h3>
                <div class="appl-text">@for (seg of row.highlights.message; track $index) {@if (seg.hit) {<mark>{{ seg.t }}</mark>} @else {<span>{{ seg.t }}</span>}}</div>
              }
              @if (row.answers.length) {
                <dl class="kv appl-answers">
                  @for (item of row.answers; track $index) { <div><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div> }
                </dl>
              }
            </section>
          }

          @if (row.files?.length || row.tracking?.length) {
            <section class="card">
              <div class="appl-card-head"><h2><i class="bi bi-paperclip"></i> {{ i18n.t('Files and source') }}</h2></div>
              @if (row.files?.length) {
                <ul class="appl-files">
                  @for (file of row.files; track file.id) {
                    <li>
                      <i class="bi" [class]="fileIcon(file.type)"></i>
                      <span><strong>{{ file.name }}</strong><small>{{ size(file.size) }}</small></span>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="openFile(file.id, file.name)">{{ i18n.t('Open') }}</button>
                    </li>
                  }
                </ul>
              }
              @if (row.tracking?.length) {
                <dl class="kv appl-answers">
                  @for (item of row.tracking; track item.label) { <div><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div> }
                </dl>
              }
            </section>
          }
        </div>

        <aside class="appl-side">
          <section class="card">
            <h2 class="appl-side-h"><i class="bi bi-pencil-square"></i> {{ i18n.t('Review') }}</h2>
            <form (ngSubmit)="save()">
              <label for="appl-status">{{ i18n.t('Status') }}</label>
              <select id="appl-status" name="status" [(ngModel)]="draftStatus">
                @for (status of statuses; track status.key) { <option [value]="status.key">{{ i18n.t(status.label) }}</option> }
              </select>
              <label for="appl-note">{{ i18n.t('Note for HR') }}</label>
              <textarea id="appl-note" name="note" rows="3" maxlength="1000" [(ngModel)]="draftNote" [placeholder]="i18n.t('Called on Monday, interview on Thursday')"></textarea>
              <div class="actions appl-save">
                <button type="submit" class="btn btn-primary" [disabled]="saving || !changed()"><i class="bi bi-check2"></i> {{ saving ? i18n.t('Saving…') : i18n.t('Save') }}</button>
                @if (row.status !== 'shortlisted' && row.status !== 'hired') { <button type="button" class="btn btn-ghost" [disabled]="saving" (click)="quick('shortlisted')"><i class="bi bi-star"></i> {{ i18n.t('Shortlist') }}</button> }
                @if (row.status !== 'rejected') { <button type="button" class="btn btn-ghost btn-danger" [disabled]="saving" (click)="quick('rejected')"><i class="bi bi-x-circle"></i> {{ i18n.t('Reject') }}</button> }
              </div>
            </form>
            @if (row.status === 'hired' && canAddPeople && !row.repeat.employees.length) {
              <div class="actions appl-save">
                <a class="btn btn-gold" routerLink="/people/new" [queryParams]="{ application: row.id }"><i class="bi bi-person-plus"></i> {{ i18n.t('Add as employee') }}</a>
                <button type="button" class="btn btn-ghost" [disabled]="saving" (click)="addNow()"><i class="bi bi-lightning-charge"></i> {{ i18n.t('Add now') }}</button>
              </div>
              <p class="muted appl-fine">{{ i18n.t('Add as employee opens the form with the name, contact, role and personal details filled, so you can check the joining date and manager first. Add now saves it straight away with today as the joining date. Neither gives them a sign-in or pay details.') }}</p>
            } @else {
              <p class="muted appl-fine">{{ i18n.t('Hired people are not added to People automatically. Mark the application hired to add them from here.') }}</p>
            }
          </section>

          <section class="card">
            <h2 class="appl-side-h"><i class="bi bi-person-lines-fill"></i> {{ i18n.t('Contact') }}</h2>
            <dl class="appl-kv">
              <div><dt>{{ i18n.t('Email') }}</dt><dd>@if (row.email) { <a [href]="'mailto:' + row.email">{{ row.email }}</a> } @else { — }</dd></div>
              <div><dt>{{ i18n.t('Mobile') }}</dt><dd>@if (row.phone) { <a [href]="'tel:' + row.phone">{{ row.phone }}</a> } @else { — }</dd></div>
              <div><dt>{{ i18n.t('City') }}</dt><dd>{{ row.city || '—' }}</dd></div>
              <div><dt>{{ i18n.t('Source') }}</dt><dd>{{ row.portal }}</dd></div>
              <div><dt>{{ i18n.t('Received') }}</dt><dd>{{ when(row.createdAt) }}</dd></div>
              @if (row.decidedAt) { <div><dt>{{ i18n.t('Decided') }}</dt><dd>{{ when(row.decidedAt) }}</dd></div> }
            </dl>
          </section>

          <section class="card">
            <h2 class="appl-side-h"><i class="bi bi-people"></i> {{ i18n.t('Seen before') }}</h2>
            @if (!row.repeat.applications.length && !row.repeat.employees.length) {
              <p class="muted">{{ i18n.t('First time. No other application or employee record has this email or mobile number.') }}</p>
            }
            @if (row.repeat.applications.length) {
              <ul class="appl-seen">
                @for (item of row.repeat.applications; track item.id) {
                  <li>
                    <a [routerLink]="'/hiring/applications/' + item.id">
                      <strong>{{ item.jobTitle }}</strong>
                      <small class="muted">{{ when(item.createdAt) }} · {{ i18n.t('matched on') }} {{ joinOn(item.on) }}</small>
                    </a>
                    <span [class]="'pill ' + tone(item.status)">{{ i18n.t(item.statusLabel) }}</span>
                  </li>
                }
              </ul>
            }
            @if (onlyName(row)) { <p class="muted appl-fine">{{ i18n.t('Matches on name alone may be a different person with the same name.') }}</p> }
            <p class="muted appl-fine">{{ i18n.t('Reapply gap:') }} @if (row.rules.rejectDays || row.rules.exitDays) { {{ row.rules.rejectDays }} {{ i18n.t('days after a rejection,') }} {{ row.rules.exitDays }} {{ i18n.t('days after leaving.') }} } @else { {{ i18n.t('not set.') }} } <a routerLink="/hiring/applications">{{ i18n.t('Change on Applications') }}</a></p>
          </section>

          <section class="card">
            <h2 class="appl-side-h"><i class="bi bi-clock-history"></i> {{ i18n.t('Applicant history') }}</h2>
            <ol class="appl-history">
              @for (item of row.history; track $index) {
                <li [class.is-other]="!item.current && item.applicationId">
                  <span class="appl-dot"><i class="bi" [class]="historyIcon(item.kind)"></i></span>
                  <div>
                    <strong>{{ item.detail }}</strong>
                    <small class="muted">{{ when(item.at) }}@if (item.by) { · {{ item.by }} }@if (!item.current && item.job) { · {{ item.job }} }</small>
                  </div>
                </li>
              }
            </ol>
          </section>
        </aside>
      </div>

      <app-modal [open]="resumeOpen" size="xl" icon="bi-file-earmark-text" title="Resume text" [subtitle]="row.name + ' · ' + (row.jobTitle || i18n.t('General form'))" (closed)="resumeOpen = false">
        <p class="muted appl-modal-hint">{{ i18n.t('Uploaded PDF and DOCX files are read automatically. Use this box to correct the text or paste from a link when the file cannot be parsed.') }}</p>
        <textarea class="appl-paste" rows="16" maxlength="20000" [(ngModel)]="draftResume" [attr.aria-label]="i18n.t('Resume text')" [placeholder]="i18n.t('Paste the resume text here')"></textarea>
        <small class="muted">{{ draftResume.length.toLocaleString(i18n.locale()) }} / 20,000 {{ i18n.t('characters') }}</small>
        <footer modalFooter class="md-foot">
          @if (resumeLink(row)) { <a class="btn btn-ghost md-foot-note" [href]="resumeLink(row)" target="_blank" rel="noopener noreferrer"><i class="bi bi-box-arrow-up-right"></i> {{ i18n.t('Open resume link') }}</a> }
          <button type="button" class="btn btn-ghost" (click)="resumeOpen = false">{{ i18n.t('Cancel') }}</button>
          <button type="button" class="btn btn-primary" [disabled]="saving || draftResume.trim() === row.resumeText" (click)="saveResume()"><i class="bi bi-check2"></i> {{ saving ? i18n.t('Saving…') : i18n.t('Save and score') }}</button>
        </footer>
      </app-modal>
    }
  `,
})
export class ApplicationComponent implements OnInit {
  readonly i18n = inject(I18n);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sweet = inject(Sweet);
  private readonly destroyRef = inject(DestroyRef);
  readonly canAddPeople = !!inject(SessionStore).me?.access?.includes('people.edit');
  readonly statuses = APPLICATION_STATUSES;
  row: Detail | null = null;
  error = '';
  loading = false;
  draftStatus = 'new';
  draftNote = '';
  draftResume = '';
  resumeOpen = false;
  saving = false;
  busy = false;

  ngOnInit(): void {
    const sub = this.route.paramMap.subscribe((params) => void this.load(params.get('id') || ''));
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  retry(): void {
    void this.load(this.route.snapshot.paramMap.get('id') || this.row?.id || '');
  }

  fileIcon(type: string | null | undefined): string {
    const kind = String(type || '').toLowerCase();
    if (kind === 'application/pdf') return 'bi bi-file-earmark-pdf';
    if (kind.startsWith('image/')) return 'bi bi-file-earmark-image';
    if (kind.includes('word')) return 'bi bi-file-earmark-word';
    return 'bi bi-file-earmark';
  }

  joinOn(parts: string[] | null | undefined): string {
    return (parts || []).filter(Boolean).map((part) => this.i18n.t(part)).join(', ') || this.i18n.t('contact details');
  }

  async openFile(fileId: string, name: string): Promise<void> {
    if (!this.row) return;
    try {
      const blob = await this.api.blob('/v1/hiring/applications/' + this.row.id + '/files/' + fileId);
      await this.sweet.preview({ title: name, subtitle: this.row.name, blob, fileName: name });
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not open that file.');
    }
  }

  size(bytes: number): string {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  changed(): boolean {
    return !!this.row && (this.draftStatus !== this.row.status || this.draftNote.trim() !== (this.row.note || ''));
  }

  async save(): Promise<void> {
    if (!this.row || !this.changed()) return;
    const body: { status?: string; note?: string } = {};
    if (this.draftStatus !== this.row.status) body.status = this.draftStatus;
    if (this.draftNote.trim() !== (this.row.note || '')) body.note = this.draftNote.trim();
    if (body.status === 'rejected' && !(await this.confirmReject())) return;
    await this.patch(body, 'Saved');
  }

  async quick(status: string): Promise<void> {
    if (!this.row) return;
    if (status === 'rejected' && !(await this.confirmReject())) return;
    const body: { status: string; note?: string } = { status };
    if (this.draftNote.trim() !== (this.row.note || '')) body.note = this.draftNote.trim();
    await this.patch(body, status === 'rejected' ? 'Marked rejected' : 'Shortlisted');
  }

  openResume(): void {
    this.draftResume = this.row?.resumeText || '';
    this.resumeOpen = true;
  }

  async saveResume(): Promise<void> {
    if (!this.row) return;
    const ok = await this.patch({ resumeText: this.draftResume.trim() }, '');
    if (!ok || !this.row) return;
    this.resumeOpen = false;
    const score = this.row.match.score;
    this.sweet.success({
      title: score === null ? this.i18n.t('Resume text saved') : this.i18n.t('Match') + ' ' + score + '%',
      text: score === null ? this.row.match.reason : this.i18n.t(verdictText(score)) + ' ' + this.i18n.t('against') + ' ' + (this.row.jobTitle || this.i18n.t('the job')) + '.',
      rows: this.row.match.components.map((part) => ({ label: this.i18n.t(part.label), value: part.value + '%' })),
    });
  }

  async reparse(): Promise<void> {
    if (!this.row || this.busy) return;
    this.busy = true;
    try {
      const row = await this.api.post<Detail>('/v1/hiring/applications/' + this.row.id + '/reparse', {});
      this.applyRow(row);
      this.sweet.success({
        title: row.match?.score === null ? this.i18n.t('Resume re-read') : this.i18n.t('Match') + ' ' + row.match.score + '%',
        text: row.parseStatus === 'failed' ? (row.parseError || this.i18n.t('Could not read the file.')) : this.i18n.t('Skills and match updated from the attached file.'),
      });
    } catch (error) {
      this.sweet.error({ title: this.i18n.t('Could not re-read'), text: error instanceof Error ? error.message : this.i18n.t('Try again.') });
    } finally {
      this.busy = false;
    }
  }

  async aiReview(): Promise<void> {
    if (!this.row || this.busy) return;
    this.busy = true;
    try {
      const row = await this.api.post<Detail & { aiReview?: { ok: boolean; message: string } }>('/v1/hiring/applications/' + this.row.id + '/ai-review', {});
      this.applyRow(row);
      if (row.aiReview && !row.aiReview.ok) {
        this.sweet.error({ title: 'AI review', text: row.aiReview.message });
      } else {
        this.sweet.success({ title: this.i18n.t('AI review ready'), text: row.aiAnalysis?.summary || this.i18n.t('Suitability notes are on the application.') });
      }
    } catch (error) {
      this.sweet.error({ title: this.i18n.t('AI review failed'), text: error instanceof Error ? error.message : this.i18n.t('Try again.') });
    } finally {
      this.busy = false;
    }
  }

  statusLabel(key: string): string {
    return this.i18n.t(APPLICATION_STATUSES.find((item) => item.key === key)?.label || key);
  }

  tone(key: string): string {
    if (key === 'hired' || key === 'shortlisted') return 'ok';
    if (key === 'rejected') return 'bad';
    if (key === 'cooling') return 'info';
    return 'warn';
  }

  band(value: number): string {
    return value >= 70 ? 'ok' : value >= 45 ? 'warn' : 'bad';
  }

  verdict(score: number): string {
    return this.i18n.t(scoreLabel(score).split(' · ')[0] + ' match');
  }

  pointIcon(status: string): string {
    return status === 'met' ? 'bi-check-circle-fill' : status === 'partly' ? 'bi-circle-half' : status === 'missing' ? 'bi-x-circle' : 'bi-dash-circle';
  }

  historyIcon(kind: string): string {
    return HISTORY_ICON[kind] || 'bi-dot';
  }

  repeatSummary(row: Detail): string {
    const rejected = row.repeat.applications.filter((item) => item.status === 'rejected').length;
    const jobs = [...new Set(row.repeat.applications.map((item) => item.jobTitle))].slice(0, 3).join(', ');
    return this.i18n.t('Also applied for') + ' ' + jobs + (rejected ? '. ' + this.i18n.t('Rejected') + ' ' + rejected + ' ' + (rejected === 1 ? this.i18n.t('time') : this.i18n.t('times')) + ' ' + this.i18n.t('before') : '') + '.';
  }

  onlyName(row: Detail): boolean {
    return row.repeat.applications.some((item) => item.on.length === 1 && item.on[0] === 'name')
      || row.repeat.employees.some((item) => item.on.length === 1 && item.on[0] === 'name');
  }

  initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  }

  when(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(this.i18n.locale(), { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  }

  day(value: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return value || '—';
    return new Date(value + 'T12:00:00+05:30').toLocaleDateString(this.i18n.locale(), { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
  }

  resumeLink(row: Detail): string {
    return /^https?:\/\//i.test(row.resumeUrl || '') ? row.resumeUrl : '';
  }

  /** Creates the person from the hired application. The server checks hired status, email clashes and access. */
  async addNow(): Promise<void> {
    if (!this.row || this.saving) return;
    const ok = await this.sweet.confirm({
      title: this.i18n.t('Add to People') + ': ' + this.row.name,
      text: 'This creates the employee record now, joining today. You can edit the manager, dates and pay details afterwards.',
      confirmText: 'Add now',
    });
    if (!ok) return;
    this.saving = true;
    try {
      const person = await this.api.post<{ id: string; code: string }>('/v1/hiring/applications/' + this.row.id + '/person', {});
      this.sweet.success({ title: 'Added', text: this.row.name + ' ' + this.i18n.t('is now') + ' ' + person.code + ' ' + this.i18n.t('in People.') });
      await this.router.navigate(['/people', person.id]);
    } catch (error) {
      this.sweet.error({ title: this.i18n.t('Not added'), text: error instanceof Error ? error.message : this.i18n.t('Try again.') });
    } finally {
      this.saving = false;
    }
  }

  private async confirmReject(): Promise<boolean> {
    const days = this.row?.rules.rejectDays || 0;
    return this.sweet.confirm({
      title: this.i18n.t('Reject') + ': ' + (this.row?.name || this.i18n.t('this applicant')),
      text: days ? this.i18n.t('They will not be considered again for') + ' ' + days + ' ' + this.i18n.t('days. A new application in that gap is marked Cooling period.') : this.i18n.t('There is no reapply gap set, so they can apply again at any time.'),
      confirmText: 'Reject',
      danger: true,
    });
  }

  private async patch(body: Record<string, unknown>, done: string): Promise<boolean> {
    if (!this.row) return false;
    this.saving = true;
    try {
      await this.api.patch('/v1/hiring/applications/' + this.row.id, body);
      await this.load(this.row.id);
      if (done) this.sweet.success({ title: done, text: done === 'Saved' || !this.row ? 'Your changes are saved.' : this.row.name + ' ' + this.i18n.t('is now') + ' ' + this.statusLabel(this.row.status).toLowerCase() + '.' });
      return true;
    } catch (error) {
      this.sweet.error({ title: this.i18n.t('Not saved'), text: error instanceof Error ? error.message : this.i18n.t('Try again.') });
      return false;
    } finally {
      this.saving = false;
    }
  }

  private async load(id: string): Promise<void> {
    if (!id) {
      this.row = null;
      this.loading = false;
      this.error = this.i18n.t('That application link is missing an id.');
      return;
    }
    this.error = '';
    this.loading = true;
    // Keep the previous row on screen while a new id loads so the page never goes blank.
    if (this.row?.id !== id) this.row = null;
    try {
      const row = await this.api.get<Detail>('/v1/hiring/applications/' + encodeURIComponent(id));
      this.applyRow(row);
    } catch (error) {
      this.row = null;
      const text = error instanceof Error ? error.message : this.i18n.t('Could not load that application.');
      // During Hostinger restarts the first try can be a short-lived 500 — say that clearly.
      this.error = /reference [A-F0-9]{4,}/i.test(text) || /server hit a problem/i.test(text)
        ? this.i18n.t('The server was restarting. Click Try again in a few seconds.')
        : text;
    } finally {
      this.loading = false;
    }
  }

  private applyRow(row: Detail): void {
    row.repeat = row.repeat || { applications: [], employees: [] };
    row.repeat.applications = row.repeat.applications || [];
    row.repeat.employees = row.repeat.employees || [];
    for (const item of row.repeat.applications) item.on = item.on || [];
    for (const item of row.repeat.employees) item.on = item.on || [];
    row.match = row.match || { score: null, reason: '', components: [], points: [], matched: [], missing: [] };
    row.match.components = row.match.components || [];
    row.match.points = (row.match.points || []).map((point) => ({
      ...point,
      hits: point.hits || [],
      miss: point.miss || [],
    }));
    row.highlights = row.highlights || { resume: [], message: [] };
    row.highlights.resume = row.highlights.resume || [];
    row.highlights.message = row.highlights.message || [];
    row.history = row.history || [];
    row.answers = row.answers || [];
    row.skills = row.skills || [];
    row.parseStatus = row.parseStatus || 'empty';
    row.parseError = row.parseError || '';
    row.aiStatus = row.aiStatus || 'idle';
    row.aiAnalysis = row.aiAnalysis || null;
    row.files = (row.files || []).map((file) => ({ ...file, type: file.type || '', name: file.name || 'File' }));
    row.tracking = row.tracking || [];
    row.rules = row.rules || { rejectDays: 0, exitDays: 0 };
    this.row = row;
    this.draftStatus = this.row.status;
    this.draftNote = this.row.note || '';
  }
}

function verdictText(score: number): string {
  return score >= 70 ? 'A strong match' : score >= 45 ? 'A fair match' : 'A low match';
}
