import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AttemptAvailability, AttemptResult, AttemptResultRequest } from '../../models';

declare global {
  interface Window {
    saveUnityResult?: (result: AttemptResultRequest | string) => void;
    syncUnityAttempts?: (payload: string) => void;
    unityInstance?: {
      SendMessage: (objectName: string, methodName: string, payload?: string) => void;
    };
  }
}

@Component({
  selector: 'app-unity-game',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './unity-game.component.html',
  styleUrl: './unity-game.component.scss',
})
export class UnityGameComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private sanitizer = inject(DomSanitizer);

  readonly caseId = 1;
  readonly caseTitle = 'Caso 1: Violencia familiar y tentativa de feminicidio';
  unityUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl('/unity-build/index.html?v=attempt-sync-v4');

  availability: AttemptAvailability | null = null;
  results: AttemptResult[] = [];
  loading = true;
  launched = false;
  saving = false;
  private startedAttempt: AttemptResult | null = null;
  private unityIframeWindow: Window | null = null;
  private attemptSyncTimer: number | null = null;

  get userId(): number {
    return this.auth.currentUser()?.id ?? 1;
  }

  get studentName(): string {
    return this.auth.currentUser()?.fullName || 'Estudiante Prueba';
  }

  ngOnInit(): void {
    window.saveUnityResult = (result) => this.saveUnityResult(result);
    window.addEventListener('message', this.handleMessage);
    this.loadState();
  }

  ngOnDestroy(): void {
    if (window.saveUnityResult) delete window.saveUnityResult;
    window.removeEventListener('message', this.handleMessage);
    if (this.attemptSyncTimer !== null) {
      window.clearInterval(this.attemptSyncTimer);
      this.attemptSyncTimer = null;
    }
  }

  loadState(): void {
    this.loading = true;
    this.api.getAttemptAvailability(this.userId, this.caseId).subscribe({
      next: (availability) => {
        this.availability = availability;
        this.refreshUnityUrl();
        this.loading = false;
        this.syncUnityAttemptState();
      },
      error: () => {
        this.loading = false;
        this.toast.error('No se pudo consultar tus intentos disponibles.');
      },
    });

    this.loadResults();
  }

  launch(): void {
    if (!this.availability?.canPlay) {
      this.toast.error('Ya usaste los intentos disponibles para este caso.');
      return;
    }

    const payload = this.baseAttemptPayload();
    this.saving = true;
    this.api.startAttemptResult(payload).subscribe({
      next: (attempt) => {
        this.startedAttempt = attempt;
        this.availability = {
          studentId: attempt.studentId,
          caseId: attempt.caseId,
          usedAttempts: attempt.usedAttempts,
          remainingAttempts: attempt.remainingAttempts,
          maxAttempts: this.availability?.maxAttempts ?? Math.max(attempt.usedAttempts + attempt.remainingAttempts, 2),
          canPlay: true,
        };
        this.saving = false;
        this.refreshUnityUrl();
        this.launched = true;
        this.loadResults();
      },
      error: (err) => {
        this.saving = false;
        this.toast.error(err.error?.message || 'No se pudo iniciar el intento.');
        this.loadState();
      },
    });
  }

  onUnityLoaded(event: Event): void {
    const iframeWindow = (event.target as HTMLIFrameElement).contentWindow as Window | null;
    if (!iframeWindow) return;

    this.unityIframeWindow = iframeWindow;
    iframeWindow.saveUnityResult = (result) => this.saveUnityResult(result);
    this.startAttemptSyncLoop();
    this.syncUnityAttemptState();
    setTimeout(() => this.syncUnityAttemptState(), 750);
    setTimeout(() => this.syncUnityAttemptState(), 2000);
    setTimeout(() => this.syncUnityAttemptState(), 5000);
    console.info('Puente Unity listo: iframe conectado con Angular.');
  }

  private handleMessage = (event: MessageEvent): void => {
    const data = event.data;
    if (!data) return;

    if (data.type === 'UNITY_RESULT' || data.type === 'SAVE_UNITY_RESULT') {
      console.info('Resultado Unity recibido por postMessage:', data);
      this.saveUnityResult(data.payload ?? data.result ?? data);
    }
  };

  private saveUnityResult(rawResult: AttemptResultRequest | string): void {
    if (this.saving) return;

    const parsed = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
    const payload: AttemptResultRequest = {
      ...this.baseAttemptPayload(),
      attemptNumber: Number(parsed.attemptNumber ?? this.startedAttempt?.attemptNumber ?? 0) || undefined,
      clinicalScore: Number(parsed.clinicalScore ?? 0),
      ethicalScore: Number(parsed.ethicalScore ?? 0),
      normativeScore: Number(parsed.normativeScore ?? 0),
      totalScore: Number(parsed.totalScore ?? 0),
    };

    console.info('Guardando resultado Unity en backend:', payload);
    this.saving = true;
    this.api.saveAttemptResult(payload).subscribe({
      next: () => {
        this.saving = false;
        this.toast.success('Resultado guardado correctamente.');
        this.startedAttempt = null;
        this.loadState();
      },
      error: (err) => {
        this.saving = false;
        this.toast.error(err.error?.message || 'No se pudo guardar el resultado.');
        this.loadState();
      },
    });
  }

  private syncUnityAttemptState(): void {
    if (!this.availability || !this.unityIframeWindow) return;

    const payload = this.buildUnityAttemptPayload();

    try {
      this.unityIframeWindow.postMessage({ type: 'UNITY_ATTEMPT_STATE', payload }, '*');

      if (typeof this.unityIframeWindow.syncUnityAttempts === 'function') {
        this.unityIframeWindow.syncUnityAttempts(payload);
        console.info('Intentos sincronizados hacia Unity:', payload);
        return;
      }

      this.unityIframeWindow.unityInstance?.SendMessage?.('WebGLInputBridge', 'SyncAttemptState', payload);
      console.info('Intentos enviados a Unity por SendMessage:', payload);
    } catch (error) {
      console.warn('Unity aun no esta listo para sincronizar intentos.', error);
    }
  }

  private startAttemptSyncLoop(): void {
    if (this.attemptSyncTimer !== null) return;
    this.attemptSyncTimer = window.setInterval(() => this.syncUnityAttemptState(), 1000);
  }

  private buildUnityAttemptPayload(): string {
    if (!this.availability) return '0,2,1';

    return [
      this.availability.usedAttempts,
      this.availability.maxAttempts,
      1,
      this.startedAttempt?.attemptNumber ?? 0,
    ].join(',');
  }

  private refreshUnityUrl(): void {
    const payload = this.buildUnityAttemptPayload();
    const [used, max, can] = payload.split(',');
    const query = new URLSearchParams({
      v: `attempt-sync-v4-${Date.now()}`,
      used,
      max,
      can,
      attempt: this.startedAttempt?.attemptNumber ? String(this.startedAttempt.attemptNumber) : '0',
    });

    this.unityUrl = this.sanitizer.bypassSecurityTrustResourceUrl(`/unity-build/index.html?${query.toString()}`);
  }

  private baseAttemptPayload(): AttemptResultRequest {
    return {
      studentId: this.userId,
      studentName: this.studentName,
      caseId: this.caseId,
      caseTitle: this.caseTitle,
      clinicalScore: 0,
      ethicalScore: 0,
      normativeScore: 0,
      totalScore: 0,
    };
  }

  private loadResults(): void {
    this.api.getStudentAttemptResults(this.userId).subscribe({
      next: (results) => (this.results = results.filter((item) => item.caseId === this.caseId)),
    });
  }
}
