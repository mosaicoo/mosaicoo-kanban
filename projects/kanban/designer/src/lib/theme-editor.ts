import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { TOKEN_GROUPS, TokenDef } from './design-meta';
import { DesignerStore } from './designer-store';

/**
 * Editor de TEMA: personaliza os tokens --mkb-* (espaçamento, cores, forma).
 * Só os tokens ALTERADOS entram na exportação (design JSON / CSS) — o resto
 * continua herdando os defaults de kanban-tokens.css e do DS do host.
 */
@Component({
  selector: 'mkb-theme-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  template: `
    <p class="mkbd-hint">
      Só o que você ALTERAR entra na exportação; o resto herda o default do
      pacote e os tokens do Design System do host.
    </p>
    @for (group of groups; track group.label) {
      <h3 class="mkbd-h">{{ group.label }}</h3>
      <div class="mkbd-grid">
        @for (def of group.tokens; track def.token) {
          <div class="mkbd-token" [class.mkbd-token-changed]="isChanged(def)">
            @if (def.kind === 'color') {
              <label class="mkbd-color">
                <input
                  type="color"
                  [ngModel]="valueOf(def)"
                  (ngModelChange)="store.setToken(def.token, $event)"
                  [attr.aria-label]="def.label"
                />
                <span>
                  <strong>{{ def.label }}</strong>
                  <code>{{ def.token }}</code>
                </span>
              </label>
            } @else {
              <mat-form-field appearance="outline" class="mkbd-field">
                <mat-label>{{ def.label }}</mat-label>
                <input
                  matInput
                  [ngModel]="valueOf(def)"
                  (ngModelChange)="store.setToken(def.token, $event)"
                  [placeholder]="def.default"
                />
                <mat-hint><code>{{ def.token }}</code></mat-hint>
              </mat-form-field>
            }
            @if (isChanged(def)) {
              <button matIconButton type="button" (click)="store.setToken(def.token, '')" [attr.aria-label]="'Restaurar ' + def.label">↺</button>
            }
          </div>
        }
      </div>
    }
    <div class="mkbd-actions">
      <button matButton type="button" (click)="store.resetTheme()" [disabled]="!changedCount()">
        Restaurar todos os defaults
      </button>
      <span class="mkbd-hint">{{ changedCount() }} token(s) alterado(s)</span>
    </div>
  `,
  styles: `
    :host { display: block; }
    .mkbd-h { margin: 18px 0 8px; font-size: 13px; font-weight: 600; }
    .mkbd-hint { font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); margin: 0; }
    .mkbd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px 14px; }
    .mkbd-token { display: flex; align-items: center; gap: 6px; border-radius: 8px; padding: 2px 6px; }
    .mkbd-token-changed { background: color-mix(in srgb, var(--mkb-accent, #5e35b1) 8%, transparent); }
    .mkbd-field { width: 100%; }
    .mkbd-color { display: flex; align-items: center; gap: 10px; cursor: pointer; padding: 4px 0; }
    .mkbd-color input { width: 34px; height: 28px; border: none; background: none; padding: 0; cursor: pointer; }
    .mkbd-color span { display: flex; flex-direction: column; font-size: 12px; }
    .mkbd-color code, .mkbd-field code { font-size: 10.5px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-actions { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
  `,
})
export class MkbThemeEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly groups = TOKEN_GROUPS;

  protected valueOf(def: TokenDef): string {
    return this.store.theme()[def.token] ?? def.default;
  }

  protected isChanged(def: TokenDef): boolean {
    return def.token in this.store.theme();
  }

  protected changedCount(): number {
    return Object.keys(this.store.theme()).length;
  }
}
