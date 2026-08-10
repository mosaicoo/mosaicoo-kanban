# 04 — Designer do Board (`@mosaicoo/kanban/designer`)

> Documento VIVO. Criado em 2026-07-21 junto com a implementação do Designer.

## 1. O que é

Tela de **design visual do BoardConfig**: criação/edição de colunas e lanes,
regras, ordenação, estrutura do cartão (blocos) e seus itens internos, dados de
exemplo e tema (tokens `--mkb-*`) — com **preview ao vivo** e
**import/export no formato que o kanban consome em runtime**.

É a materialização da decisão de docs/01 §4: domínio é **DADO**. O host edita
a config numa tela (esta) e persiste onde quiser; o board monta dinamicamente.

## 2. Isolamento (decisão estrutural)

O Designer é um **entry point separado e opt-in**: `@mosaicoo/kanban/designer`.

- Quem só usa o board (`ui`/`core`/`adapters`) **não paga nada** — nem
  `@angular/material`, nem `@angular/forms`.
- Os dois são `peerDependencies` **opcionais** (`peerDependenciesMeta`): só
  quem importa o designer precisa tê-los instalados.
- Dependência interna: `designer → ui → core`. Nunca o contrário.

## 3. Anatomia

| Arquivo | Papel |
|---|---|
| `mos-kanban-designer.ts` | Shell: toolbar (validação, import/export), abas Pipeline · Cartão · Dados · Tema · JSON, preview ao vivo |
| `designer-store.ts` | Estado (`@Injectable` **por componente**): config canônica + tema, validação contínua, preview last-good, import/export, rascunho localStorage |
| `design-meta.ts` | **Tabelas que GERAM a tela**: `TOKEN_GROUPS` (tokens de tema), `BLOCK_FIELDS` (campos editáveis por tipo de bloco), `BLOCK_TYPE_LABELS` |
| `designer.css` | Camada visual do DS (tokens + primitivos), compartilhada por todos os componentes da tela |
| `icon.ts` | Ícones em SVG inline (`<mkb-icon name="…">`) — sem dependência de fonte |
| `pipeline-editor.ts` | Eixos (estático/derivado, grupos, WIP, travado, reorderable, sortGroups), transições, regras nomeadas, sort, readOnly |
| `card-editor.ts` | Árvore de blocos (nesting de `row`) + painel de propriedades **gerado** de `BLOCK_FIELDS` |
| `data-editor.ts` | Itens de exemplo (campos livres com coerção de tipo, entries por bloco `items`), filtros iniciais |
| `theme-editor.ts` | Tokens por grupo (espaçamento/cores/forma); só o alterado conta |

Regra de manutenção: **campo novo em bloco → entra em `BLOCK_FIELDS`; token
novo → entra em `TOKEN_GROUPS`**. Nenhum formulário é escrito à mão por tipo.

## 4. Estado e preview (leis)

- Toda mutação passa por `DesignerStore.update()`: clone → muta → publica
  (imutável, OnPush-friendly).
- `validateConfig` roda em cada mudança (computed). Config **inválida não
  derruba o preview**: ele mantém a última config boa e os erros (com path)
  aparecem listados ao lado.
- Eixos são mantidos na **forma canônica de edição** (objeto com `groups` de
  `KanbanGroupDef`); o açúcar de array é normalizado no load/import.
- O preview é um `createBoard` real (mesma validação, mesmas regras do
  runtime) e recebe o `registry` do host — `icon:*`/`rule:*`/`format:*`
  resolvem de verdade na tela.

## 5. Formatos de import/export

| Formato | Conteúdo | Uso |
|---|---|---|
| `board-config.json` | `BoardConfig` puro | O que o runtime consome (`createBoard`/`loadBoard`) |
| `board-design.json` | `{ version: 1, config, theme? }` | Round-trip completo do designer |
| `kanban-theme.css` | `:root { --mkb-*: … }` só com tokens alterados | Folha de tema para o host |

Há **um só importador** para os dois JSONs — ele detecta o formato pelo campo
`config`. A diferença está no tema:

- **design file** descreve o design INTEIRO: aplica `theme`, e a **ausência de
  `theme` significa tema no padrão** (zera os tokens em edição);
- **BoardConfig puro** só traz estrutura: **preserva** o tema em edição.

O `kanban-theme.css` é de mão única (folha para o host publicar); quem quer o
tema de volta no designer reimporta o design file.

Import inválido devolve os erros de `validateConfig` e **não toca** no design
atual. Na aba JSON, um "Aplicar" bem-sucedido ressincroniza o textarea com a
config canônica — o `[value]` sozinho não reescreve o que o usuário digitou.

Rascunho automático: cada mudança válida salva em `localStorage`
(`storageKey`, default `mkb-designer-draft`; `''` desliga).

## 6. API pública

```ts
import { MosKanbanDesigner } from '@mosaicoo/kanban/designer';
```

```html
<mos-kanban-designer
  [config]="configInicial"     <!-- senão: rascunho salvo → default -->
  [theme]="temaInicial"        <!-- tokens alterados -->
  [registry]="registryDoHost"  <!-- icon:/rule:/format: no preview -->
  storageKey="meu-rascunho"
  (configChange)="persistir($event)"  <!-- cada mudança VÁLIDA -->
  (themeChange)="persistirTema($event)"
/>
```

Também exportados: `DesignerStore` (para telas custom), `TOKEN_GROUPS`,
`BLOCK_FIELDS`, `BLOCK_TYPE_LABELS` e os types `KanbanDesignFile`/
`KanbanDesignTheme` — o host pode construir a própria UI sobre as mesmas
tabelas.

## 7. Visual — Mosaicoo Design System

A tela segue o **DS do ecossistema** (`mosaicoo-front-end/docs-reviews/design`):
"A. Fundação" (tokens), "B. Componentes" §16 (linha de lista editável) e a
tela **13a** dos Layouts, que é a referência viva do Kanban Designer.

**Cadeia de tokens (`designer.css`).** Cada token do designer aponta primeiro
para o token do DS do host e só cai no literal fora da plataforma:

```css
--mkbd-primary: var(--color-primary, #5e35b1);
--mkbd-surface: var(--color-surface, #f4f5f7);
```

Embarcado no mosaicoo-front-end a tela herda o tema do host sem configuração;
standalone, usa os defaults do próprio DS. É a mesma filosofia dos `--mkb-*`
do runtime — e os dois não se misturam: **o board do preview continua
governado pelos `--mkb-*`**, então o runtime não mudou nada.

**Primitivos** (todos em `designer.css`): botões outline/tonal/texto/perigo,
botão de ícone ghost 30px, "adicionar" tracejado, chips de estado, campo
outline com label flutuante (40px, raio 8px), campo opcional tracejado (WIP),
checkbox, switch, swatch de cor, cabeçalho de seção (overline mono +
contador), linha de lista editável e card de recurso.

**Decisões:**

- **Ícones em SVG inline** (`icon.ts`). O DS usa Material Symbols Rounded e o
  `mosaicoo-ui` carrega a fonte, mas a lib não pode depender disso: sem a
  fonte, a ligadura vira texto cru na tela. A marcação é estática (`@switch`,
  não `[innerHTML]` — o sanitizador do Angular descarta elementos SVG).
- **Controles pelo DS, não pelo Material.** Os campos do DS são compactos
  (38–40px) e o Material só chega lá brigando com densidade e tokens internos.
  Campos, selects, checkbox e switch seguem o DS direto; o Material fica onde
  agrega de verdade: **tabs** e o **menu do Exportar** (overlay + a11y).
- **Tabs alinhadas por seletor**, não por token: os nomes `--mat-tab-*` variam
  entre versões (chutá-los deixou o indicador no violeta default do Material);
  as classes MDC são o contrato estável.
- **Exportar virou menu único** agrupando config/design/CSS, como na 13a.
- Roxo **só em ação e seleção** — a regra de cor da tela 13a.

**Tema escuro.** O DS troca o tema por **um seletor raiz único**
(`[data-theme="dark"]` no `<html>`). Embarcado, os `--color-*` do host já
respondem sozinhos; para o uso standalone, `designer.css` tem um bloco
`:host-context([data-theme='dark'])` repetindo os valores da Fundação (dark).

O preview **não** força dark: ele mostra o board com os `--mkb-*` **do host**,
então diz a verdade sobre o resultado final. Quem tematiza o board é o host —
o playground demonstra isso mapeando `--color-*` e `--mkb-*` em
`[data-theme='dark']` (`projects/playground/src/styles.scss`).

## 8. Arraste, combobox e a armadilha do CDK

- **Reordenar por arraste** (CDK) nas colunas/lanes e nos blocos do cartão,
  além das setas ↑↓. Listas **autônomas**, sem `cdkDropListGroup` — conectar
  ancestral com descendente foi o que quebrou o DnD do board no spike D0.
- **ARMADILHA:** as queries e a injeção do CDK seguem a posição de
  **declaração**, não a do DOM. Uma linha renderizada por
  `*ngTemplateOutlet` declarado fora do `cdkDropList` **não é registrada**
  pela lista (o arraste simplesmente não faz nada). Por isso `cdkDrag` e a
  alça ficam no mesmo template do `cdkDropList`; só o *corpo* da linha
  continua fatorado em `ng-template`.
- **Listas longas não crescem: rolam e filtram.** O painel corta em **~7,5
  itens** (285px com itens de 38px) — o meio item visível é o sinal de que há
  mais, mesma convenção do Material (que corta em 5,5 itens de 48px). Acima de
  **10 opções** o painel ganha **busca** no topo (fixa, com foco automático,
  contador "n/N", filtro sem acento e sem caixa, estado vazio). Abaixo disso a
  varredura visual é mais rápida que digitar, e a busca só atrapalharia.
- **Nenhum `<select>` nativo na tela.** O popup do `<select>` é renderizado
  pelo SISTEMA e não aceita estilo: dentro do DS ele destoa por completo.
  Todo select virou `<mkb-combo>` (`combo.ts`) — gatilho no padrão de campo +
  painel de menu do §11 (superfície card, itens de 38px, selecionado em
  `primary-container`). Serve seleção única e múltipla.
- **O painel do menu exige regra GLOBAL.** O overlay do CDK é irmão do app no
  `<body>`, fora do componente: o estilo mora no shell com `::ng-deep` sem
  `:host`, e o tema escuro vem do seletor raiz do DS (não do `:host-context`).
- **`role` do `mat-menu-item` é INPUT, não atributo.** `[attr.role]` é
  sobrescrito pelo host binding da diretiva; use `[role]="…"`.
- **Opções de combobox precisam de referência estável** (`computed`/constante
  /`WeakMap`): recriar o array a cada ciclo reintroduz o problema que travava
  a tela.
- **Multi-seleção é combobox**, não `<select multiple>`. Além de destoar do
  DS, o `<select multiple>` recebia em `[ngModel]` um **array novo a cada
  ciclo** (`to ?? []`), realimentando a detecção de mudanças até **travar a
  tela** ao criar uma regra de transição. O estado agora são booleanos por
  item (`menuitemcheckbox`). Regra geral: **nunca ligar `[ngModel]` a uma
  expressão que aloca objeto/array** — todos os demais bindings da tela
  devolvem primitivos.

## 8. Testes

- `designer-store.spec.ts` — estado puro: imutabilidade, last-good, canônica,
  import/export/tema/rascunho (11 testes).
- `mos-kanban-designer.spec.ts` — smoke TestBed: render + input→preview +
  `configChange` (2 testes; total da lib: 160 unitários).
- `e2e/designer.spec.ts` — Playwright (8 testes): arraste de coluna e de bloco,
  criar regra sem travar + combobox, lista longa rola + busca, edição→preview
  ao vivo, JSON inválido rejeitado sem derrubar, design file sem tema zera os
  tokens, token de tema aplicado + Exportar CSS.
- Guard-rails atualizados: `api-surface.spec.ts` (5 exports runtime) e
  `health-gate.mjs` (exige o export `./designer` no pacote).

Suíte completa hoje: **160 unitários + 29 E2E**.

## 9. Pendências conhecidas

- `map` (tag/badge) e `filters` editam como JSON bruto com validação de parse —
  um editor estruturado é evolução, não requisito.
- Download de arquivo usa anchor + Blob; em ambientes sem DOM de download
  (webview restrita) o host pode usar `DesignerStore.export*()` direto.
