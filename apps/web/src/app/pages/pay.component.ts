import { Component, inject, OnInit } from '@angular/core';
import { ApiService } from '../core/api.service';
import { I18n } from '../core/i18n';
import { Sweet } from '../shared/sweet';

interface PayLine { side: string; name: string; amount: string; show?: boolean }
interface PayFact { label: string; value: string }
interface PayView {
  person: { name: string; code: string } | null;
  structure: { effectiveFrom: string; published: boolean; annual: string; lines: PayLine[] } | null;
  slips: Array<{ id: string; month: string; label: string; published: boolean; note: string; net: string; lines: PayLine[]; facts: PayFact[] }>;
  forms: Array<{ id: string; year: string; published: boolean }>;
}

type PayTab = 'ctc' | 'months' | 'forms';

@Component({
  selector: 'app-pay',
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-wallet2"></i></span>
        <p class="eyebrow">{{ i18n.t('My pay') }}</p>
        <h1>{{ i18n.t('Salary') }}</h1>
        <p class="lede">{{ tabLede }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }
    @if (view) {
      @if (allEmpty) {
        <section class="card pay-empty-panel">
          <h2><i class="bi bi-wallet2"></i> {{ i18n.t('Nothing published yet') }}</h2>
          <ul class="pay-empty-list">
            <li><strong>{{ i18n.t('CTC breakup') }}</strong><span class="muted">{{ i18n.t('Payroll has not published a CTC yet.') }}</span></li>
            <li><strong>{{ i18n.t('Monthly breakup') }}</strong><span class="muted">{{ i18n.t('No salary month has been published yet.') }}</span></li>
            <li><strong>{{ i18n.t('Form 16') }}</strong><span class="muted">{{ i18n.t('No Form 16 has been published yet.') }}</span></li>
          </ul>
        </section>
      } @else {
        <div class="seg-tabs page-tabs" role="tablist" [attr.aria-label]="i18n.t('Salary sections')">
          <button type="button" role="tab" [attr.aria-selected]="tab === 'ctc'" [class.is-on]="tab === 'ctc'" (click)="setTab('ctc')">
            <i class="bi bi-pie-chart"></i> {{ i18n.t('CTC breakup') }}
          </button>
          <button type="button" role="tab" [attr.aria-selected]="tab === 'months'" [class.is-on]="tab === 'months'" (click)="setTab('months')">
            <i class="bi bi-calendar3"></i> {{ i18n.t('Monthly breakup') }}
            @if (view.slips.length) { <span class="chip">{{ view.slips.length }}</span> }
          </button>
          <button type="button" role="tab" [attr.aria-selected]="tab === 'forms'" [class.is-on]="tab === 'forms'" (click)="setTab('forms')">
            <i class="bi bi-file-earmark-text"></i> {{ i18n.t('Form 16') }}
            @if (view.forms.length) { <span class="chip">{{ view.forms.length }}</span> }
          </button>
        </div>

        @if (tab === 'ctc') {
          <section class="card">
            <h2><i class="bi bi-pie-chart"></i> {{ i18n.t('CTC breakup') }}</h2>
            @if (!view.structure) {
              <p class="muted">{{ i18n.t('Payroll has not published a CTC yet.') }}</p>
            } @else {
              <p class="muted">{{ i18n.t('From') }} {{ view.structure.effectiveFrom }}</p>
              <ul class="pay-lines">
                @for (line of view.structure.lines; track line.name + line.side) {
                  <li><span>{{ line.name }} <span class="muted">{{ sideLabel(line.side) }}</span></span><strong>{{ line.amount }}</strong></li>
                }
                <li class="pay-net"><span>{{ i18n.t('Annual CTC') }}</span><strong>{{ view.structure.annual }}</strong></li>
              </ul>
            }
          </section>
        }

        @if (tab === 'months') {
          <section class="card">
            <h2><i class="bi bi-calendar3"></i> {{ i18n.t('Monthly breakup') }}</h2>
            @if (!view.slips.length) {
              <p class="muted">{{ i18n.t('No salary month has been published yet.') }}</p>
            } @else {
              <div class="people-filters">
                @for (slip of view.slips; track slip.id) {
                  <button type="button" class="btn" [class.btn-primary]="slip.id === selected" [class.btn-ghost]="slip.id !== selected" (click)="selected = slip.id">{{ slip.label }}</button>
                }
              </div>
              @if (openSlip) {
                <section class="slip">
                  <header>
                    <div>
                      <strong>{{ openSlip.label }}</strong>
                      <p>{{ view.person?.name }}</p>
                    </div>
                  </header>
                  @if (openSlip.facts.length) {
                    <dl class="slip-facts">
                      @for (fact of openSlip.facts; track fact.label) {
                        <div><dt>{{ i18n.t(fact.label) }}</dt><dd>{{ fact.value }}</dd></div>
                      }
                    </dl>
                  }
                  @for (group of slipGroups(openSlip.lines); track group.side) {
                    <p class="slip-kicker">{{ i18n.t(group.label) }}</p>
                    <table>
                      <tbody>
                        @for (line of group.lines; track line.name) {
                          <tr><td>{{ line.name }}</td><td class="amount">{{ line.amount }}</td></tr>
                        }
                      </tbody>
                    </table>
                  }
                  <table>
                    <tbody><tr class="net"><td>{{ i18n.t('Net pay') }}</td><td class="amount">{{ openSlip.net }}</td></tr></tbody>
                  </table>
                  @if (openSlip.note) { <p class="muted">{{ openSlip.note }}</p> }
                  <p class="muted">{{ i18n.t('Net pay is the earnings minus the deductions payroll entered. A line left off this copy is still part of that net.') }}</p>
                </section>
              }
            }
          </section>
        }

        @if (tab === 'forms') {
          <section class="card">
            <h2><i class="bi bi-file-earmark-text"></i> {{ i18n.t('Form 16') }}</h2>
            @if (!view.forms.length) { <p class="muted">{{ i18n.t('No Form 16 has been published yet.') }}</p> }
            @for (form of view.forms; track form.id) {
              <div class="row-between">
                <strong>{{ i18n.t('Financial year') }} {{ form.year }}</strong>
                <button type="button" class="btn btn-ghost" (click)="openForm(form.id, form.year)"><i class="bi bi-eye"></i> {{ i18n.t('Preview') }}</button>
              </div>
            }
          </section>
        }
      }
    }
  `,
})
export class PayComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sweet = inject(Sweet);
  readonly i18n = inject(I18n);
  private readonly tabKey = 'altamid.pay.tab';
  tab: PayTab = 'ctc';
  view: PayView | null = null;
  selected = '';
  error = '';

  get tabLede(): string {
    const lines: Record<PayTab, string> = {
      ctc: this.i18n.t('Your annual CTC breakup as payroll published it. This screen does not calculate PF, ESI, or tax.'),
      months: this.i18n.t('Each published salary month with earnings, deductions, and net pay.'),
      forms: this.i18n.t('Tax certificates (Form 16) for financial years payroll has published.'),
    };
    return lines[this.tab];
  }

  get openSlip() {
    return this.view?.slips.find((slip) => slip.id === this.selected) || null;
  }

  get allEmpty(): boolean {
    return !!this.view && !this.view.structure && !this.view.slips.length && !this.view.forms.length;
  }

  setTab(tab: PayTab): void {
    this.tab = tab;
    try { sessionStorage.setItem(this.tabKey, tab); } catch { /* ignore */ }
  }

  slipGroups(lines: PayLine[]): Array<{ side: string; label: string; lines: PayLine[] }> {
    const order = [
      { side: 'earning', label: this.i18n.t('Earnings') },
      { side: 'deduction', label: this.i18n.t('Deductions') },
      { side: 'employer', label: this.i18n.t('Employer contributions') },
    ];
    return order
      .map((group) => ({ ...group, lines: lines.filter((line) => line.side === group.side) }))
      .filter((group) => group.lines.length);
  }

  async ngOnInit(): Promise<void> {
    try {
      const saved = sessionStorage.getItem(this.tabKey) as PayTab | null;
      if (saved && ['ctc', 'months', 'forms'].includes(saved)) this.tab = saved;
    } catch { /* ignore */ }
    try {
      this.view = await this.api.get<PayView>('/v1/pay');
      this.selected = this.view.slips[0]?.id || '';
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load your pay.');
    }
  }

  sideLabel(side: string): string {
    if (side === 'deduction') return this.i18n.t('deduction');
    if (side === 'employer') return this.i18n.t('employer');
    return this.i18n.t('earning');
  }

  async openForm(id: string, year = ''): Promise<void> {
    try {
      const blob = await this.api.blob('/v1/pay/form/' + id);
      await this.sweet.preview({ title: this.i18n.t('Form 16') + (year ? ' · FY ' + year : ''), subtitle: this.i18n.t('Tax certificate'), blob, fileName: 'Form16' + (year ? '-' + year : '') + '.pdf' });
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not open that Form 16.');
    }
  }
}