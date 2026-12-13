import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { I18n } from '../core/i18n';
import { SessionStore } from '../core/session.store';
import { PhotoComponent } from '../shared/photo.component';

interface TreeNode {
  id: string;
  code: string;
  name: string;
  status: string;
  designation: string;
  department: string;
  location: string;
  reports: number;
  photoAt: string | null;
}

interface TreeView {
  selfId: string | null;
  me: TreeNode | null;
  chain: TreeNode[];
  peers: TreeNode[];
  reports: TreeNode[];
  team: { name: string; department: string; lead: TreeNode | null; members: TreeNode[] } | null;
  leads: { name: string; members: TreeNode[] }[];
  people: number;
}

const PEEK = 8;

@Component({
  selector: 'app-reporting',
  imports: [RouterLink, PhotoComponent],
  template: `
    <div class="page-head">
      <div>
        <span class="page-mark" aria-hidden="true"><i class="bi bi-diagram-3"></i></span>
        <p class="eyebrow">{{ i18n.t('My day') }}</p>
        <h1>{{ i18n.t('Reporting line') }}</h1>
        <p class="muted">{{ i18n.t('Who you report to, your team lead, the people beside you, and anyone who reports to you. Click a person to see their line.') }}</p>
      </div>
      @if (!isSelf()) {
        <button type="button" class="btn btn-ghost" (click)="focus(null)"><i class="bi bi-person"></i> {{ i18n.t('Back to me') }}</button>
      }
    </div>
    @if (error) { <p class="form-error">{{ error }}</p> }

    @if (view && !view.me) {
      <section class="card"><div class="empty-state"><i class="bi bi-diagram-3"></i><strong>{{ i18n.t('No employee record is linked to this sign-in') }}</strong><p>{{ i18n.t('Your reporting line appears once HR links your sign-in to an employee record.') }}</p></div></section>
    }

    @if (view?.me; as me) {
      @if (!isSelf()) {
        <p class="banner rt-banner"><i class="bi bi-binoculars"></i> {{ i18n.t('Showing the reporting line of') }} {{ me.name }}.</p>
      }

      <div class="rt-facts">
        <div class="card bento-stat">
          <span class="bento-ico"><i class="bi bi-person-up"></i></span>
          <span class="muted">{{ i18n.t('Reports to') }}</span>
          @if (view!.chain[0]; as boss) { <button type="button" class="rt-fact-link" (click)="focus(boss.id)">{{ boss.name }}</button><small class="muted">{{ boss.designation || i18n.t('No designation') }}</small> } @else { <strong>{{ i18n.t('Nobody') }}</strong><small class="muted">{{ i18n.t('Top of the company') }}</small> }
        </div>
        <div class="card bento-stat">
          <span class="bento-ico is-gold"><i class="bi bi-flag"></i></span>
          <span class="muted">{{ i18n.t('Team lead') }}</span>
          @if (view!.team?.lead; as lead) {
            @if (lead.id === me.id) { <strong>{{ isSelf() ? i18n.t('You') : me.name }}</strong> } @else { <button type="button" class="rt-fact-link" (click)="focus(lead.id)">{{ lead.name }}</button> }
            <small class="muted">{{ view!.team!.name }}</small>
          } @else if (view!.team) { <strong>{{ i18n.t('Not set') }}</strong><small class="muted">{{ view!.team!.name }}</small> } @else { <strong>{{ i18n.t('Not in a team') }}</strong><small class="muted">{{ i18n.t('HR sets teams on People') }}</small> }
        </div>
        <div class="card bento-stat">
          <span class="bento-ico"><i class="bi bi-people"></i></span>
          <span class="muted">{{ i18n.t('Teammates') }}</span>
          <strong>{{ view!.peers.length }}</strong>
          <small class="muted">{{ view!.chain[0] ? i18n.t('Also report to') + ' ' + view!.chain[0].name : i18n.t('No shared manager') }}</small>
        </div>
        <div class="card bento-stat">
          <span class="bento-ico"><i class="bi bi-diagram-2"></i></span>
          <span class="muted">{{ i18n.t('Direct reports') }}</span>
          <strong>{{ view!.reports.length }}</strong>
          <small class="muted">{{ view!.reports.length ? i18n.t('Report to') + ' ' + (isSelf() ? i18n.t('you') : me.name) : i18n.t('Nobody reports here') }}</small>
        </div>
      </div>

      <section class="card rt-tree" [attr.aria-label]="i18n.t('Reporting tree')">
        @if (view!.chain.length > 1) {
          <div class="rt-level rt-up">
            @if (!showChain && view!.chain.length > 3) {
              <button type="button" class="btn btn-ghost btn-sm" (click)="showChain = true"><i class="bi bi-chevron-up"></i> {{ view!.chain.length - 2 }} {{ i18n.t('more above') }}</button>
              <span class="rt-link" aria-hidden="true"></span>
            }
          </div>
        }
        @for (boss of upper(); track boss.id) {
          <div class="rt-level">
            <button type="button" class="rt-node" (click)="focus(boss.id)">
              <app-photo size="md" [personId]="boss.id" [name]="boss.name" [stamp]="boss.photoAt" />
              <span class="rt-text"><strong>{{ boss.name }}</strong><small>{{ boss.designation || i18n.t('No designation') }}</small><em>{{ place(boss) }}</em></span>
              @if (boss.reports) { <span class="rt-count" [title]="boss.reports + ' ' + i18n.t('direct reports')">{{ boss.reports }}</span> }
            </button>
          </div>
          <span class="rt-link" aria-hidden="true"></span>
        }

        <div class="rt-group">
          @if (view!.chain[0]) { <p class="rt-group-label">{{ i18n.t('Reports to') }} {{ view!.chain[0].name }} · {{ view!.peers.length + 1 }} {{ view!.peers.length ? i18n.t('people') : i18n.t('person') }}</p> }
          <div class="rt-row">
            <div class="rt-node is-focus">
              <app-photo size="md" [personId]="me.id" [name]="me.name" [stamp]="me.photoAt" />
              <span class="rt-text"><strong>{{ me.name }}@if (isSelf()) { <span class="rt-you">{{ i18n.t('You') }}</span> }</strong><small>{{ me.designation || i18n.t('No designation') }}</small><em>{{ place(me) }}</em></span>
              @if (canOpen) { <a class="rt-open" [routerLink]="'/people/' + me.id" [attr.aria-label]="i18n.t('Open profile')" [title]="i18n.t('Open profile')"><i class="bi bi-box-arrow-up-right"></i></a> }
            </div>
            @for (peer of peerList(); track peer.id) {
              <button type="button" class="rt-node is-peer" (click)="focus(peer.id)">
                <app-photo size="sm" [personId]="peer.id" [name]="peer.name" [stamp]="peer.photoAt" />
                <span class="rt-text"><strong>{{ peer.name }}</strong><small>{{ peer.designation || i18n.t('No designation') }}</small></span>
                @if (peer.reports) { <span class="rt-count">{{ peer.reports }}</span> }
              </button>
            }
            @if (view!.peers.length > peek && !showPeers) {
              <button type="button" class="btn btn-ghost btn-sm rt-more" (click)="showPeers = true">+{{ view!.peers.length - peek }} {{ i18n.t('more') }}</button>
            }
          </div>
        </div>

        @if (view!.reports.length) {
          <span class="rt-link" aria-hidden="true"></span>
          <div class="rt-group">
            <p class="rt-group-label">{{ i18n.t('Report to') }} {{ isSelf() ? i18n.t('you') : me.name }} · {{ view!.reports.length }}</p>
            <div class="rt-row">
              @for (item of view!.reports; track item.id) {
                <button type="button" class="rt-node" (click)="focus(item.id)">
                  <app-photo size="sm" [personId]="item.id" [name]="item.name" [stamp]="item.photoAt" />
                  <span class="rt-text"><strong>{{ item.name }}</strong><small>{{ item.designation || i18n.t('No designation') }}</small></span>
                  @if (item.reports) { <span class="rt-count" [title]="item.reports + ' ' + i18n.t('direct reports')">{{ item.reports }}</span> }
                </button>
              }
            </div>
          </div>
        }
      </section>

      @if (view!.team; as team) {
        <section class="card rt-team">
          <header class="rt-team-head">
            <span class="bento-ico is-gold"><i class="bi bi-people-fill"></i></span>
            <div><h2>{{ team.name }}</h2><p class="muted">{{ team.department || i18n.t('No department') }} · {{ team.members.length + (team.lead ? 1 : 0) }} {{ team.members.length + (team.lead ? 1 : 0) === 1 ? i18n.t('person') : i18n.t('people') }}</p></div>
          </header>
          @if (team.lead; as lead) {
            <p class="rt-group-label">{{ i18n.t('Team lead') }}</p>
            <div class="rt-row is-left">
              <button type="button" class="rt-node is-lead" (click)="focus(lead.id)">
                <app-photo size="md" [personId]="lead.id" [name]="lead.name" [stamp]="lead.photoAt" />
                <span class="rt-text"><strong>{{ lead.name }}@if (lead.id === view!.selfId) { <span class="rt-you">{{ i18n.t('You') }}</span> }</strong><small>{{ lead.designation || i18n.t('No designation') }}</small><em>{{ place(lead) }}</em></span>
              </button>
            </div>
          } @else {
            <p class="muted">{{ i18n.t('This team has no lead yet. HR sets one on Organisation.') }}</p>
          }
          @if (team.members.length) {
            <p class="rt-group-label">{{ i18n.t('Members') }}</p>
            <div class="rt-row is-left">
              @for (item of team.members; track item.id) {
                <button type="button" class="rt-node is-peer" [class.is-focus-soft]="item.id === me.id" (click)="focus(item.id)">
                  <app-photo size="sm" [personId]="item.id" [name]="item.name" [stamp]="item.photoAt" />
                  <span class="rt-text"><strong>{{ item.name }}@if (item.id === view!.selfId) { <span class="rt-you">{{ i18n.t('You') }}</span> }</strong><small>{{ item.designation || i18n.t('No designation') }}</small></span>
                </button>
              }
            </div>
          }
        </section>
      }

      @for (led of view!.leads; track led.name) {
        <section class="card rt-team">
          <header class="rt-team-head">
            <span class="bento-ico"><i class="bi bi-flag-fill"></i></span>
            <div><h2>{{ isSelf() ? i18n.t('You lead') : me.name + ' ' + i18n.t('leads') }} {{ led.name }}</h2><p class="muted">{{ led.members.length }} {{ led.members.length === 1 ? i18n.t('member') : i18n.t('members') }}</p></div>
          </header>
          @if (led.members.length) {
            <div class="rt-row is-left">
              @for (item of led.members; track item.id) {
                <button type="button" class="rt-node is-peer" (click)="focus(item.id)">
                  <app-photo size="sm" [personId]="item.id" [name]="item.name" [stamp]="item.photoAt" />
                  <span class="rt-text"><strong>{{ item.name }}</strong><small>{{ item.designation || i18n.t('No designation') }}</small></span>
                </button>
              }
            </div>
          } @else { <p class="muted">{{ i18n.t('Nobody is on this team yet.') }}</p> }
        </section>
      }
    }

    @if (!view && !error) {
      <section class="card"><p class="muted"><i class="bi bi-hourglass-split"></i> {{ i18n.t('Loading the reporting line…') }}</p></section>
    }
  `,
})
export class ReportingComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly store = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly i18n = inject(I18n);
  readonly peek = PEEK;
  view: TreeView | null = null;
  error = '';
  showChain = false;
  showPeers = false;

  get canOpen(): boolean {
    return !!this.store.me?.access?.includes('people');
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => void this.load(params.get('id')));
  }

  isSelf(): boolean {
    return !!this.view?.me && this.view.me.id === this.view.selfId;
  }

  focus(id: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { id: id && id !== this.view?.selfId ? id : null } });
  }

  upper(): TreeNode[] {
    const chain = [...(this.view?.chain || [])].reverse();
    return this.showChain || chain.length <= 3 ? chain : chain.slice(-2);
  }

  peerList(): TreeNode[] {
    const peers = this.view?.peers || [];
    return this.showPeers ? peers : peers.slice(0, PEEK);
  }

  place(node: TreeNode): string {
    return [node.department, node.location, node.code].filter(Boolean).join(' · ');
  }

  private async load(id: string | null): Promise<void> {
    this.error = '';
    this.showChain = false;
    this.showPeers = false;
    try {
      this.view = await this.api.get<TreeView>('/v1/reporting' + (id ? '?id=' + encodeURIComponent(id) : ''));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('Could not load the reporting line.');
    }
  }
}
