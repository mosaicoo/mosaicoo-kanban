# mosaicoo-kanban — Arquitetura de Drag and Drop (revisão estrutural)

> Documento vivo. Versão inicial: 2026-07-20 (análise pré-implementação).
> Complementa docs/01-arquitetura.md. Regra central desta revisão:
> **colunas, lanes, cards e itens internos possuem contextos de arraste
> independentes, sem concorrência entre gestos; o usuário vê o elemento
> COMPLETO em movimento, com placeholder fiel e destino claro; cards suportam
> múltiplos itens configuráveis; nenhuma regra de negócio entra no núcleo.**

---

## 1. Ponto de partida da revisão (estado em 2026-07-20, PRÉ-spike)

> ⚠️ Esta tabela é o **diagnóstico inicial** que motivou a revisão — não o
> estado atual. O §14 (spike D0) e o fecho descrevem o resultado final
> (D1–D5): tudo sobre **CDK com listas isoladas**, placeholder fiel, entries
> como entidades de 1ª classe. As seções §2–§4 analisam os problemas DESTE
> ponto de partida; leia-as como histórico da decisão.

| Nível | Mecanismo (no início) | Ativação | Preview | Placeholder | Touch | Auto-scroll | Esc |
|---|---|---|---|---|---|---|---|
| **Cards** | `@angular/cdk/drag-drop` (`cdkDrag` + `cdkDropList` por célula, `cdkDropListGroup` global) | Cartão INTEIRO (qualquer mousedown) | ✅ clone completo do cartão | ⚠️ caixa tracejada FIXA (`min-height: 38px`) — não fiel | ✅ (delay 250ms) | ✅ (CDK) | ✅ (CDK) |
| **Colunas** | HTML5 nativo (`draggable` no `<header>`) | Header inteiro | ❌ ghost do navegador = SÓ o header | ⚠️ só barra indicadora `mkb-drop-before` (original não é marcada) | ❌ HTML5 DnD não existe em touch | ❌ | ⚠️ só porque o navegador cancela |
| **Lanes** | HTML5 nativo (`draggable` no rótulo) | Rótulo inteiro | ❌ ghost = só o rótulo | idem colunas | ❌ | ❌ | idem |
| **Itens internos** | **NÃO EXISTEM como entidades** — blocos do cartão são visuais (`facts`, `actions` com `stopPropagation` pontual) | — | — | — | — | — | — |

Teclado: cards (Ctrl+setas), colunas (Ctrl+←/→) e lanes (Ctrl+↑/↓) já passavam
pelos mesmos comandos do core (preview == commit) com anúncio em aria-live —
este caminho estava correto e foi PRESERVADO.

## 2. Conflitos, propagação indevida e acoplamento (diagnóstico honesto)

1. **Ativação do card é o cartão inteiro, sem guarda de interativos.** Um
   press-and-drag iniciado sobre um BOTÃO de ação do cartão inicia o drag do
   card (o CDK não filtra `button/a/input` por padrão). O `stopPropagation`
   no clique da ação é correção de sintoma — não impede o dragstart.
2. **A separação entre níveis é geométrica e acidental, não arquitetural.**
   Header (nativo) × corpo (CDK) não disputam o mesmo pixel HOJE, mas nada
   impede regressão: não há arbiter, não há tipos de gesto, não há prioridade
   explícita. Exatamente o anti-padrão apontado.
3. **Dois mecanismos ≠ um comportamento.** CDK (cards) e HTML5 nativo
   (colunas/lanes) têm preview, cancelamento, touch e scroll diferentes. O
   nativo: sem touch, sem auto-scroll, ghost translúcido sem controle
   cross-browser, sem preview custom confiável.
4. **Registro histórico que motivou o nativo**: aninhar as listas de reorder
   (ancestrais das células no DOM) no MESMO `cdkDropListGroup` dos cartões
   quebrou a detecção de alvo do CDK — os cartões pararam de arrastar (commits
   da F5.5). O CDK **não suporta drag aninhado multi-nível de forma
   confiável** (limitação conhecida e confirmada empiricamente aqui). O
   HTML5 nativo foi um contorno que resolveu o isolamento ao custo da
   qualidade do gesto.
5. **Placeholder do card não é fiel**: caixa tracejada de 38px, enquanto o
   cartão declarativo real (foto + blocos) tem 150–260px — o layout "pula"
   quando o placeholder substitui o cartão.

## 3. Por que o preview atual não representa o elemento completo

O HTML5 nativo usa como ghost o elemento marcado `draggable` — que é SÓ o
header/rótulo (a marcação no elemento inteiro reabriria o conflito com o CDK
dos cartões dentro dele). `setDragImage` permitiria um clone, mas o ghost
nativo é translúcido, sem estilização confiável cross-browser, e nada disso
resolve touch/auto-scroll. **A versão intermediária com CDK nas colunas
previewava a coluna completa corretamente** (comportamento a preservar como
especificação) — ela foi descartada apenas porque quebrava o drag dos cartões.
Conclusão: o problema não é o preview em si, é a fundação do gesto.

## 4. Decisão estrutural — ⚠️ REVISADA PELO SPIKE D0 (ver §14)

> **O veredito do spike D0 (§14) INVALIDOU a recomendação original desta
> seção**: com listas isoladas (`cdkDropListConnectedTo` explícito, sem
> `cdkDropListGroup`), o CDK sustenta os 4 níveis — a falha da F5.5 era erro
> de implementação (o grupo auto-conectava níveis incompatíveis), não limite
> da biblioteca. O texto original permanece abaixo como registro do
> raciocínio; a arquitetura ADOTADA é a do §14.

Texto original (pré-spike): nem o CDK (não aninha) nem o HTML5 nativo (gesto
pobre) sustentam os 4 níveis com qualidade profissional. Seguindo a própria
diretriz da arquitetura ("não mantenha uma implementação frágil para preservar
a dependência"), a decisão é:

**Um único motor de drag interno (`ui/drag/engine/`) baseado em Pointer
Events, para os 4 níveis.** O CDK DragDrop sai (e com ele a peerDependency
`@angular/cdk`, que não é usada para mais nada). A costura core↔gesto
(`drag-controller.ts`: `canEnterCell`/`resolveDropIndex`/`executeDrop`) já é
agnóstica de engine por decisão da F2 — o core não muda para cards/colunas/
lanes.

Por que próprio e não outra lib: o drag em 4 níveis aninhados É a proposta de
valor central do produto (mesma razão pela qual Trello/Azure DevOps/Linear têm
motores próprios); Pointer Events unificam mouse/touch/caneta; o motor é
testável com `page.mouse` do Playwright (o HTML5 nativo NÃO é — hoje o E2E de
reorder só cobre teclado); e o custo é limitado (~1 arquivo de orquestração +
funções puras de hit-test).

### 4.1 Hierarquia e arbitragem

```
DragOrchestrator (1 por board, injetado — nunca singleton de módulo)
├── sessão ÚNICA: só um drag ativo por vez em todo o board
├── fontes tipadas:  { kind: 'column'|'lane'|'card'|'entry', id, origin }
├── zonas tipadas:   registradas por kind; hit-test SÓ entre kinds iguais
└── ciclo: press → (threshold 5px | long-press 250ms touch) → capture →
          move (hit-test + placeholder + auto-scroll) → drop | cancel(Esc)
```

- **Área de ativação por nível** (§5) decide QUEM inicia; uma vez iniciado, o
  orchestrator dá `setPointerCapture` e **nenhum outro nível enxerga o gesto**
  (isolamento por construção, não por `stopPropagation` espalhado).
- **Guarda de interativos**: `button, a, input, select, textarea,
  [contenteditable], [data-mkb-no-drag]` nunca iniciam arraste, em nenhum
  nível.
- readOnly / `host.can` / `isReorderable` bloqueiam ANTES do gesto começar
  (cursor e handle refletem o estado).

### 4.2 Preview completo + placeholder fiel (todos os níveis)

- **Preview** = clone profundo do ELEMENTO INTEIRO (coluna com cards, lane com
  células, card com blocos, item interno), com as dimensões reais congeladas,
  em overlay `position: fixed` seguindo o ponteiro com o offset do grab;
  classes `mkb-dragging-preview` (elevação, leve inclinação, opacidade) —
  espec. herdada do comportamento CDK que estava correto.
- **Placeholder** = o PRÓPRIO elemento de origem permanece no fluxo com classe
  `mkb-drag-source` (esmaecido/tracejado) — fidelidade dimensional por
  construção, zero colapso de layout. A posição de DESTINO é um indicador de
  inserção (barra) + deslocamento animado dos vizinhos (FLIP, respeitando
  `prefers-reduced-motion`).
- **Destino bloqueado**: zona incompatível ou `canMove*` falso → indicador
  vermelho/`not-allowed` (o motor consulta o MESMO `canMove`/`canMoveGroup`/
  `canMoveEntry` do commit — preview == commit permanece lei).
- **Auto-scroll**: bordas do scroller do board (horizontal p/ colunas, ambos
  p/ cards/lanes) e do scroller da própria célula, em rAF.

## 5. Estratégia de handles

| Nível | Ativação default | Handle explícito | Config |
|---|---|---|---|
| Coluna | SÓ pelo handle ⠿ do header | obrigatório | `reorderable` (existe) |
| Lane | SÓ pelo handle ⠿ do rótulo | obrigatório | `reorderable` (existe) |
| Card | corpo inteiro COM guarda de interativos | opcional: `card.dragHandle: true` gera ⠿ e restringe a ativação a ele | novo, serializável |
| Item interno | SÓ pelo handle ⠿ do item | obrigatório quando arrastável | por bloco `items` (§7) |

Racional: colunas/lanes/entries têm conteúdo interativo denso → handle
obrigatório elimina ambiguidade; card mantém o gesto natural de kanban (corpo
inteiro) com a guarda resolvendo os acidentes.

## 6. Estratégia de detecção de colisão

- Zonas registradas por tipo; o hit-test do movimento considera **apenas as
  zonas do tipo da sessão ativa** (coluna nunca colide com lane; card nunca
  colide com faixa de headers; entry só com listas de entries compatíveis).
- Dentro da zona: índice de inserção por ponto médio na orientação dela
  (horizontal p/ colunas, vertical p/ lanes/cards/entries), reusando a
  semântica índice-visível → índice-de-célula do `resolveDropIndex` (filtros).
- **Uma operação por gesto**: a sessão carrega um único comando alvo
  (`moveGroup` | `moveItem` | `moveEntry`); é impossível o mesmo gesto alterar
  coluna E lane E card — cada operação tem início, validação, aplicação e
  conclusão independentes (já é assim no core; o motor preserva).
- Funções de hit-test são PURAS (`hit-testing.ts`) — unit-testáveis sem DOM.

## 7. Cards com múltiplos itens internos (entries)

### Modelo (core, 100% serializável)

Entries são DADOS DENTRO de um campo do card — coerente com "nenhum campo é
especial" e com a persistência existente (o snapshot `items` já os carrega):

```json
{ "id": "IMB-04", "column": "visita", "titulo": "Cobertura — Barra",
  "acoes": [
    { "id": "a1", "label": "Entrar em contato",   "done": true },
    { "id": "a2", "label": "Agendar visita",      "done": true,  "responsavel": "Antonio" },
    { "id": "a3", "label": "Solicitar documentos", "done": false, "prazo": "2026-07-25" },
    { "id": "a4", "label": "Enviar proposta",      "done": false, "prioridade": "alta" }
  ] }
```

`KanbanEntry = { id: string; [k: string]: unknown }` — como `KanbanItem`,
campos livres (tipo, estado, responsável, data, prioridade… são do domínio).

### Bloco declarativo `items` (cartão)

```json
{ "type": "items", "field": "acoes",
  "labelField": "label", "checkField": "done",
  "capabilities": ["check", "reorder", "action"],
  "moveAcrossCards": false,
  "actions": [{ "id": "abrir", "label": "Abrir" }],
  "maxVisible": 4 }
```

Capacidades configuráveis (`display` | `check` | `action` | `edit` |
`reorder` | `move-across`): item clicável nunca inicia drag do card; item
arrastável tem handle e contexto próprios (§5). Progresso (3/8) derivado de
`checkField`.

### Comandos, eventos e regras (core)

- `moveEntry { cardId, field, entryId, index, toCardId?, toField? }`,
  `updateEntry`, `addEntry`, `removeEntry` — mesmos contratos dos demais:
  `CommandResult`, undo/redo, `before:entry-*` canceláveis / `after:entry-*`,
  `canMoveEntry` (preview == commit), `applyRemote` (LWW).
- Regras nomeadas no registry recebem `EntryMoveContext` (entry, card origem/
  destino, contagens); `host.can('entry-move' | 'entry-update', …)` amplia o
  union `KanbanAction`. **Nenhuma regra de Portos/Imobiliário/ágil no núcleo**
  — o core informa que moveu; quem valida lineup/etapa/workflow é o host,
  plugin ou domínio (before:* + regras nomeadas + adapter reject→rollback).

### Persistência

`KanbanChange` ganha `'move-entry'`/`'update-entry'` (granulares p/ REST); o
snapshot `items` já cobre adapters de snapshot (localStorage) sem mudança.

## 8. API pública necessária (delta)

- **core**: comandos/eventos/`canMoveEntry` acima; `KanbanEntry`,
  `EntryMoveContext`; `KanbanAction` ampliado; `card.dragHandle`.
- **ui**: bloco `items`; outputs de ciclo de vida do gesto no board —
  `(dragStarted)`, `(dragMoved)` (throttled), `(dragEnded)`,
  `(dragCanceled)` com `{ kind, id, from, to? }`; `(entryToggle)`,
  `(entryAction)`, `(entryMove)`; atributo de opt-out `data-mkb-no-drag`.
- **adapters**: novos tipos de change (§7).
- ~~**REMOVIDO**: peerDependency `@angular/cdk`~~ — este item era do plano do
  motor próprio; o spike D0 (§14) manteve o CDK, então **`@angular/cdk`
  continua peer obrigatório** (`package.json`). Não houve remoção.

## 9. Eventos e callbacks (mapa do ciclo completo)

| Momento | Mecanismo |
|---|---|
| Antes de iniciar o arraste | guarda estática (readOnly/`can`/`reorderable`/capabilities) + `before:drag` cancelável (novo, UI) |
| Início | `(dragStarted)` |
| Mudança de posição | `(dragMoved)` + indicadores visuais |
| Validação do destino | `canMove`/`canMoveGroup`/`canMoveEntry` (core, contínuo durante o gesto) |
| Conclusão | comando core → `before:*` cancelável → `after:*` → `change` → `(itemMove)`/`(entryMove)` |
| Cancelamento | Esc / pointercancel / soltar fora → `(dragCanceled)`, estado intacto |
| Erro / Persistência | `bindAdapter`: fila → `persist` → rejeição = rollback automático + `onPersistError` (existente; entries entram no mesmo fluxo) |

## 10. Espaçamentos configuráveis (tokens)

Estado atual: só `--mkb-gap`, `--mkb-card-gap`, `--mkb-card-padding`; ~20
valores fixos espalhados pelos styles (auditados). Passam a existir, com
defaults equilibrados e documentados em `styles/kanban-tokens.css`:

| Token | Papel | Default |
|---|---|---|
| `--mkb-column-gap` | horizontal entre colunas | 12px |
| `--mkb-lane-gap` | vertical entre lanes | 12px |
| `--mkb-card-gap` | entre cards (existe) | 8px |
| `--mkb-cell-padding` | interno dos containers de cards | 4px 8px 10px |
| `--mkb-entry-gap` | entre itens internos do card | 6px |
| `--mkb-block-gap` | entre blocos do cartão declarativo | 8px |

`--mkb-gap` vira alias legado de `--mkb-column-gap`/`--mkb-lane-gap`. O motor
mede geometria REAL (`getBoundingClientRect`) — tokens não quebram colisão,
placeholder, auto-scroll nem preview (dimensões congeladas no clone).

## 11. Persistência e rollback

Sem mudança de arquitetura: fluxo otimista da F4 (fila sequencial de persist,
rollback via `applyRemote` sem eco, `onPersistError`) absorve os novos tipos
de change. Reorder de grupos já persiste (inclusive a ordem gravada na config
pelo adapter de snapshot); entries seguem o mesmo caminho.

## 12. Testes necessários

- **Unit puras (motor)**: arbiter (2º gesto ignorado; kind incompatível
  invisível), ativação (threshold, long-press, guarda de interativos, handle),
  hit-test por orientação, índice de inserção com filtros ativos.
- **Unit core**: entries (comandos, undo, regras, `canMoveEntry`, applyRemote).
- **Component**: preview completo no DOM (clone com dimensões), placeholder =
  origem esmaecida, indicador bloqueado, capabilities dos entries.
- **E2E (ganho estrutural: motor pointer-based é dirigível por `page.mouse`)**:
  matriz 4 níveis × {drag, teclado, Esc, readOnly, permissão negada} +
  regressões existentes (WIP, locked, swimlanes, filtros) + drag de coluna/
  lane por MOUSE (hoje impossível com HTML5 nativo).
- **Perf**: board com 500+ cards — arrasto sem jank (medição no playground).

## 13. Plano de correção faseado

| Fase | Entrega | Critério de pronto |
|---|---|---|
| **D1** | Motor (`ui/drag/engine/`): orchestrator + ativação + hit-test puro + preview/placeholder/auto-scroll/Esc/touch + guarda de interativos. **Cards migrados**; CDK removido | E2E de cards 100% + preview/placeholder fiéis + unit do motor |
| **D2** | **Colunas e lanes no motor** (preview do elemento COMPLETO, placeholder fiel, auto-scroll horizontal); HTML5 nativo removido; E2E de reorder por mouse | paridade teclado/drag; zero regressão de cards (matriz E2E) |
| **D3** | **Entries no core** (modelo/comandos/eventos/regras/changes) + bloco `items` declarativo (display/check/action/progresso) | unit core + component; template ágil e imobiliário com checklists |
| **D4** | **Drag de entries** (reordenar no card; `move-across` opt-in; handle próprio) + `card.dragHandle` + `before:drag`/outputs de ciclo | E2E entry-drag + guarda (item acionável nunca move o card) |
| **D5** | Tokens de espaçamento consolidados (auditoria dos fixos) + FLIP/reduced-motion + perf 500+ cards + doc de API do motor | budgets ok; medição de perf; guard-rail de API atualizado |

Cada fase commitada e validada isoladamente (unit + E2E + browser), no ritmo
das fases anteriores.

---

## 14. VEREDITO do spike D0 (2026-07-20, branch spike/d0-cdk-nested)

Questionado pelo usuário ("plena certeza que o CDK não atende?"), o spike
isolou as variáveis do experimento que falhou na F5.5. Resultado: **o CDK
ATENDE os 4 níveis** — a recomendação de motor próprio (§4) está DESCARTADA.

### O que o experimento provou (17/17 E2E por MOUSE + evidência visual)

| Exp. | Resultado |
|---|---|
| **E1** colunas+cards, `connectedTo` explícito | ✅ coluna reordena pelo handle com **preview da coluna COMPLETA** (header + cards) e placeholder fiel na origem; cards seguem intactos antes/depois; card não move coluna e vice-versa |
| **E2** + lanes (3 níveis) | ✅ lane reordena com **preview da linha INTEIRA** (rótulo + células); células acompanham; cards seguem movendo entre células |
| **E3** + entries (4 níveis) | ✅ entry com handle próprio reordena DENTRO do card sem mover o card (cdkDrag aninhado resolve para o nível mais interno) |
| **E4** qualidade | ✅ guarda de interativos (1 listener em CAPTURE na raiz — botão nunca inicia arraste, click preservado); ✅ Esc cancela (flag `DragCancelFlag` + mouseup sintético; handlers consomem e não executam comando); ✅ placeholder de card FIEL (default do CDK = o próprio elemento; a caixa de 38px era bug NOSSO) |

### A causa raiz da falha da F5.5 (agora explicada)

`cdkDropListGroup` **auto-conecta TODAS as drop lists descendentes** — incluiu
as listas de reorder (ancestrais das células) no grafo dos cartões e corrompeu
a detecção de alvo. `enterPredicate` filtra ENTRADA, mas não desfaz o grafo.
A arquitetura correta é **isolamento por conexões explícitas**:

- células ↔ células: `cdkDropListConnectedTo` = ids das demais células
  (`cellListId()` em drag-controller.ts);
- lista de colunas: autônoma (conecta-se a nada);
- lista de lanes: autônoma;
- lista de entries de cada card: autônoma.

Colisão só entre compatíveis É a topologia de conexões — não há predicado
frágil segurando o sistema.

### O que o spike já entregou (vira base de D1/D2)

Preview completo em todos os níveis (coluna inteira no layout de colunas;
fatia representativa via `*cdkDragPreview` na grade de swimlanes, onde a
coluna não é um elemento DOM único; lane inteira; card com blocos), placeholder
fiel por construção, Esc, guarda de interativos, handles ⠿ (obrigatórios em
coluna/lane/entry; card = corpo com guarda), settle animado com
reduced-motion, e **testabilidade por mouse no Playwright** (impossível com o
HTML5 nativo, que foi removido).

Aprendizado de teste: o settle do preview (~180–270ms) mantém clones
`cdk-drag-preview`/`cdk-drag-placeholder` no DOM — E2E deve aguardar ~320ms
após `mouse.up` antes de ler `data-item` (senão strict mode resolve 3
elementos e o próximo mousedown é engolido).

### Plano faseado RECALIBRADO

- ~~D1 motor próprio~~ / ~~D2 migração~~ → **entregues pelo spike com CDK**
  (merge da branch).
- ~~D3~~ ✅ — entries no CORE (KanbanEntry em `card[field]`; comandos
  moveEntry/add/update/removeEntry com undo, before/after canceláveis,
  canMoveEntry, rules.entryRules, can('entry-move'/'entry-update'),
  applyRemote; changes 'move-entry'/'update-entry' nos adapters) + bloco
  `items` declarativo (check/reorder/action, progresso N/M, maxVisible).
- ~~D4~~ ✅ — 'move-across' (listas de entries do MESMO field conectadas
  entre cards via `entriesListId`, preview via canMoveEntry no
  enterPredicate — preview == commit), `card.dragHandle` (card só arrasta
  pela alça ⠿), outputs de ciclo `(dragStarted)`/`(dragEnded)`/
  `(dragCanceled)` nos 4 níveis, teclado para entries (Ctrl+↑/↓ com foco
  preservado).
- ~~D5~~ ✅ — tokens de espaçamento consolidados (`--mkb-column-gap`,
  `--mkb-lane-gap`, `--mkb-card-gap`, `--mkb-entry-gap`, `--mkb-block-gap`,
  `--mkb-fact-gap`, `--mkb-cell-padding`, `--mkb-header-padding`,
  `--mkb-column-width`, `--mkb-grid-column-width`, `--mkb-lane-label-width`;
  `--mkb-gap` vira base retrocompat de column/lane); `.mkb-card` virou flex
  column com `--mkb-block-gap` (blocos antes se tocavam); `--mkb-dur-move`
  para settle/FLIP com `prefers-reduced-motion` consistente nos 4 níveis;
  perf medida no playground (template "Stress (600 cards)"): filtrar
  600→66 ≈ 45ms, re-render completo de 600 ≈ 108ms, sem jank em uso normal.
  Virtualização segue como opção FUTURA (F6) só se medida necessária além
  de ~1000 cards — os tokens não a bloqueiam (o motor mede geometria real).

**Revisão estrutural de drag and drop CONCLUÍDA** (D1–D5): 4 níveis
independentes sem concorrência de gesto, preview completo, placeholder fiel,
Esc, teclado, touch, guarda de interativos, entries configuráveis e
espaçamentos tokenizados — tudo sobre CDK com listas isoladas.
