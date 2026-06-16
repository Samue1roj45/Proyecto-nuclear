import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { AttemptAvailability, StudentDashboard } from '../../models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);

  readonly unityCaseId = 1;

  get isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  get userId(): number {
    return this.auth.currentUser()?.id ?? 1;
  }

  dashboard: StudentDashboard | null = null;
  unityAvailability: AttemptAvailability | null = null;
  loading = true;
  errorMessage = '';
  private availabilityPollTimer: number | null = null;

  ngOnInit(): void {
    if (this.isAdmin) {
      this.router.navigate(['/admin']);
      return;
    }
    this.route.queryParams.subscribe((params) => {
      this.load(params['search']);
    });
    this.loadUnityAvailability();
    this.startUnityAvailabilityPoll();
  }

  ngOnDestroy(): void {
    if (this.availabilityPollTimer !== null) {
      window.clearInterval(this.availabilityPollTimer);
      this.availabilityPollTimer = null;
    }
  }

  load(search?: string): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getDashboard(search).subscribe({
      next: (data) => {
        this.dashboard = data;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.dashboard = null;
        this.errorMessage = err.error?.message || 'No se pudo cargar el panel. Puedes entrar al simulador desde el botón inferior.';
      },
    });
  }

  openUnityGame(): void {
    if (!this.unityAvailability?.canPlay) return;
    this.router.navigate(['/student/game']);
  }

  private loadUnityAvailability(): void {
    this.api.getAttemptAvailability(this.userId, this.unityCaseId).subscribe({
      next: (availability) => (this.unityAvailability = availability),
      error: () => (this.unityAvailability = null),
    });
  }

  private startUnityAvailabilityPoll(): void {
    if (this.availabilityPollTimer !== null) return;

    this.availabilityPollTimer = window.setInterval(() => {
      this.api.getAttemptAvailability(this.userId, this.unityCaseId).subscribe({
        next: (availability) => (this.unityAvailability = availability),
      });
    }, 5000);
  }
}
