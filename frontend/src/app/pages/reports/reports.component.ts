import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AttemptResult } from '../../models';
import { GlassSelectComponent } from '../../components/glass-select/glass-select.component';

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

  results: AttemptResult[] = [];
  selectedResult: AttemptResult | null = null;
  loading = true;

  search = '';
  statusFilter = 'ALL';
  sortBy = 'date';

  readonly statusFilterOptions = [
    { value: 'ALL', label: 'Todos los estados' },
    { value: 'APPROVED', label: 'Aprobados' },
    { value: 'FAILED', label: 'No aprobados' },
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

  get filteredResults(): AttemptResult[] {
    let rows = this.results.filter((result) => result.status !== 'IN_PROGRESS');

    if (this.statusFilter !== 'ALL') {
      rows = rows.filter((result) => result.status === this.statusFilter);
    }

    if (this.search.trim()) {
      const q = this.search.trim().toLowerCase();
      rows = rows.filter(
        (result) =>
          result.studentName.toLowerCase().includes(q) ||
          result.caseTitle.toLowerCase().includes(q)
      );
    }

    rows = [...rows].sort((a, b) => {
      switch (this.sortBy) {
        case 'score':
          return b.totalScore - a.totalScore;
        case 'scoreAsc':
          return a.totalScore - b.totalScore;
        case 'name':
          return a.studentName.localeCompare(b.studentName, 'es');
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return rows;
  }

  get approvalRate(): number {
    const rows = this.filteredResults;
    if (rows.length === 0) return 0;
    const approved = rows.filter((row) => row.status === 'APPROVED').length;
    return this.round((approved * 100) / rows.length);
  }

  get casesAttempted(): number {
    return new Set(this.filteredResults.map((row) => row.caseTitle)).size;
  }

  get avgEthical(): number {
    return this.average(this.filteredResults.map((row) => row.ethicalScore));
  }

  get avgClinical(): number {
    return this.average(this.filteredResults.map((row) => row.clinicalScore));
  }

  get avgNormative(): number {
    return this.average(this.filteredResults.map((row) => row.normativeScore));
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      this.search = params['search'] || '';
      this.load();
    });
  }

  load(): void {
    this.loading = true;
    const currentUser = this.auth.currentUser();
    const source$ = this.isAdmin
      ? this.api.getAttemptResults()
      : this.api.getStudentAttemptResults(currentUser?.id ?? 1);

    source$.subscribe({
      next: (data) => {
        this.results = data;
        this.selectedResult = this.filteredResults[0] ?? null;
        this.loading = false;
      },
      error: () => {
        this.results = [];
        this.selectedResult = null;
        this.loading = false;
      },
    });
  }

  selectResult(result: AttemptResult): void {
    this.selectedResult = result;
  }

  ringOffset(score: number): number {
    const circumference = 251.2;
    return circumference - (score / 100) * circumference;
  }

  statusLabel(status: string): string {
    if (status === 'IN_PROGRESS') return 'En progreso';
    return status === 'APPROVED' ? 'Aprobado' : 'Perdido';
  }

  isPassed(status: string): boolean {
    return status === 'APPROVED';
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

  private average(values: number[]): number {
    if (values.length === 0) return 0;
    return this.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }

  private round(value: number): number {
    return Math.round(value * 10) / 10;
  }
}
