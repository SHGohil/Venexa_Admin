import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavService } from 'src/app/shared/services/nav.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { FollowUpSummary, FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { TodaysqueryService } from 'src/app/shared/services/todaysquery.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PrivacyService } from 'src/app/shared/services/privacy.service';
import { SetupService } from 'src/app/shared/services/setup.service';

@Component({
    selector: 'app-dashboard',
    templateUrl: './dashboard.component.html',
    styleUrls: ['./dashboard.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DashboardComponent implements OnInit {
  // KPI overview - reuses the same /Analytics and /Reports endpoints the
  // Daily Report and Today's Events screens already call, so this adds no
  // new backend surface, just a second place that renders the same data.
  analytics: { open: number; tentative: number; confirmed: number; lost: number; total: number } | null = null;
  donutChart: any;
  todaysActivity: any[] = [];
  todaysCount = 0;
  // Distinct from analytics/todaysActivity being falsy/empty - without
  // these, "still loading" and "genuinely zero events" were the same
  // state, so the KPI row and activity feed just rendered blank until
  // the request resolved instead of showing a loading indicator.
  analyticsLoading = true;
  /** What is due to be followed up; only loaded for people who may see follow-ups. */
  followUpSummary: FollowUpSummary | null = null;
  private followUps = inject(FollowUpsService);
  private payments = inject(PaymentsService);
  private billing = inject(BillingService);
  /** Money still to collect and how much of it is late; only for people who may see payments. */
  dues: { balance: number; overdue: number; events: number } | null = null;
  /** Security alerts this week (locked accounts, bursts of refused requests), for people who read the access log. */
  securityAlerts: number | null = null;
  /** Background jobs failing or stopped (T40): reminders and messages are not going out while one is. */
  failingJobs: string[] = [];
  private privacy = inject(PrivacyService);
  private setup = inject(SetupService);
  /** Setup still to finish (required steps), shown to whoever manages the settings. */
  setupLeft: { done: number; total: number } | null = null;
  /** Sent quotes the customer has not answered yet; only for people who may see quotes. */
  quotesAwaiting: number | null = null;
  activityLoading = true;

  constructor(public navServices: NavService, private todaysservice: TodaysqueryService, public perm: PermissionService) {}

  ngOnInit() {
    this.loadAnalytics();
    if (this.perm.has('payments.view')) {
      this.payments.outstanding().subscribe({
        next: rows => this.dues = {
          balance: rows.reduce((sum, r) => sum + r.balance, 0),
          overdue: rows.reduce((sum, r) => sum + r.overdue, 0),
          events: rows.length,
        },
        error: () => {},
      });
    }
    if (this.perm.has('settings.manage')) {
      this.setup.checklist().subscribe({ next: c => this.setupLeft = c.requiredDone < c.requiredTotal ? { done: c.requiredDone, total: c.requiredTotal } : null, error: () => {} });
    }
    if (this.perm.has('audit.view')) {
      this.privacy.alerts(7).subscribe({ next: a => this.securityAlerts = a.count, error: () => {} });
      this.privacy.jobs().subscribe({ next: jobs => this.failingJobs = jobs.filter(j => !j.healthy).map(j => j.title), error: () => {} });
    }
    if (this.perm.has('quotes.view')) {
      this.billing.quotes('Sent', '', 1, 1).subscribe({ next: r => this.quotesAwaiting = r.total, error: () => {} });
    }
    if (this.perm.has('followups.view')) {
      this.followUps.summary().subscribe({ next: s => this.followUpSummary = s, error: () => {} });
    }
    // Today's activity comes from the reports endpoint; a role without reports.view just gets no feed.
    if (this.perm.has('reports.view')) {
      this.loadTodaysActivity();
    } else {
      this.activityLoading = false;
    }
  }

  private loadAnalytics() {
    const year = new Date().getFullYear();
    this.todaysservice.getanalytics(year).subscribe({
      next: (apidata: any) => {
      this.analytics = apidata;
      this.analyticsLoading = false;
      this.donutChart = {
        chart: { type: 'donut', height: 190, sparkline: { enabled: true } },
        series: [apidata.open, apidata.tentative, apidata.confirmed, apidata.lost],
        labels: ['Open', 'Tentative', 'Confirmed', 'Lost'],
        colors: ['#6366f1', '#d97706', '#059669', '#e11d48'],
        stroke: { width: 0 },
        dataLabels: { enabled: false },
        legend: { show: false },
        tooltip: { y: { formatter: (val: number) => val + ' events' } },
        plotOptions: {
          pie: {
            donut: {
              size: '74%',
              labels: {
                show: true,
                total: {
                  show: true,
                  label: 'Total',
                  fontSize: '12px',
                  color: '#5d5772',
                  formatter: () => apidata.total,
                },
              },
            },
          },
        },
      };
      },
      error: () => {
        this.analyticsLoading = false;
      },
    });
  }

  private loadTodaysActivity() {
    this.todaysservice.getTodaysquerys().subscribe({
      next: (apidata: any) => {
        const list = apidata || [];
        this.todaysCount = list.length;
        this.todaysActivity = list.slice(0, 4);
        this.activityLoading = false;
      },
      error: () => {
        this.activityLoading = false;
      },
    });
  }
 }
