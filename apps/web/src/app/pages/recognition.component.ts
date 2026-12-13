import { PhotoComponent } from '../shared/photo.component';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { badgeLook } from '../core/badges';

import { I18n } from '../core/i18n';
interface BadgeChoice { key: string; label: string }
interface BoardRow { id: string; name: string; code: string; count: number }
interface FeedRow { id: string; key: string; badge: string; note: string; from: string; to: string; fromId?: string; toId?: string; at: string }
interface RecognitionView {
  range: string;
  badges: BadgeChoice[];
  me: { received: number; given: number };
  feed: FeedRow[];
  receivers: BoardRow[];
  givers: BoardRow[];
}
interface PersonHit { id: string; name: string; code: string }

type RecTab = 'give' | 'feed' | 'board';

@Component({
  selector: 'app-recognition',
  imports: [FormsModule, PhotoComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-award"></i></span>
        <p class="eyebrow">{{ i18n.t('People') }}</p>
        <h1>{{ i18n.t('Recognition') }}</h1>
        <p class="lede">{{ tabLede }}</p>
      </div>
    </div>
    @if (error) { <p class="form-error">{{ i18n.t(error) }}</p> }
    @if (view) {
      <div class="rec-stats">
        <article class="rec-stat">
          <span class="rec-stat-ico tone-gold"><i class="bi bi-award-fill"></i></span>
          <div><strong>{{ view.me.received }}</strong><small>{{ i18n.t('Badges received') }}</small></div>
        </article>
        <article class="rec-stat">
          <span class="rec-stat-ico tone-rose"><i class="bi bi-send-fill"></i></span>
          <div><strong>{{ view.me.given }}</strong><small>{{ i18n.t('Badges given') }}</small></div>
        </article>
        <article class="rec-stat">
          <span class="rec-stat-ico tone-sky"><i class="bi bi-activity"></i></span>
          <div><strong>{{ view.feed.length }}</strong><small>{{ i18n.t('In this period') }}</small></div>
        </article>
      </div>

      <div class="seg-tabs page-tabs" role="tablist" [attr.aria-label]="i18n.t('Recognition sections')">
        <button type="button" role="tab" [attr.aria-selected]="tab === 'give'" [class.is-on]="tab === 'give'" (click)="setTab('give')">
          <i class="bi bi-award"></i> {{ i18n.t('Give a badge') }}
        </button>
        <button type="button" role="tab" [attr.aria-selected]="tab === 'feed'" [class.is-on]="tab === 'feed'" (click)="setTab('feed')">
          <i class="bi bi-activity"></i> {{ i18n.t('Live feed') }}
          @if (view.feed.length) { <span class="chip">{{ view.feed.length }}</span> }
        </button>
        <button type="button" role="tab" [attr.aria-selected]="tab === 'board'" [class.is-on]="tab === 'board'" (click)="setTab('board')">
          <i class="bi bi-trophy"></i> {{ i18n.t('Board') }}
        </button>
      </div>

      @if (tab === 'give') {
        <section class="card">
          <h2><i class="bi bi-award"></i> {{ i18n.t('Give a badge') }}</h2>
          <form (ngSubmit)="give()">
            <label for="who">{{ i18n.t('Colleague') }}</label>
            <div class="rec-who">
              <i class="bi bi-search" aria-hidden="true"></i>
              <input id="who" name="who" [(ngModel)]="query" (ngModelChange)="look()" [placeholder]="i18n.t('Name or employee code')" autocomplete="off">
            </div>
            @if (chosen) { <p class="rec-chosen"><app-photo size="xs" [personId]="chosen.id" [name]="chosen.name" /> {{ i18n.t('Giving this to') }} <strong>{{ chosen.name }}</strong> · {{ chosen.code }}</p> }
            @if (hits.length) {
              <div class="pick-list">
                @for (person of hits; track person.id) {
                  <button type="button" (click)="choose(person)"><app-photo size="xs" [personId]="person.id" [name]="person.name" /> {{ person.name }} · {{ person.code }}</button>
                }
              </div>
            }
            <label>{{ i18n.t('Badge') }}</label>
            <div class="rec-badges" role="radiogroup" [attr.aria-label]="i18n.t('Badge')">
              @for (badge of view.badges; track badge.key) {
                <button type="button" role="radio" [attr.aria-checked]="badgeKey === badge.key" [class]="'rec-badge tone-' + badgeOf(badge.key).tone + (badgeKey === badge.key ? ' is-on' : '')" (click)="badgeKey = badge.key">
                  <span class="rec-medal"><i class="bi" [class]="badgeOf(badge.key).icon"></i></span>
                  <strong>{{ i18n.t(badge.label) }}</strong>
                  <small>{{ badgeOf(badge.key).line }}</small>
                </button>
              }
            </div>
            <label for="note">{{ i18n.t('Note') }}</label>
            <input id="note" name="note" [(ngModel)]="note" maxlength="180" [placeholder]="i18n.t('One line on why')">
            <div class="actions rec-send">
              <button class="btn btn-gold" type="submit" [disabled]="busy"><i class="bi" [class]="badgeOf(badgeKey).icon"></i> {{ i18n.t('Give a badge') }}</button>
              @if (sent) {
                <span class="rec-sent" aria-live="polite"><i class="bi bi-check-circle-fill"></i> {{ sent }}</span>
                <span class="rec-pop" aria-hidden="true">@for (n of pops; track n) { <i [attr.style]="'--a:' + n * 30 + 'deg'"></i> }</span>
              }
            </div>
          </form>
        </section>
      }

      @if (tab === 'feed') {
        <section class="card">
          <div class="card-head">
            <h2><i class="bi bi-activity"></i> {{ i18n.t('Live feed') }}</h2>
            <select [ngModel]="view.range" (ngModelChange)="load($event)">
              <option value="week">{{ i18n.t('This week') }}</option>
              <option value="month">{{ i18n.t('This month') }}</option>
              <option value="quarter">{{ i18n.t('This quarter') }}</option>
              <option value="half">{{ i18n.t('This half year') }}</option>
              <option value="year">{{ i18n.t('This year') }}</option>
              <option value="all">{{ i18n.t('All time') }}</option>
            </select>
          </div>
          @if (!view.feed.length) {
            <div class="rec-empty"><i class="bi bi-balloon-heart"></i><p class="muted">{{ i18n.t('No badges in this period yet. Be the first to thank someone.') }}</p></div>
          } @else {
            <div class="rec-feed">
              @for (item of view.feed; track item.id) {
                <article class="rec-item">
                  <span [class]="'badge-dot tone-' + badgeOf(item.key).tone"><i class="bi" [class]="badgeOf(item.key).icon"></i></span>
                  <div>
                    <p><span class="rec-who"><app-photo size="xs" [personId]="item.fromId || ''" [name]="item.from" /><strong>{{ item.from }}</strong></span> {{ i18n.t('gave') }} <span class="rec-who"><app-photo size="xs" [personId]="item.toId || ''" [name]="item.to" /><strong>{{ item.to }}</strong></span> <span [class]="'rec-tag tone-' + badgeOf(item.key).tone">{{ item.badge }}</span></p>
                    @if (item.note) { <p class="rec-note">“{{ item.note }}”</p> }
                    <small><i class="bi bi-clock"></i> {{ item.at }}</small>
                  </div>
                </article>
              }
            </div>
          }
        </section>
      }

      @if (tab === 'board') {
        <div class="page-split">
          <section class="card">
            <h2><i class="bi bi-trophy"></i> {{ i18n.t('Leaderboard') }}</h2>
            <div class="seg-mini rec-seg">
              <button type="button" [class.is-active]="side === 'receivers'" (click)="side = 'receivers'"><i class="bi bi-award"></i> {{ i18n.t('Top receiver') }}</button>
              <button type="button" [class.is-active]="side === 'givers'" (click)="side = 'givers'"><i class="bi bi-send"></i> {{ i18n.t('Top giver') }}</button>
            </div>
            @if (!shownBoard.length) {
              <div class="rec-empty"><i class="bi bi-trophy"></i><p class="muted">{{ i18n.t('No badges in this period yet.') }}</p></div>
            } @else {
              @for (row of shownBoard; track row.id; let index = $index) {
                <div class="fame-row"><span [class]="'fame-rank rank-' + (index + 1)">{{ index + 1 }}</span><app-photo size="sm" [personId]="row.id" [code]="row.code" [name]="row.name" /><div><strong>{{ row.name }}</strong><small class="muted">{{ row.code }}</small></div><span class="rec-count"><i class="bi bi-award-fill"></i> {{ row.count }}</span></div>
              }
            }
          </section>
          <section class="card">
            <h2><i class="bi bi-stars"></i> {{ i18n.t('Wall of fame') }}</h2>
            @if (!view.receivers.length) {
              <div class="rec-empty"><i class="bi bi-stars"></i><p class="muted">{{ i18n.t('The wall fills when badges are given.') }}</p></div>
            } @else {
              <div class="rec-podium">
                @for (row of fame; track row.id; let index = $index) {
                  <div [class]="'rec-podium-step rank-' + (index + 1)">
                    <i class="bi" [class]="index === 0 ? 'bi-trophy-fill' : 'bi-award-fill'"></i>
                    <app-photo size="md" [personId]="row.id" [name]="row.name" />
                    <strong>{{ row.name }}</strong>
                    <small>{{ row.count }} {{ row.count === 1 ? 'badge' : 'badges' }}</small>
                  </div>
                }
              </div>
            }
          </section>
        </div>
      }
    }
  `,
})
export class RecognitionComponent implements OnInit {
  readonly i18n = inject(I18n);
  private readonly api = inject(ApiService);
  private readonly tabKey = 'altamid.recognition.tab';
  tab: RecTab = 'give';
  view: RecognitionView | null = null;
  error = '';
  query = '';
  note = '';
  badgeKey = 'thanks';
  busy = false;
  side: 'receivers' | 'givers' = 'receivers';
  hits: PersonHit[] = [];
  chosen: PersonHit | null = null;
  sent = '';
  readonly pops = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  readonly badgeOf = badgeLook;
  private lookToken = 0;
  private sentTimer = 0;

  get tabLede(): string {
    const lines: Record<RecTab, string> = {
      give: 'Give a colleague a badge for something they did well.',
      feed: 'Recent badges in the period you pick.',
      board: 'Leaderboard and wall of fame for the current period.',
    };
    return lines[this.tab];
  }

  get shownBoard(): BoardRow[] {
    return this.side === 'givers' ? this.view?.givers || [] : this.view?.receivers || [];
  }

  get fame(): BoardRow[] {
    return (this.view?.receivers || []).slice(0, 3);
  }

  setTab(tab: RecTab): void {
    this.tab = tab;
    try { sessionStorage.setItem(this.tabKey, tab); } catch { /* ignore */ }
  }

  async ngOnInit(): Promise<void> {
    try {
      const saved = sessionStorage.getItem(this.tabKey) as RecTab | null;
      if (saved && ['give', 'feed', 'board'].includes(saved)) this.tab = saved;
    } catch { /* ignore */ }
    await this.load('month');
  }

  async load(range: string): Promise<void> {
    this.error = '';
    try {
      this.view = await this.api.get<RecognitionView>('/v1/recognition?range=' + range);
      if (this.view.badges[0] && !this.view.badges.some((badge) => badge.key === this.badgeKey)) this.badgeKey = this.view.badges[0].key;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not load recognition.';
    }
  }

  async look(): Promise<void> {
    this.chosen = null;
    const token = ++this.lookToken;
    const query = this.query.trim();
    if (query.length < 2) {
      this.hits = [];
      return;
    }
    try {
      const data = await this.api.get<{ people: PersonHit[] }>('/v1/recognition/people?q=' + encodeURIComponent(query));
      if (token === this.lookToken) this.hits = data.people;
    } catch {
      if (token === this.lookToken) this.hits = [];
    }
  }

  choose(person: PersonHit): void {
    this.chosen = person;
    this.query = person.name;
    this.hits = [];
  }

  async give(): Promise<void> {
    if (!this.chosen) {
      this.error = 'Choose a colleague.';
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      const to = this.chosen.name;
      this.view = await this.api.post<RecognitionView>('/v1/recognition', { employeeId: this.chosen.id, badge: this.badgeKey, note: this.note });
      const label = this.view.badges.find((badge) => badge.key === this.badgeKey)?.label || 'Badge';
      this.sent = '';
      window.clearTimeout(this.sentTimer);
      setTimeout(() => (this.sent = `${label} sent to ${to}`));
      this.sentTimer = window.setTimeout(() => (this.sent = ''), 5000);
      this.note = '';
      this.query = '';
      this.chosen = null;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not give the badge.';
    }
    this.busy = false;
  }
}