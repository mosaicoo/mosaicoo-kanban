import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Ícones do Designer em SVG INLINE.
 *
 * O DS do Mosaicoo usa Material Symbols Rounded, mas a lib não pode depender
 * de uma fonte carregada pelo host: se ela faltar, a ligadura vira texto cru
 * ("drag_indicator") na tela. Aqui o traço segue a mesma linguagem (grade 24,
 * stroke 1.8, pontas arredondadas) sem exigir nada de quem consome.
 *
 * A marcação é ESTÁTICA (@switch, não [innerHTML]): o sanitizador de HTML do
 * Angular descarta elementos SVG, então binding de markup renderizaria vazio.
 */
export type MkbIconName =
  | 'drag'
  | 'up'
  | 'down'
  | 'close'
  | 'add'
  | 'upload'
  | 'download'
  | 'expand'
  | 'trash'
  | 'check-circle'
  | 'alert-circle'
  | 'eye'
  | 'rows'
  | 'reset';

@Component({
  selector: 'mkb-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @switch (name()) {
        @case ('drag') {
          <circle cx="9" cy="5" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="15" cy="5" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="9" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="9" cy="19" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="15" cy="19" r="1.6" fill="currentColor" stroke="none" />
        }
        @case ('up') {
          <path d="M6 14.5 12 8.5l6 6" />
        }
        @case ('down') {
          <path d="M6 9.5 12 15.5l6-6" />
        }
        @case ('close') {
          <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
        }
        @case ('add') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('upload') {
          <path d="M12 15.5V4M8 7.5 12 3.5l4 4" />
          <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        }
        @case ('download') {
          <path d="M12 3.5V15M8 11l4 4 4-4" />
          <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        }
        @case ('expand') {
          <path d="M7 10l5 5 5-5" />
        }
        @case ('trash') {
          <path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13" />
        }
        @case ('check-circle') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M8.5 12.2l2.6 2.6 4.6-5.2" />
        }
        @case ('alert-circle') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.6v5" />
          <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
        }
        @case ('eye') {
          <path d="M2.5 12S6 6.2 12 6.2 21.5 12 21.5 12 18 17.8 12 17.8 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        }
        @case ('rows') {
          <rect x="3.2" y="4.5" width="17.6" height="15" rx="2.4" />
          <path d="M3.2 9.5h17.6M3.2 14.5h17.6" />
        }
        @case ('reset') {
          <path d="M4 11a8 8 0 1 0 2.6-5.3" />
          <path d="M3.6 4.2v4.6h4.6" />
        }
      }
    </svg>
  `,
  styles: `
    :host { display: inline-flex; width: 1.25em; height: 1.25em; flex: none; }
    svg { width: 100%; height: 100%; display: block; }
  `,
})
export class MkbIcon {
  readonly name = input.required<MkbIconName>();
}
