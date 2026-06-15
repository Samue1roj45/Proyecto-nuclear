import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AttemptDetail, AttemptResult, AttemptSummary, ReportsSummary } from '../../models';
import { GlassSelectComponent } from '../../components/glass-select/glass-select.component';

interface RecentAttemptRow {
  id: string;
  source: 'WEB' | 'UNITY';
  studentName: string;
  caseTitle: string;
  attemptNumber: number;
  dateLabel: string;
  totalScore: number;
  status: string;
  clinicalScore: number;
  ethicalScore: number;
  normativeScore: number;
  webAttempt?: AttemptSummary;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, GlassSelectComponent],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.scss',
})
export class ReportsComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  router = inject(Router);

  reports: ReportsSummary | null = null;
  unityResults: AttemptResult[] = [];
  unityResultsLoading = false;
  selectedAttempt: AttemptSummary | null = null;
  detail: AttemptDetail | null = null;
  loading = true;

  search = '';
  statusFilter = 'ALL';
  sortBy = 'date';

  readonly statusFilterOptions = [
    { value: 'ALL', label: 'Todos los estados' },
    { value: 'PASSED', label: 'Aprobados' },
    { value: 'FAILED', label: 'No aprobados' },
    { value: 'BLOCKED', label: 'Bloqueados' },
  ];

  readonly sortOptions = [
    { value: 'date', label: 'Mas recientes' },
    { value: 'score', label: 'Mayor puntaje' },
    { value: 'scoreAsc', label: 'Menor puntaje' },
    { value: 'name', label: 'Nombre (A-Z)' },
  ];

  get isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  get recentRows(): RecentAttemptRow[] {
    const webRows = (this.reports?.attempts ?? []).map((attempt) => ({
      id: `web-${attempt.id}`,
      source: 'WEB' as const,
      studentName: attempt.studentName,
      caseTitle: attempt.caseTitle,
      attemptNumber: attempt.attemptNumber,
      dateLabel: attempt.date,
      totalScore: attempt.totalScore,
      status: attempt.status,
      clinicalScore: attempt.clinicalScore,
      ethicalScore: attempt.ethicalScore,
      normativeScore: attempt.normativeScore,
      webAttempt: attempt,
    }));

    const unityRows = this.completedUnityResults.map((result) => ({
      id: `unity-${result.id}`,
      source: 'UNITY' as const,
      studentName: result.studentName,
      caseTitle: result.caseTitle,
      attemptNumber: result.attemptNumber,
      dateLabel: this.formatDate(result.createdAt),
      totalScore: result.totalScore,
      status: result.status,
      clinicalScore: result.clinicalScore,
      ethicalScore: result.ethicalScore,
      normativeScore: result.normativeScore,
    }));

    return [...unityRows, ...webRows];
  }

  get completedUnityResults(): AttemptResult[] {
    return this.unityResults.filter((result) => result.status !== 'IN_PROGRESS');
  }

  get completedRecentRows(): RecentAttemptRow[] {
    return this.recentRows.filter((row) => row.status !== 'IN_PROGRESS');
  }

  get combinedApprovalRate(): number {
    const rows = this.completedRecentRows;
    if (rows.length === 0) return this.reports?.approvalRate ?? 0;
    const approved = rows.filter((row) => this.isPassed(row.status)).length;
    return this.round((approved * 100) / rows.length);
  }

  get combinedCasesAttempted(): number {
    const caseTitles = new Set(this.completedRecentRows.map((row) => row.caseTitle));
    return caseTitles.size || this.reports?.casesAttempted || 0;
  }

  get combinedAvgEthical(): number {
    return this.average(this.completedRecentRows.map((row) => row.ethicalScore), this.reports?.avgEthical ?? 0);
  }

  get combinedAvgClinical(): number {
    return this.average(this.completedRecentRows.map((row) => row.clinicalScore), this.reports?.avgClinical ?? 0);
  }

  get combinedAvgNormative(): number {
    return this.average(this.completedRecentRows.map((row) => row.normativeScore), this.reports?.avgNormative ?? 0);
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      this.search = params['search'] || '';
      this.load();
    });
  }

  load(): void {
    this.loading = true;
    this.loadUnityResults();
    this.api.getReports(this.search, this.statusFilter, this.sortBy).subscribe({
      next: (data) => {
        this.reports = data;
        if (data.attempts.length > 0) {
          this.selectAttempt(data.attempts[0]);
        } else {
          this.selectedAttempt = null;
          this.detail = null;
        }
        this.loading = false;
      },
      error: () => (this.loading = false),
    });
  }

  loadUnityResults(): void {
    this.unityResultsLoading = true;
    const currentUser = this.auth.currentUser();
    const source$ = this.isAdmin
      ? this.api.getAttemptResults()
      : this.api.getStudentAttemptResults(currentUser?.id ?? 1);

    source$.subscribe({
      next: (data) => {
        this.unityResults = data;
        this.unityResultsLoading = false;
      },
      error: () => {
        this.unityResults = [];
        this.unityResultsLoading = false;
      },
    });
  }

  selectAttempt(attempt: AttemptSummary): void {
    this.selectedAttempt = attempt;
    this.api.getAttemptFullDetail(attempt.id).subscribe({
      next: (d) => (this.detail = d),
    });
  }

  selectRecent(row: RecentAttemptRow): void {
    if (row.webAttempt) {
      this.selectAttempt(row.webAttempt);
    } else {
      this.selectedAttempt = null;
      this.detail = null;
    }
  }

  ringOffset(score: number): number {
    const circumference = 251.2;
    return circumference - (score / 100) * circumference;
  }

  unityStatusLabel(status: string): string {
    if (status === 'IN_PROGRESS') return 'En progreso';
    return status === 'APPROVED' ? 'Aprobado' : 'Perdido';
  }

  recentStatusLabel(status: string): string {
    if (status === 'APPROVED' || status === 'PASSED') return 'Aprobado';
    if (status === 'FAILED') return 'Perdido';
    if (status === 'IN_PROGRESS') return 'En progreso';
    if (status === 'BLOCKED') return 'Bloqueado';
    return status;
  }

  isPassed(status: string): boolean {
    return status === 'APPROVED' || status === 'PASSED';
  }

  exportAll(): void {
    this.api.exportReportsCsv(this.search, this.statusFilter).subscribe({
      next: (csv) => {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'reportes.csv';
        a.click();
        URL.revokeObjectURL(url);
        this.toast.success('Reporte exportado a CSV');
      },
      error: () => this.toast.error('Error al exportar'),
    });
  }

  private formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  }

  private average(values: number[], fallback: number): number {
    if (values.length === 0) return fallback;
    return this.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }

  private round(value: number): number {
    return Math.round(value * 10) / 10;
  }
}
