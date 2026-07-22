import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';

import { MkbIcon } from './icon';

export interface MkbComboOption {
  value: string;
  label: string;
}

/**
 * Combobox do Designer — gatilho no padrão de campo do DS + painel de menu
 * (§11 dos Componentes: superfície card, itens navitem, selecionado em
 * primary-container).
 *
 * Existe porque `<select>` nativo abre uma lista renderizada pelo SISTEMA,
 * que não aceita estilo: dentro do DS ela destoa por completo. Serve tanto
 * seleção única quanto múltipla; no múltiplo o painel não fecha a cada
 * escolha e o estado é booleano por item (nada de array em [ngModel], que
 * realimentava a detecção de mudanças).
 */
@Component({
  selector: 'mkb-combo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatMenuModule, MkbIcon],
  styleUrl: './designer.css',
  template: `
    <div class="mkbd-field mkbd-field-combo" [class.mkbd-combo-open]="open()">
      <span class="mkbd-label">{{ label() }}</span>
      <button
        type="button"
        class="mkbd-combo-btn"
        [matMenuTriggerFor]="menu"
        (menuOpened)="open.set(true)"
        (menuClosed)="open.set(false)"
        [attr.aria-label]="label()"
      >
        <span class="mkbd-combo-value" [class.mkbd-combo-empty]="!summary()">
          {{ summary() || placeholder() }}
        </span>
        <mkb-icon name="expand" class="mkbd-combo-caret" />
      </button>
    </div>

    <mat-menu #menu="matMenu" class="mkbd-menu">
      @for (opt of options(); track opt.value) {
        <button
          mat-menu-item
          type="button"
          [role]="multiple() ? 'menuitemcheckbox' : 'menuitemradio'"
          [attr.aria-checked]="isSelected(opt.value)"
          [class.mkbd-menu-item-active]="isSelected(opt.value)"
          (click)="pick(opt.value, $event)"
        >
          @if (multiple()) {
            <span
              class="mkbd-menu-check"
              [class.mkbd-menu-check-on]="isSelected(opt.value)"
              aria-hidden="true"
            ></span>
          }
          {{ opt.label }}
        </button>
      }
    </mat-menu>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    :host .mkbd-field { width: 100%; }
  `,
})
export class MkbCombo {
  readonly label = input.required<string>();
  readonly options = input.required<MkbComboOption[]>();
  /** Valor único (string) ou lista de valores quando `multiple`. */
  readonly value = input<string | readonly string[] | null>(null);
  readonly multiple = input(false);
  /** Texto exibido quando nada está selecionado. */
  readonly placeholder = input('');

  readonly valueChange = output<string>();
  readonly valuesChange = output<string[]>();

  protected readonly open = signal(false);

  private readonly selected = computed<string[]>(() => {
    const v = this.value();
    if (v == null || v === '') return [];
    return typeof v === 'string' ? [v] : [...v];
  });

  protected isSelected(value: string): boolean {
    return this.selected().includes(value);
  }

  /** Resumo no gatilho: rótulo da opção, lista curta ou contagem. */
  protected summary(): string {
    const selected = this.selected();
    if (!selected.length) return '';
    const labels = selected.map(
      (v) => this.options().find((o) => o.value === v)?.label ?? v,
    );
    if (!this.multiple()) return labels[0] ?? '';
    return labels.length <= 2 ? labels.join(', ') : `${labels.length} selecionados`;
  }

  protected pick(value: string, event: Event): void {
    if (!this.multiple()) {
      this.valueChange.emit(value);
      return;
    }
    // múltiplo: mantém o painel aberto para várias escolhas seguidas
    event.stopPropagation();
    const current = this.selected();
    this.valuesChange.emit(
      current.includes(value) ? current.filter((v) => v !== value) : [...current, value],
    );
  }
}
