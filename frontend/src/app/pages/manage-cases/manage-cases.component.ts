import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';
import { AiCaseDraftResponse, CaseAdmin, CaseFormRequest, QuestionFormRequest } from '../../models';
import { GlassSelectComponent } from '../../components/glass-select/glass-select.component';

@Component({
  selector: 'app-manage-cases',
  standalone: true,
  imports: [CommonModule, FormsModule, GlassSelectComponent],
  templateUrl: './manage-cases.component.html',
  styleUrl: './manage-cases.component.scss',
})
export class ManageCasesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  cases: CaseAdmin[] = [];
  loading = true;
  search = '';

  showModal = false;
  editingId: number | null = null;
  form: CaseFormRequest = this.emptyForm();
  competencyInput = '';
  aiPrompt = '';
  aiLoading = false;
  aiDraft: AiCaseDraftResponse | null = null;
  aiQuestions: QuestionFormRequest[] = [];

  readonly levelOptions = [
    { value: 'Nivel Básico', label: 'Nivel Básico' },
    { value: 'Nivel Intermedio', label: 'Nivel Intermedio' },
    { value: 'Nivel Avanzado', label: 'Nivel Avanzado' },
  ];

  readonly defaultImage =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCjkwslr8U4Zg1XklPZ8d_U9BW9rWhEnZYMBjtS5_-jA2teROU9uoahJgmOj-HYyXQZFZbsuCesZtkUV00y_E6HolZnla_fESU_TPVQZO0j9bZm9LLVOMrdoqPHcS9dM1_ikMbSBPqOjGGsP_Ug6XWafrw7ii308Fbu8evZE9XELTW_7zfrr0beKA5FYo-iqVibHGFO0xYNrjF0GxgZnqeYsj7gffBjt8WKnAXSeMKYSc_1dsXGj9LF9qepZSdq-FSie5gDZ_Hxqe8';

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      this.search = params['search'] || '';
      this.load();
    });
  }

  emptyForm(): CaseFormRequest {
    return {
      title: '',
      description: '',
      category: '',
      level: 'Nivel Intermedio',
      imageUrl: '',
      contextQuote: '',
      estimatedMinutes: 45,
      complexityStars: 3,
      competencies: [],
    };
  }

  load(): void {
    this.loading = true;
    this.api.getAdminCases(this.search).subscribe({
      next: (list) => {
        this.cases = list;
        this.loading = false;
      },
      error: () => (this.loading = false),
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form = this.emptyForm();
    this.competencyInput = '';
    this.aiDraft = null;
    this.aiQuestions = [];
    this.showModal = true;
  }

  openEdit(c: CaseAdmin): void {
    this.editingId = c.id;
    this.form = {
      title: c.title,
      description: c.description,
      category: c.category,
      level: c.level,
      imageUrl: c.imageUrl,
      contextQuote: c.contextQuote,
      estimatedMinutes: c.estimatedMinutes,
      complexityStars: c.complexityStars,
      competencies: [...(c.competencies || [])],
    };
    this.competencyInput = '';
    this.aiDraft = null;
    this.aiQuestions = [];
    this.showModal = true;
  }

  generateWithPsicoIa(): void {
    const prompt = this.aiPrompt.trim();

    if (prompt.length < 20) {
      this.toast.error('Describe con mas detalle el caso que quieres crear.');
      return;
    }

    this.aiLoading = true;
    this.aiDraft = null;

    this.api.generateCaseWithPsicoIa({ prompt }).subscribe({
      next: (draft) => {
        this.aiLoading = false;
        this.aiDraft = draft;

        if (!draft.related) {
          this.aiQuestions = [];
          this.toast.error(draft.refusalMessage || 'Psico IA solo genera casos de psicologia.');
          return;
        }

        this.applyAiDraft(draft);
        this.toast.success('Psico IA genero una propuesta editable.');
      },
      error: (err) => {
        this.aiLoading = false;
        this.toast.error(err.error?.message || 'Psico IA no pudo generar el caso.');
      },
    });
  }

  applyAiDraft(draft: AiCaseDraftResponse): void {
    this.editingId = null;
    this.form = {
      title: draft.title || '',
      description: draft.description || '',
      category: draft.category || 'Psicologia social',
      level: draft.level || 'Nivel Intermedio',
      imageUrl: '',
      contextQuote: draft.contextQuote || '',
      estimatedMinutes: draft.estimatedMinutes || 45,
      complexityStars: draft.complexityStars || 3,
      competencies: [...(draft.competencies || [])],
    };
    this.aiQuestions = draft.questions || [];
    this.competencyInput = '';
    this.showModal = true;
  }

  addCompetency(): void {
    const v = this.competencyInput.trim();
    if (v && !this.form.competencies.includes(v)) {
      this.form.competencies.push(v);
    }
    this.competencyInput = '';
  }

  removeCompetency(c: string): void {
    this.form.competencies = this.form.competencies.filter((x) => x !== c);
  }

  save(): void {
    if (!this.form.title.trim()) {
      this.toast.error('El título es obligatorio');
      return;
    }
    if (!this.form.imageUrl.trim()) {
      this.form.imageUrl = this.defaultImage;
    }
    const req$ = this.editingId
      ? this.api.updateCase(this.editingId, this.form)
      : this.api.createCase(this.form);

    const shouldCreateQuestions = !this.editingId && this.aiQuestions.length > 0;

    req$
      .pipe(
        switchMap((savedCase) => {
          if (!shouldCreateQuestions) {
            return of(savedCase);
          }

          return forkJoin(this.aiQuestions.map((question) => this.api.addCaseQuestion(savedCase.id, question))).pipe(
            map(() => savedCase)
          );
        })
      )
      .subscribe({
      next: () => {
        this.toast.success(
          this.editingId
            ? 'Caso actualizado'
            : shouldCreateQuestions
              ? 'Caso creado con preguntas de Psico IA'
              : 'Caso creado'
        );
        this.showModal = false;
        this.aiDraft = null;
        this.aiQuestions = [];
        this.aiPrompt = '';
        this.load();
      },
      error: (err) => this.toast.error(err.error?.message || 'Error al guardar'),
    });
  }

  async remove(c: CaseAdmin): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Eliminar caso',
      message: `¿Eliminar el caso "${c.title}"? Se borrarán sus intentos asociados.`,
      confirmLabel: 'Eliminar',
      variant: 'danger',
    });
    if (!ok) return;
    this.api.deleteCase(c.id).subscribe({
      next: () => {
        this.toast.success('Caso eliminado');
        this.load();
      },
      error: (err) => this.toast.error(err.error?.message || 'Error al eliminar'),
    });
  }

  onImgError(event: Event): void {
    (event.target as HTMLImageElement).src = this.defaultImage;
  }
}
