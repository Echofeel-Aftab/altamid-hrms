import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { I18n } from '../core/i18n';
import { dayLabel, errorText, inr } from '../shared/kit';
import { Sweet } from '../shared/sweet';
import { Toast } from '../shared/toast';

type Kind = 'insurance' | 'wellness' | 'perk' | 'learning' | 'other';
interface Benefit { key: string; label: string; hint: string; annual: number; kind: Kind }
interface Config { benefits: Benefit[]; note: string }
interface Line { label: string; amount: number; text?: string; hint?: string; kind?: string }
interface Block { key: string; label: string; hint: string; lines: Line[]; total: number }
interface Statement {
  year: string;
  person: { id: string; name: string; code: string; designation: string; department: string; joined: string };
  ctc: number; effectiveFrom: string; blocks: Block[]; total: number; flex: Array<{ label: string; amount: number }>;
  recognition: number; growth: { from: number; since: string; percent: number } | null; note: string;
}
interface View { canDesk: boolean; config: Config; kinds: Kind[]; statement: Statement | null; people: Array<{ id: string; name: string; code: string }> }

const BLOCK_LOOK: Record<string, { icon: string; tone: string }> = {
  cash: { icon: 'bi-wallet2', tone: 'is-navy' },
  company: { icon: 'bi-building-check', tone: 'is-gold' },
  benefits: { icon: 'bi-heart-pulse', tone: 'is-ok' },
  time: { icon: 'bi-sun', tone: 'is-info' },
};
const KIND_LABEL: Record<Kind, string> = { insurance: 'Insurance', wellness: 'Wellness', perk: 'Perk', learning: 'Learning', other: 'Other' };

@Component({
  selector: 'app-rewards',
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-gift"></i></span>
        <p class="eyebrow">{{ i18n.t('My pay') }}</p>
        <h1>{{ i18n.t('Total rewards') }}</h1>
        <p class="lede">{{ i18n.t('Cash pay, company contributions, benefits and paid time off — the full picture of what you earn.') }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }

    @if (view) {
      <div class="rw-rail">
        @if (view.canDesk) {
          <div class="seg-mini mx-tabs" role="tablist">
            <button type="button" role="tab" [class.is-active]="tab === 'statement'" (click)="tab = 'statement'"><i class="bi bi-receipt"></i> {{ i18n.t('Statement') }}</button>
            <button type="button" role="tab" [class.is-active]="tab === 'setup'" (click)="openSetup()"><i class="bi bi-gear"></i> {{ i18n.t('Benefits setup') }}</button>
          </div>
        } @else {
          <span class="rw-rail-label"><i class="bi bi-receipt"></i> {{ i18n.t('Your statement') }}</span>
        }
        <div class="rw-rail-actions">
          @if (view.canDesk && tab === 'statement') {
            <label class="rw-who">
              <span class="sr">{{ i18n.t('Person') }}</span>
              <select [ngModel]="personId" (ngModelChange)="pick($event)" [attr.aria-label]="i18n.t('Show the statement for')">
                <option value="">{{ i18n.t('My statement') }}</option>
                @for (person of view.people; track person.id) { <option [value]="person.id">{{ person.name }} · {{ person.code }}</option> }
              </select>
            </label>
          }
          @if (tab === 'statement' && view.statement) {
            <button type="button" class="btn btn-gold btn-sm" (click)="download()" [disabled]="busy"><i class="bi bi-file-earmark-pdf"></i> {{ i18n.t('Statement PDF') }}</button>
          }
        </div>
      </div>
    }

    @if (view && tab === 'statement') {
      @if (view.statement; as s) {
        <section class="rw-hero" aria-labelledby="rw-total">
          <div class="rw-hero-top">
            <div class="rw-identity">
              <span class="rw-avatar" aria-hidden="true">{{ initials(s.person.name) }}</span>
              <div>
                <p class="rw-kicker">{{ i18n.t('Total rewards') }} · {{ i18n.t('FY') }} {{ s.year }}</p>
                <h2 id="rw-total" class="rw-total">{{ money(s.total) }}</h2>
                <p class="rw-person">{{ s.person.name }} · {{ s.person.code }}</p>
                <p class="rw-role">{{ s.person.designation || i18n.t('Team member') }}@if (s.person.department) { · {{ s.person.department }} }</p>
              </div>
            </div>
            <div class="rw-metrics">
              <article class="rw-metric">
                <small>{{ i18n.t('CTC') }}</small>
                <strong>{{ money(s.ctc) }}</strong>
                @if (s.effectiveFrom) { <span>{{ i18n.t('since') }} {{ day(s.effectiveFrom) }}</span> }
              </article>
              @if (s.growth) {
                <article class="rw-metric">
                  <small>{{ i18n.t('Growth') }}</small>
                  <strong class="is-up"><i class="bi bi-arrow-up-right"></i> {{ s.growth.percent }}%</strong>
                  <span>{{ i18n.t('from') }} {{ money(s.growth.from) }}</span>
                </article>
              }
              <article class="rw-metric">
                <small>{{ i18n.t('Recognitions') }}</small>
                <strong><i class="bi bi-award"></i> {{ s.recognition }}</strong>
                <span>{{ i18n.t('this year') }}</span>
              </article>
            </div>
          </div>
          @if (s.total) {
            <div class="rw-mix">
              <div class="rw-stack" role="img" [attr.aria-label]="stackLabel(s)">
                @for (block of counted(s); track block.key) {
                  @if (block.total) {
                    <span [class]="'rw-stack-part ' + look(block.key).tone" [style.flex-grow]="block.total" [title]="i18n.t(block.label) + ': ' + money(block.total)"></span>
                  }
                }
              </div>
              <ul class="rw-legend">
                @for (block of counted(s); track block.key) {
                  @if (block.total) {
                    <li>
                      <i [class]="'rw-dot ' + look(block.key).tone"></i>
                      <span>{{ i18n.t(block.label) }}</span>
                      <b>{{ percent(block.total, s.total) }}%</b>
                      <em>{{ money(block.total) }}</em>
                    </li>
                  }
                }
              </ul>
            </div>
          }
        </section>

        <div class="rw-blocks">
          @for (block of s.blocks; track block.key) {
            @if (block.lines.length || block.total) {
              <section [class]="'rw-block ' + look(block.key).tone + (block.key === 'cash' ? ' is-lead' : '') + (block.key === 'time' ? ' is-aside' : '')">
                <header class="rw-block-head">
                  <span class="rw-block-ico" aria-hidden="true"><i class="bi" [class]="look(block.key).icon"></i></span>
                  <div>
                    <h3>{{ i18n.t(block.label) }}</h3>
                    <p>{{ i18n.t(block.hint) }}@if (block.key === 'time') { · {{ i18n.t('for information only') }} }</p>
                  </div>
                  @if (block.total) { <strong>{{ money(block.total) }}</strong> }
                </header>
                @if (block.lines.length) {
                  <ul class="rw-lines">
                    @for (line of block.lines; track $index) {
                      <li>
                        <span>
                          {{ i18n.t(line.label) }}
                          @if (line.hint) { <small>{{ i18n.t(line.hint) }}</small> }
                        </span>
                        <b [class.is-soft]="!line.amount">{{ line.amount ? money(line.amount) : line.text || i18n.t('Included') }}</b>
                      </li>
                    }
                  </ul>
                }
                @if (block.key === 'cash' && s.flex.length) {
                  <p class="rw-flex"><i class="bi bi-sliders2"></i> {{ i18n.t('Choice pay') }}: {{ flexText(s) }}</p>
                }
              </section>
            }
          }
        </div>
        @if (s.note) { <p class="mx-note"><i class="bi bi-info-circle"></i> {{ s.note }}</p> }
      } @else {
        <section class="card empty-state"><i class="bi bi-gift"></i><h2>{{ i18n.t('No statement yet') }}</h2><p class="muted">{{ i18n.t('Your statement appears once payroll publishes your salary structure.') }}</p></section>
      }
    }

    @if (view && tab === 'setup' && setup) {
      <section class="card">
        <div class="card-head"><h2><i class="bi bi-heart-pulse"></i> {{ i18n.t('Benefits on every statement') }}</h2></div>
        <p class="muted">{{ i18n.t('Add the yearly cost per person. Leave it at 0 to show the benefit as “Included”.') }}</p>
        <div class="table-responsive">
          <table class="mx-settle">
            <thead><tr><th>{{ i18n.t('Benefit') }}</th><th>{{ i18n.t('Hint') }}</th><th>{{ i18n.t('Type') }}</th><th>{{ i18n.t('Yearly value') }}</th><th></th></tr></thead>
            <tbody>
              @for (item of setup.benefits; track $index) {
                <tr>
                  <td><input [(ngModel)]="item.label" maxlength="80" [attr.aria-label]="i18n.t('Benefit')"></td>
                  <td><input [(ngModel)]="item.hint" maxlength="160" [attr.aria-label]="i18n.t('Hint')"></td>
                  <td><select [(ngModel)]="item.kind" [attr.aria-label]="i18n.t('Type')">@for (kind of view.kinds; track kind) { <option [value]="kind">{{ kindLabel(kind) }}</option> }</select></td>
                  <td><input type="number" min="0" class="mx-num" [(ngModel)]="item.annual" [attr.aria-label]="i18n.t('Yearly value')"></td>
                  <td><button type="button" class="mx-x" (click)="setup.benefits.splice($index, 1)" [attr.aria-label]="i18n.t('Remove')"><i class="bi bi-trash"></i></button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <label for="rw-note">{{ i18n.t('Note at the bottom of every statement') }}</label>
        <textarea id="rw-note" rows="2" maxlength="600" [(ngModel)]="setup.note"></textarea>
        <div class="actions mx-savebar">
          <button type="button" class="btn btn-ghost" (click)="addBenefit()"><i class="bi bi-plus-lg"></i> {{ i18n.t('Add a benefit') }}</button>
          <button type="button" class="btn btn-gold" (click)="saveSetup()" [disabled]="busy"><i class="bi bi-check2"></i> {{ i18n.t('Save') }}</button>
        </div>
      </section>
    }
  `,
})
export class RewardsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sweet = inject(Sweet);
  private readonly toast = inject(Toast);
  readonly i18n = inject(I18n);
  view: View | null = null;
  tab: 'statement' | 'setup' = 'statement';
  personId = '';
  setup: Config | null = null;
  busy = false;
  error = '';

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    try {
      this.view = await this.api.get<View>('/v1/rewards' + (this.personId ? '?person=' + this.personId : ''));
      this.error = '';
    } catch (error) {
      this.error = errorText(error, this.i18n.t('Could not load total rewards.'));
    }
  }

  money(value: number): string { return inr(value); }
  day(value: string): string { return dayLabel(value); }
  look(key: string) { return BLOCK_LOOK[key] || BLOCK_LOOK['cash']; }
  kindLabel(kind: Kind): string { return this.i18n.t(KIND_LABEL[kind]); }
  counted(s: Statement): Block[] { return s.blocks.filter((block) => block.key !== 'time'); }
  percent(part: number, total: number): number { return total ? Math.round(part / total * 100) : 0; }
  flexText(s: Statement): string { return s.flex.map((line) => `${this.i18n.t(line.label)} ${this.money(line.amount)}`).join(', '); }
  stackLabel(s: Statement): string { return this.counted(s).map((block) => `${this.i18n.t(block.label)} ${this.percent(block.total, s.total)}%`).join(', '); }

  initials(name: string): string {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  pick(id: string): void {
    this.personId = id;
    void this.load();
  }

  async download(): Promise<void> {
    const s = this.view?.statement;
    if (!s) return;
    this.busy = true;
    try {
      const blob = await this.api.blob('/v1/rewards/pdf' + (this.personId ? '?person=' + this.personId : ''));
      await this.sweet.preview({ title: this.i18n.t('Total rewards statement'), subtitle: `${s.person.name} · FY ${s.year}`, blob, fileName: `total-rewards-${s.person.code}-${s.year}.pdf` });
    } catch (error) {
      this.toast.error(errorText(error, this.i18n.t('Could not make the statement.')));
    }
    this.busy = false;
  }

  openSetup(): void {
    this.tab = 'setup';
    if (this.view) this.setup = JSON.parse(JSON.stringify(this.view.config)) as Config;
  }

  addBenefit(): void {
    this.setup?.benefits.push({ key: '', label: 'New benefit', hint: '', annual: 0, kind: 'perk' });
  }

  async saveSetup(): Promise<void> {
    if (!this.setup) return;
    this.busy = true;
    try {
      this.view = await this.api.post<View>('/v1/rewards/config', this.setup);
      this.setup = JSON.parse(JSON.stringify(this.view.config)) as Config;
      this.personId = '';
      this.toast.success(this.i18n.t('Benefits saved. Every statement shows them now.'));
    } catch (error) {
      this.toast.error(errorText(error, this.i18n.t('Could not save the benefits.')));
    }
    this.busy = false;
  }
}
