# mosaicoo-kanban — Análise e Arquitetura do Produto

> Documento vivo. Versão inicial: 2026-07-20 (análise pré-implementação).
> Fonte da verdade consultada: código do `mosaicoo-front-end` (Angular 21.2),
> `mosaicoo-plugins/plugin-business-v21` (Module Federation AOT) e o modelo de
> produto do SVGEngine (`@mosaicoo/svg-engine`).

## Regra central

O produto funciona de forma simples como um Kanban profissional, mas possui
arquitetura flexível o suficiente para representar outros modelos visuais
baseados em etapas, linhas, colunas e agrupamentos (lineup portuário, pipeline
imobiliário), **sem regras desses negócios no núcleo**.

---

## 0. Diagnóstico do ecossistema (fonte da verdade)

| Ativo | Estado verificado | Implicação |
|---|---|---|
| `@mosaicoo/material` | v0.0.1, **não publicada no npm**; peerDeps declaram Angular `^17` (workspace real: 21.2); mistura DS `mos-*` (35+ átomos) com editor GrapesJS (17 plugins como peerDeps), timeline e web-custom | Dependência direta é inviável hoje: acoplaria o produto a um pacote não publicado, com metadados desatualizados e bagagem transitiva enorme |
| `@mosaicoo/template` | v0.0.1, **não publicada**; organismos de aplicação (topbar, sidenav, inspector, Form.io, ECharts) com peers pesados (`echarts`, `ngx-echarts`, `@katoid/angular-grid-layout`) | Mesma conclusão; é camada de composição do app, não fundação de produto |
| Design tokens do DS | `projects/mosaicoo/material/src/lib/theme/_tokens.scss` — custom properties CSS genéricas (`--brand-*`, `--color-*`, `--type-*`, `--radius-*`, `--dur-*`, `--focus-ring`), temas claro/escuro por `[data-theme]` | **Este é o contrato de integração visual correto**: tokens são CSS puro, não exigem dependência de código |
| Module Federation | `plugin-business-v21`: remote Angular 21 AOT, webpack config com `scriptType` clássico + `shared` singleton (`@angular/*`, rxjs), deploy para `assets/plugins/` do host | Receituário maduro e replicável para um `plugin-kanban-v21` |
| npm scope `@mosaicoo` | Só `@mosaicoo/svg-engine` (0.2.0) publicado; pipeline com Trusted Publishing OIDC, standard-version, guard-rail de API, gate de saúde em runtime | O kanban seria o 2º pacote; **reusar o pipeline inteiro e as lições aprendidas** |

---

## 1. Arquitetura recomendada

**Workspace Angular 22 com uma library publicável (`@mosaicoo/kanban`) de
núcleo headless em TypeScript puro + camada visual Angular, organizada em
secondary entry points, mais um app playground.** O remote de Module
Federation **não** mora neste repo (ver §8).

Alternativas comparadas:

| Opção | Prós | Contras | Veredito |
|---|---|---|---|
| A. Lib Angular monolítica (core + UI juntos) | Simples de começar | Core inseparável da UI; impossível headless; reuso limitado | ✗ |
| B. **Core TS puro (headless) + UI Angular no mesmo pacote, entry points separados** | Core testável sem DOM, reutilizável até fora de Angular; um só versionamento; modelo já provado no SVGEngine (9 entry points) | Exige disciplina de fronteira (guard-rail de API resolve) | ✅ **recomendada** |
| C. Multi-pacote (core, ui, adapters em pacotes npm distintos) | Máximo desacoplamento | Overhead de release/compat matrix para um produto que nasce agora; prematuro | ✗ (pode evoluir para isso depois de 1.0) |

## 2. Separação em camadas (entry points do pacote)

```
@mosaicoo/kanban            (re-exporta o caminho comum: core + ui)
@mosaicoo/kanban/core       CORE HEADLESS — TypeScript puro, ZERO dependências
│                           modelos, estado, comandos, regras de movimentação,
│                           agrupamento, ordenação, filtros, eventos, undo/redo,
│                           pontos de extensão
@mosaicoo/kanban/ui         CAMADA VISUAL — Angular standalone components
│                           board, colunas, swimlanes, cartões, drag-and-drop,
│                           indicadores, estados visuais, a11y, responsividade
@mosaicoo/kanban/adapters   INTEGRAÇÕES — contratos de persistência/tempo real
│                           + adapters de referência (memory, localStorage, REST)
@mosaicoo/kanban/designer   DESIGNER OPT-IN — tela visual de edição do BoardConfig
                            (Angular Material); peers material/forms só aqui (doc 04)
projects/playground         APP DEMO — exemplos básicos→avançados, um caso por
                            domínio, documentação interativa (modelo playground
                            do SVGEngine, embedável via ?embed=1)
```

- **Domínios são DADOS, não código**: kanban clássico, lineup portuário e
  pipeline imobiliário existem como **templates JSON de `BoardConfig`**
  (exemplos no playground/docs e sementes para a tela de configuração do
  host), não como entry point do pacote. Ver §4.

- O **core é headless**: não importa Angular, DOM ou RxJS. Estado imutável com
  store próprio minimalista (padrão observer/emitter, ~zero custo). Isso é o
  que garante "usar em outros sistemas" de verdade — inclusive um wrapper React
  no futuro sem tocar no núcleo.
- A **UI consome só a API pública do core** (mesma disciplina projeção/write-back
  do SVGEngine). Nada de regra de negócio ou de domínio em componente.

## 3. Colunas, swimlanes e agrupamentos dinâmicos

Modelo de **eixos derivados de campos** (não uma grade fixa):

- O board tem dois eixos: **colunas** (obrigatório) e **lanes** (opcional).
- Cada eixo é ou **estático** (lista declarada: "A Fazer/Fazendo/Feito") ou
  **derivado** (agrupamento dinâmico por um campo do item: `groupBy: 'terminal'`),
  com ordenação de grupos configurável e grupos vazios visíveis ou não.
- O cartão pertence a uma célula (coluna × lane) **em função dos valores dos
  seus campos**. Mover um cartão = comando `moveItem` que propõe novos valores
  de campo + posição, passa pelas regras de transição e só então é aplicado.
- Isso cobre os três domínios sem código específico: Kanban (coluna = campo
  `status`), portuário (coluna = período/fila, lane = terminal/berço),
  imobiliário (coluna = etapa do pipeline).

## 4. Modelo de configuração (progressivo)

Nível 1 — Kanban simples em ~10 linhas:

```ts
const board = createBoard({
  columns: [{ id: 'todo', title: 'A Fazer' }, { id: 'doing', title: 'Fazendo' }, { id: 'done', title: 'Feito' }],
  items: [{ id: '1', title: 'Primeira tarefa', column: 'todo' }],
});
```

Nível 2 — recursos ligados por opção: `lanes`, `groupBy`, `sort`, `filters`,
`wipLimits`, `card: { fields, appearance, actions }`, `rules: { transitions,
validate, locked }`, `selection`, `contextMenu`, `readOnly`.

Nível 3 — extensão por injeção: `adapter` (persistência/tempo real), `host`
(permissões/locale), `plugins` (comandos e renderers custom).

Princípio: **defaults sensatos em tudo**; nenhuma opção obrigatória além de
`columns`/`items` (ou `adapter`).

**Propriedade arquitetural central: o `BoardConfig` é 100% serializável
(JSON).** É isso que habilita o modelo SaaS do Mosaicoo — uma **tela de
configuração no host** edita nomes, ícones, colunas, lanes, agrupamentos,
limites, aparência etc. por instância, persiste no banco e a lib apenas
renderiza a config. O que for código (validação custom, renderer de cartão,
regra de transição programática) entra por **registro nomeado**: o host
registra a função uma vez (`registry.register('rule:berco-livre', fn)`) e a
config referencia pelo nome (`"rules": { "transitions": ["rule:berco-livre"] }`).
Nada na config carrega função inline — config viaja por rede/banco sem perda.

Os **domínios** decorrem disso de graça: são templates JSON prontos (sementes),
editáveis na tela de configuração do host — nenhum preset em código, nenhum
deploy para mudar um rótulo ou ícone. Uma UI genérica de configuração de board
pode virar entry point opcional futuro (`/config-ui`), mas na v1 cada host faz
a sua (a lib fornece o schema JSON + validação da config pelo core).

### 4.1 Cartão declarativo (F5.5) — blocos composicionais

O cartão é uma **lista ordenada de blocos tipados** (`config.card.blocks`),
serializável como o resto. O modelo é **composicional, não fixo**: qualquer
tipo repete quantas vezes quiser, em qualquer posição (três `date` apontando
campos diferentes, dois `text`, etc.). Nenhum campo do item é especial — até o
título é um bloco `text` sobre o campo que o host escolher.

Tipos de bloco (vocabulário fixo da lib — **18**, em `KANBAN_BLOCK_TYPES`; o
USO é livre): `text` (variantes title/subtitle/body/caption/highlight +
`format` do registry), `number` (decimal/currency/percent via Intl),
`date`/`time`/`datetime` (com `relative`), `image`, `tag`, `badge` (com `map`
valor→estilo), `icon`, `avatar`, `facts`, `items` (itens internos do cartão —
checklist/ações configuráveis; ver docs/02 §7), `alert`, `progress`,
`divider`, `actions` (dispara o mesmo `(itemAction)`), `row` (compõe na
horizontal, recursivo) e `custom` (renderer do registry).

**Estilo é CSS externo, não config** (decisão registrada nesta fase): cada
bloco carrega só o atributo `class` (string ou lista, combinável) e recebe
classes-base estáveis — `mkb-block`, `mkb-block-<tipo>`, `mkb-variant-<v>`,
`mkb-tone-<t>` — que são o **contrato de estilo** (parte da API pública, sob o
guard-rail). Três camadas: tokens `--mkb-*` (tema) → classes-base (esqueleto do
bloco) → classes do host (ajuste fino/layout). `tone` é a exceção que fica na
config, por carregar **significado** (a11y/semântica), não só aparência.
⚠️ Encapsulamento emulado: as classes do host precisam viver em **estilo
global**, não num `.scss` escopado de componente.

**Formatadores e ícones via registry**: built-ins de número/data por Intl
(locale do `KanbanHostContext`); casos especiais via `format:<nome>`. Ícones
são nomes na config resolvidos em `icon:<nome>` no registry (o host registra o
SVG/emoji em código — a config nunca carrega markup, então não há vetor de
injeção; markup host-confiável recebe bypass do sanitizer).

Precedência de renderização do cartão: `<ng-template mosKanbanCard>` (escape
hatch de código) → `config.card` (declarativo) → cartão default (título/id).

**Cor por coluna**: `group.meta.color` (o core já transporta `meta` opaco) é
lido pela UI para tingir o cabeçalho — cabeçalhos coloridos por domínio sem a
lib interpretar `meta` além disso.

### 4.2 Reordenação de colunas e lanes (F5.5)

A ordem dos grupos ESTÁTICOS vive no `BoardState` (`columnOrder`/`laneOrder`),
mutável pelo comando `moveGroup { axis, groupId, index }` — com undo/redo,
eventos `before/after:group-move` (cancelável) e o mesmo `CommandResult`.
Só eixo estático, opt-in por `reorderable: true` (default **false**), sem
`sortGroups` (a UI e o comando recusam com `not-reorderable` fora disso).
Eixo derivado segue os dados. `applyRemote`/adapters propagam a nova ordem
(`KanbanChange` ganhou `move-group`; o LocalStorage grava a ordem na config).

Na UI, o reorder é por **arraste (CDK)** nos cabeçalhos + **teclado**
(Ctrl+←/→ colunas, Ctrl+↑/↓ lanes, com foco preservado e anúncio no aria-live).
⚠️ **Correção de arquitetura (spike D0 — docs/02 §14):** a versão inicial da
F5.5 usava arraste nativo HTML5 aqui para "isolar" o reorder do CDK; o spike
provou que a causa real da quebra era o `cdkDropListGroup` global conectando a
lista de reorder (ancestral) ao grafo dos cartões. A solução certa é **CDK com
listas isoladas** (conexões explícitas via `cdkDropListConnectedTo`), sem
`cdkDropListGroup` — colunas, lanes, cartões e entries têm contextos de arraste
independentes. O HTML5 nativo foi **removido**. A grade de swimlanes é flex
(cabeçalho + linhas de lane) para viabilizar o arraste da lane inteira.

## 5. API pública inicial (esboço)

```ts
// core
createBoard(config: BoardConfig): KanbanBoard
board.state: Readonly<BoardState>            // snapshot imutável
board.subscribe(listener): Unsubscribe
board.execute(command): CommandResult        // moveItem, addItem, updateItem,
                                             // removeItem, setFilter, select…
board.undo() / board.redo() / board.canUndo
board.on('before:move' | 'after:move' | …, handler)  // before:* é cancelável
board.query: { itemsIn(cell), groups(axis), find(predicate) }
board.destroy()

// ui (Angular)
<mos-kanban-board [board]="board" [theme]="…" (itemMove)="…" (itemOpen)="…">
  <ng-template mosKanbanCard let-item>…</ng-template>   // card custom opcional
</mos-kanban-board>

// adapters
interface KanbanDataAdapter { load(); persist(change); connect?(push): Unsubscribe }
interface KanbanHostContext { can?(action, item?): boolean; locale? }  // sem noção de tenant

// extensibilidade serializável (core)
registry.register('rule:berco-livre', fn)     // host registra código nomeado
validateConfig(json): ValidationResult        // valida config vinda do banco
// a config referencia código só por NOME — nunca função inline
```

O guard-rail de superfície pública do SVGEngine (snapshot de exports + teste)
entra desde a F0.

## 6. Drag-and-drop

| Opção | Prós | Contras |
|---|---|---|
| `@angular/cdk/drag-drop` | Maduro, placeholder/auto-scroll prontos, previews, boa base a11y; CDK já é peer do ecossistema | Perf degrada em listas muito longas; combinação com virtualização é dura; DnD entre grades aninhadas (lane×coluna) exige cuidado |
| HTML5 nativo | Zero dep | UX pobre (ghost image, sem auto-scroll), touch ruim | 
| Engine própria (pointer events) | Controle total, melhor caminho p/ virtualização | Custo alto agora |

**Recomendação: CDK DragDrop na v1, atrás de uma abstração `DragStrategy` da
camada UI.** O core nunca sabe o que é drag — recebe `execute(moveItem)`. Se a
virtualização exigir, uma engine própria substitui a estratégia sem quebrar
API. Navegação por teclado (mover cartão sem mouse) é implementada por nós
sobre os mesmos comandos — não depende do CDK.

## 7. Estado e persistência

- **Estado**: store imutável por instância de board (sem estado global de
  módulo — higiene de instância, ver §8). Comandos geram patches com inverso
  (base do undo/redo, viável desde o dia 1 por ser headless).
- **Persistência**: pelo `KanbanDataAdapter`. Fluxo otimista: aplica local →
  `persist()` → rollback automático se rejeitado (evento `persist:error`).
- **Tempo real**: `connect(push)` opcional; eventos remotos entram como
  comandos `applyRemote` (não disparam `persist`, não entram no undo local).
  Resolução de conflito padrão: last-write-wins por item + evento para o host
  customizar.
- Adapters de referência: `memory` (demos/testes), `localStorage` (playground),
  `rest` (esqueleto documentado). WebSocket fica como exemplo no playground.

## 8. Integração com o SaaS Mosaicoo (multi-tenant é do HOST)

- **Multi-tenancy não é conceito do produto** — é responsabilidade do host.
  A lib não conhece tenant, autenticação nem regra Mosaicoo; nem a palavra
  "tenant" aparece na API. O host entrega o adapter já contextualizado
  (URL/chaves do tenant corrente) e, se quiser, um `can(action, item)` para
  permissões e o locale.
- O que o produto garante é **higiene de instância** (necessária para qualquer
  consumidor, tenant ou não): nenhum estado compartilhado entre instâncias —
  sem singletons, sem stores de módulo, sem chaves fixas de storage — e
  **nenhuma persistência por conta própria** (tudo passa pelo adapter).
- **Plugin Federation**: um remote fino `plugin-kanban-v21` vive no repo
  `mosaicoo-plugins` (padrão exato do `plugin-business-v21`: AOT, `scriptType`
  clássico, `shared` singleton), **consumindo `@mosaicoo/kanban` do npm**. O
  produto não conhece o host; o plugin é quem liga adapter (API Mosaicoo),
  contexto de tenant e tokens de tema. Configurável por banco como os demais
  plugins da plataforma.
- Dentro do `mosaicoo-front-end`, telas podem consumir o pacote também por
  import direto (npm), quando não fizer sentido carregar via plugin.

## 9. Avaliação de `@mosaicoo/material`

**Não usar como dependência (hoje).** Motivos verificados no código: não
publicada; peerDeps desatualizados (Angular ^17 vs 21.2 real); acoplamento
transitivo a GrapesJS (17 plugins em peerDependencies); mistura de
responsabilidades (DS + editor + timeline); sem processo de release/semver.
Depender dela quebraria independência, bundle e adoção externa.

**Como preservar a identidade Mosaicoo**: integração por **design tokens**
(§12) — o kanban consome as mesmas custom properties (`--color-*`, `--type-*`,
`--radius-*`) com fallbacks próprios. Dentro da plataforma ele herda o tema
automaticamente (claro/escuro via `[data-theme]` inclusive); fora, funciona
com o tema default do produto.

**Caminho futuro**: se/quando o DS `mos-*` for extraído para um pacote
publicável enxuto (sem GrapesJS), o kanban pode adotar átomos pontuais
(ex.: `mos-chip`, `mos-menu`) via **peerDependency opcional** — decisão adiada
de propósito até essa maturidade existir.

## 10. Avaliação de `@mosaicoo/template`

**Não usar.** É camada de composição da aplicação (topbar, sidenav, inspector,
Form.io, charts) com peers pesados, não publicada. A relação correta é a
**inversa**: futuramente o `mosaicoo-front-end` pode ganhar um organismo
`mos-kanban-page` (na `template`) que compõe `@mosaicoo/kanban` com topbar/
inspector/filtros da plataforma. A `template` consome o produto; o produto
nunca consome a `template`.

## 11. Dependências

| Tipo | Pacote | Notas |
|---|---|---|
| dependency | `tslib` | padrão de lib Angular |
| peer (ui) | `@angular/core`, `@angular/common` `>=22 <23` | range aberto, como o svg-engine |
| peer (ui) | `@angular/cdk` `>=22 <23` | DragDrop, Overlay (menus), A11y |
| peer **opcional** | `@angular/forms`, `@angular/material` `>=22 <23` | só o entry point `designer` os usa (`peerDependenciesMeta.optional`); quem consome só board/core/adapters não paga por eles |
| core | **zero dependências** | nem rxjs, nem Angular |

Sem Bootstrap, sem GrapesJS, sem echarts. RxJS deliberadamente fora do core
(o store próprio evita acoplar consumidores não-Angular).

## 12. Temas e design tokens

- Tokens próprios com namespace do produto: `--mkb-*` (ex.: `--mkb-surface`,
  `--mkb-card-bg`, `--mkb-column-gap`, `--mkb-accent`, `--mkb-radius`).
- Cada token tem **fallback em cadeia** para o token do DS Mosaicoo e depois
  para um default embutido:
  `background: var(--mkb-card-bg, var(--color-panel, #ffffff))`.
- Resultado: **zero configuração dentro do Mosaicoo** (herda o tema, incluindo
  dark via `[data-theme="dark"]`), personalização simples fora (redefinir meia
  dúzia de `--mkb-*`), e nenhuma dependência de build/Sass — só CSS.
- Densidade e aparência de cartão também tokenizadas (compact/comfortable).

## 13. Estrutura do repositório

```
mosaicoo-kanban/
├── projects/
│   ├── kanban/                     # a library @mosaicoo/kanban
│   │   ├── core/     (entry point secundário, TS puro)
│   │   ├── ui/       (entry point secundário, Angular)
│   │   ├── adapters/ (entry point secundário)
│   │   ├── designer/ (entry point secundário opt-in — Angular Material)
│   │   ├── styles/   (kanban-tokens.css — tema default, export ./styles/*.css)
│   │   └── src/      (entry primário: re-exports core + ui)
│   └── playground/                 # app demo/vitrine (deploy GitHub Pages)
│       └── …/templates/            # templates JSON de domínio (sementes)
├── e2e/                            # Playwright (modelo do SVGEngine)
├── docs/                           # documentação viva (este arquivo = 01)
├── .github/workflows/              # ci.yml + release.yml (build ANTES de testar)
├── package.json / angular.json / .versionrc
└── README.md                       # identidade do produto, quickstart, badges
```

## 14. Publicação independente

Replicar o pipeline do `@mosaicoo/svg-engine`, que já paga as armadilhas:

1. npm **Trusted Publishing (OIDC)** no repo `mosaicoo/mosaicoo-kanban`.
2. **standard-version** → tag → release.yml publica (semver automático por
   conventional commits).
3. Empacotar **só compilado** (FESM), **sem minificar** (lição 0.1.0: minify
   escapa `ɵ` e quebra o Linker), strip de `.map`.
4. release.yml **builda antes de testar** (specs importam dist).
5. **Gate de saúde em runtime** antes de qualquer release: app de teste
   consumindo o tarball (modelo `svgengine-test-npm`).
6. Guard-rail de API pública (snapshot de exports) desde a F0.
7. Playground publicado em GitHub Pages via Actions (vitrine + docs interativa).

## 15. Riscos técnicos e arquiteturais

| Risco | Mitigação |
|---|---|
| Perf do CDK DragDrop em boards grandes (centenas de cartões, lanes aninhadas) | Abstração `DragStrategy`; render sob demanda por célula; virtualização por coluna na F6; orçamento de perf medido no playground desde cedo |
| Grade lane×coluna aninhada complica drop targets | Modelar drop por **célula** (não por lista global); testes E2E de DnD desde a F2 |
| Flexibilidade inflar a API (a doença dos boards genéricos) | Config progressiva (§4); guard-rail de API; toda feature nova entra como opção com default off |
| Regras de domínio vazando para o core | Domínios são templates JSON fora do pacote; config referencia código só por registro nomeado; core sem strings de negócio |
| Tokens do DS mudarem e descolar o visual | Fallbacks em cadeia; teste visual no playground com e sem tokens Mosaicoo |
| Compat de versões no Federation (Angular do host × do remote) | O remote compartilha `@angular/*` singleton (receituário provado); a lib declara peer range aberto |
| Vazamento entre instâncias por cache/storage (afetaria cenários multi-tenant do host) | Proibição estrutural de estado global; lib nunca persiste por conta própria (só via adapter do host); teste específico de duas instâncias isoladas |
| Undo/redo × tempo real (conflito de histórico) | Eventos remotos fora da pilha de undo; undo local re-valida regras antes de aplicar |
| Ecossistema ainda não publica `@mosaicoo/material` | Não dependemos; integração por tokens (decisão deste doc) |

## 16. Roadmap faseado

> **Estado (0.3.0):** F0–F6 **concluídas** e publicadas no npm. Depois delas
> entraram, fora do plano original: a **revisão estrutural de DnD** (D1–D5,
> docs/02 §14 — 4 níveis sobre CDK com listas isoladas, incluindo o bloco
> `items`/entries) e o **Board Designer** (entry point `designer`, docs/04 —
> tela visual opt-in de edição do `BoardConfig`). O quadro abaixo é o plano
> como foi traçado; ver docs/02 e docs/04 para o que veio além dele.

| Fase | Entrega | Critério de pronto |
|---|---|---|
| **F0** | Scaffold do workspace, entry points, CI (build+test), guard-rail de API, tokens `--mkb-*`, README com identidade | `npm run build && npm test` verdes; pacote empacota |
| **F1** | Core headless completo: modelo, store imutável, comandos, eixos/agrupamento, ordenação, filtros, regras de transição, eventos before/after, undo/redo | Cobertura de testes do core; zero deps confirmado |
| **F2** | UI essencial: board, colunas, cartões, DnD (CDK) com placeholder/auto-scroll, estados vazio/carregando/erro/somente-leitura | Kanban clássico funcional no playground; E2E de DnD |
| **F3** | Swimlanes, agrupamento dinâmico (eixos derivados), WIP limits, filtros/pesquisa/seleção/menus contextuais na UI | Templates portuário e imobiliário rodando só com config JSON (zero código novo); `validateConfig` cobrindo o schema |
| **F4** | Adapters (memory/localStorage/REST), contexto de host (permissões/locale), tempo real via `connect()` | Demo multi-instância sem vazamento; rollback otimista testado |
| **F5** | Acessibilidade (teclado completo, ARIA, foco), touch, responsividade, polimento visual profissional | Auditoria a11y; DnD por teclado |
| **F6** | Perf/virtualização quando medido necessário; publicação `0.x` no npm; `plugin-kanban-v21` no mosaicoo-plugins; playground no Pages | Gate de saúde runtime; plugin carregando no host Mosaicoo |

Fases pequenas, cada uma commitada e validada (E2E + playground) antes da
seguinte — mesmo ritmo D-xxx do SVGEngine.

---

## Decisão consolidada

1. **Produto independente** em repo próprio, núcleo **headless TS puro**,
   UI Angular por cima, tudo num pacote `@mosaicoo/kanban` com entry points
   (`core`, `ui`, `adapters` e, opt-in, `designer`).
2. **Nenhuma dependência** de `@mosaicoo/material`/`@mosaicoo/template` (não
   publicáveis hoje); identidade Mosaicoo preservada **via design tokens** com
   fallback.
3. **Federation como camada externa**: `plugin-kanban-v21` no repo
   `mosaicoo-plugins`, consumindo o pacote npm — integração controlada sem
   acoplar o produto à plataforma.
4. **Domínios são DADOS**: `BoardConfig` 100% serializável (JSON) + registro
   nomeado para código custom — a tela de configuração do HOST edita nomes,
   ícones, colunas etc. por instância e persiste no banco; templates JSON de
   domínio são só sementes/exemplos, nunca código no núcleo.
5. **Pipeline de release herdado do SVGEngine** com todas as lições (OIDC,
   sem minify, build-antes-de-testar, gate de runtime, guard-rail de API).
