import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';

import { MkbIcon } from './icon';

export interface MkbComboOption {
  value: string;
  label: string;
}

/** Comparação tolerante: sem caixa e sem acento (ex.: "icone" acha "Ícone"). */
function normalize(text: string): string {
  return text
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Combobox do Designer — gatilho no padrão de campo do DS + painel de menu
 * (superfície card, itens navitem, selecionado em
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
        (menuOpened)="onOpen()"
        (menuClosed)="onClose()"
        [attr.aria-label]="label()"
      >
        <span class="mkbd-combo-value" [class.mkbd-combo-empty]="!summary()">
          {{ summary() || placeholder() }}
        </span>
        <mkb-icon name="expand" class="mkbd-combo-caret" />
      </button>
    </div>

    <mat-menu #menu="matMenu" class="mkbd-menu">
      @if (searchable()) {
        <!-- O clique só impede o menu de fechar; o campo interno é o controle focável. -->
        <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
        <div class="mkbd-menu-search" (click)="$event.stopPropagation()">
          <input
            #search
            type="text"
            [value]="filter()"
            (input)="filter.set($any($event.target).value)"
            (keydown)="onSearchKeydown($event)"
            [attr.aria-label]="'Filtrar ' + label()"
            [placeholder]="'Filtrar ' + options().length + ' opções…'"
          />
          @if (filter()) {
            <span class="mkbd-menu-count">{{ visible().length }}/{{ options().length }}</span>
          }
        </div>
      }

      @for (opt of visible(); track opt.value) {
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
      } @empty {
        <p class="mkbd-menu-empty">Nenhuma opção corresponde a “{{ filter() }}”.</p>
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

  /** Acima deste número a varredura visual perde para a digitação: o painel
   * ganha campo de filtro (convenção de ~10 itens). */
  private static readonly SEARCH_THRESHOLD = 10;

  protected readonly open = signal(false);
  protected readonly filter = signal('');
  protected readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  protected readonly searchable = computed(
    () => this.options().length > MkbCombo.SEARCH_THRESHOLD,
  );

  /** Opções após o filtro — sem acento e sem caixa, como se espera em pt-BR. */
  protected readonly visible = computed<MkbComboOption[]>(() => {
    const query = normalize(this.filter());
    if (!query) return this.options();
    return this.options().filter((o) => normalize(o.label).includes(query));
  });

  protected onOpen(): void {
    this.open.set(true);
    // o menu foca o primeiro item; com filtro, o cursor deve ir para a busca
    if (this.searchable()) {
      setTimeout(() => this.search()?.nativeElement.focus());
    }
  }

  protected onClose(): void {
    this.open.set(false);
    this.filter.set('');
  }

  /** Deixa passar o que o MENU precisa tratar (fechar, navegar, escolher) e
   * segura o resto, senão o typeahead do Material rouba a digitação. */
  protected onSearchKeydown(event: KeyboardEvent): void {
    const passthrough =
      event.key === 'Escape' ||
      event.key === 'Enter' ||
      event.key === 'Tab' ||
      event.key.startsWith('Arrow');
    if (!passthrough) event.stopPropagation();
  }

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
