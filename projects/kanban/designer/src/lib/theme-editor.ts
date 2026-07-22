import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TOKEN_GROUPS, TokenDef } from './design-meta';
import { DesignerStore } from './designer-store';
import { MkbIcon } from './icon';

/**
 * Editor de TEMA: personaliza os tokens --mkb-* (espaçamento, cores, forma).
 * Só os tokens ALTERADOS entram na exportação (design JSON / CSS) — o resto
 * continua herdando os defaults de kanban-tokens.css e do DS do host.
 */
@Component({
  selector: 'mkb-theme-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MkbIcon],
  styleUrl: './designer.css',
  template: `
    <p class="mkbd-hint">
      Só o que você ALTERAR entra na exportação; o resto herda o default do
      pacote e os tokens do Design System do host.
    </p>

    @for (group of groups; track group.label) {
      <div class="mkbd-section">
        <span class="mkbd-overline">{{ group.label }}</span>
        @if (changedIn(group.label); as n) {
          <span class="mkbd-count">{{ n }}</span>
        }
      </div>

      <div class="mkbd-tokens">
        @for (def of group.tokens; track def.token) {
          <div class="mkbd-token" [class.mkbd-token-changed]="isChanged(def)">
            @if (def.kind === 'color') {
              <label class="mkbd-swatch">
                <input
                  type="color"
                  [ngModel]="valueOf(def)"
                  (ngModelChange)="store.setToken(def.token, $event)"
                  [attr.aria-label]="def.label"
                />
                <span [style.background]="valueOf(def)"></span>
              </label>
              <span class="mkbd-token-text">
                <span class="mkbd-token-label">{{ def.label }}</span>
                <code>{{ def.token }}</code>
              </span>
            } @else {
              <label class="mkbd-field mkbd-field-grow">
                <span class="mkbd-label">{{ def.label }}</span>
                <input
                  [ngModel]="valueOf(def)"
                  (ngModelChange)="store.setToken(def.token, $event)"
                  [placeholder]="def.default"
                />
              </label>
              <code class="mkbd-token-code">{{ def.token }}</code>
            }

            <button
              class="mkbd-icon-btn"
              type="button"
              (click)="store.setToken(def.token, '')"
              [disabled]="!isChanged(def)"
              [attr.aria-label]="'Restaurar ' + def.label"
            >
              <mkb-icon name="reset" />
            </button>
          </div>
        }
      </div>
    }

    <div class="mkbd-theme-actions">
      <button class="mkbd-btn mkbd-btn-outline" type="button" (click)="store.resetTheme()" [disabled]="!changedCount()">
        <mkb-icon name="reset" />
        Restaurar todos os defaults
      </button>
      <span class="mkbd-hint mkbd-theme-count">{{ changedCount() }} token(s) alterado(s)</span>
    </div>
  `,
  styles: `
    :host { display: block; }
    .mkbd-tokens {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 14px 16px;
    }
    .mkbd-token {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border: 1px solid transparent;
      border-radius: var(--mkbd-radius-md);
      min-width: 0;
    }
    .mkbd-token-changed {
      border-color: var(--mkbd-primary-outline);
      background: var(--mkbd-primary-soft);
    }
    .mkbd-token-text { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
    .mkbd-token-label { font-size: 12.5px; }
    .mkbd-token code, .mkbd-token-code {
      font: 500 10px var(--mkbd-font-mono);
      color: var(--mkbd-muted-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .mkbd-token-code { width: 92px; flex: none; }
    .mkbd-token > .mkbd-icon-btn { margin-left: auto; }
    .mkbd-theme-actions { display: flex; align-items: center; gap: 12px; margin-top: 20px; }
    .mkbd-theme-count { margin: 0; }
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

  /** Quantos tokens do grupo estão alterados (0 = não mostra contador). */
  protected changedIn(label: string): number {
    const group = this.groups.find((g) => g.label === label);
    return group?.tokens.filter((t) => this.isChanged(t)).length ?? 0;
  }

  protected changedCount(): number {
    return Object.keys(this.store.theme()).length;
  }
}
