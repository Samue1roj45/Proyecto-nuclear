import { Injectable, signal } from '@angular/core';

export type ConfirmVariant = 'warning' | 'danger' | 'info';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  dialog = signal<ConfirmOptions | null>(null);
  private resolveFn: ((value: boolean) => void) | null = null;

  confirm(options: ConfirmOptions | string): Promise<boolean> {
    const opts = typeof options === 'string' ? { message: options } : options;

    return new Promise((resolve) => {
      this.resolveFn = resolve;
      this.dialog.set({
        title: opts.title ?? 'Confirmar acción',
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? 'Aceptar',
        cancelLabel: opts.cancelLabel ?? 'Cancelar',
        variant: opts.variant ?? 'warning',
      });
    });
  }

  accept(): void {
    this.resolveFn?.(true);
    this.cleanup();
  }

  cancel(): void {
    this.resolveFn?.(false);
    this.cleanup();
  }

  private cleanup(): void {
    this.resolveFn = null;
    this.dialog.set(null);
  }
}
