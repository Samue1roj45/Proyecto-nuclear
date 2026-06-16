import { Component, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConfirmService } from '../../services/confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent {
  confirm = inject(ConfirmService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.confirm.dialog()) {
      this.confirm.cancel();
    }
  }

  iconForVariant(variant: string): string {
    const map: Record<string, string> = {
      warning: 'help',
      danger: 'warning',
      info: 'info',
    };
    return map[variant] || 'help';
  }
}
