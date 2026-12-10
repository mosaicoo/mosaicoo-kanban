# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

> **Licença.** A partir da versão seguinte à 0.4.0 o projeto é distribuído sob a licença MIT (ver [LICENSE](LICENSE)). As versões já publicadas no npm — até a 0.4.0 e a linha `0.3.x` — permanecem sob Apache-2.0 e não são alteradas nem republicadas.


### [0.4.1](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.4.0...v0.4.1) (2026-12-10)


### Bug Fixes

* **release:** remove a dist-tag angular-21 herdada pela main no merge da release/0.3.x ([58759b2](https://github.com/mosaicoo/mosaicoo-kanban/commit/58759b2493568957fef7d2a7ffb95afe058b2d79)), closes [#1](https://github.com/mosaicoo/mosaicoo-kanban/issues/1)

## [0.4.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.3.1...v0.4.0) (2026-10-26)


### ⚠ BREAKING CHANGES

* **deps:** os peers de @angular/core, common, cdk (e os opcionais
forms e material) passam de >=21 <23 para >=22 <23. Consumidores em Angular
21 devem permanecer na 0.3.x.

### Features

* **deps:** migra para Angular 22, Material/CDK 22 e TypeScript 6 ([badbc8d](https://github.com/mosaicoo/mosaicoo-kanban/commit/badbc8dafcad96f6caa13e0eaba3157f160b9a1c))

### [0.3.1](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.3.0...v0.3.1) (2026-08-31)


### Bug Fixes

* **core:** filtro de texto ignora acento, não só caixa ([ce13ab8](https://github.com/mosaicoo/mosaicoo-kanban/commit/ce13ab8e5e3b5ac41b0ec105d1fd28d35a492279))

## [0.3.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.2.0...v0.3.0) (2026-07-22)


### Features

* **designer:** limita a altura do combobox e adiciona busca acima de 10 itens ([032861f](https://github.com/mosaicoo/mosaicoo-kanban/commit/032861f14b610ac5e73e1230e259a32567e747d5))
* **designer:** reveste o modo design com a linguagem do DS Mosaicoo ([2ae0972](https://github.com/mosaicoo/mosaicoo-kanban/commit/2ae09720b9782d0e8b6d77cf2cf8a94a263eea45))


### Bug Fixes

* **designer:** combobox do DS no lugar de todo select nativo ([50305b6](https://github.com/mosaicoo/mosaicoo-kanban/commit/50305b6c0d23f742dc2a0b2a20fa932a68686959))
* **designer:** trava ao criar regra, combobox de destino, arraste e dark ([acf8c15](https://github.com/mosaicoo/mosaicoo-kanban/commit/acf8c155cd6245f0361d80553b8657496cccdb69))
* **ui:** coluna cheia rola por dentro em vez de vazar o próprio fundo ([2fbdf29](https://github.com/mosaicoo/mosaicoo-kanban/commit/2fbdf29b20f3a87fc532b71ad61aa3bea52de508))

## [0.2.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.1.0...v0.2.0) (2026-07-21)


### Features

* **designer:** tela de design do board como entry point opt-in ([ccda10c](https://github.com/mosaicoo/mosaicoo-kanban/commit/ccda10ccae25e137b68a078126753dbc7e98fb95))


### Bug Fixes

* **designer:** design file manda no tema; config pura preserva ([b0afff4](https://github.com/mosaicoo/mosaicoo-kanban/commit/b0afff45b31be0b523e8f552854b68c4a129c8e5))

## 0.1.0 (2026-07-21)


### Features

* **adapters:** F4 — persistência otimista, tempo real e contexto de host ([93c44aa](https://github.com/mosaicoo/mosaicoo-kanban/commit/93c44aa3352d3ae88af4c8fd33722d5db19c9264))
* **core:** F1 — motor headless completo (estado, comandos, regras, undo/redo) ([0a47c95](https://github.com/mosaicoo/mosaicoo-kanban/commit/0a47c9538126a1e0a4f1e49c56a3460f1581ff75))
* D3 — entries (itens internos de card) como modelo de 1ª classe ([b41b972](https://github.com/mosaicoo/mosaicoo-kanban/commit/b41b972de791bf80dbd29910d478af56ee0c4b74))
* D4 — move-across de entries, card.dragHandle, ciclo de gesto e teclado ([8231151](https://github.com/mosaicoo/mosaicoo-kanban/commit/82311519c443c3c50e4420ca1f72d35e91e1ed9e))
* D5 — tokens de espaçamento configuráveis, polish e perf ([4465844](https://github.com/mosaicoo/mosaicoo-kanban/commit/446584412810222d55093be8cf73505fbf6600b0))
* F0 — scaffold do workspace, entry points, guard-rail de API, tokens e CI ([59788ae](https://github.com/mosaicoo/mosaicoo-kanban/commit/59788aea142c0b376a9edc49544ae48ca91ab066))
* F5.5 — cartão declarativo (blocos composicionais) + meta.color ([519e674](https://github.com/mosaicoo/mosaicoo-kanban/commit/519e674d70afb964bff251163f117c11cc2e4245))
* F5.5 — reordenação de colunas e lanes (moveGroup + drag nativo + teclado) ([f4f9ca3](https://github.com/mosaicoo/mosaicoo-kanban/commit/f4f9ca32a27b9e312b9ad60c9904ede9c08ce839))
* F6 (pipeline) — release npm com OIDC, gate de saúde e Pages ([2ddc791](https://github.com/mosaicoo/mosaicoo-kanban/commit/2ddc79187c8eeb669fb7e029f44bdce018b980eb))
* **ui:** F2 — board com colunas, cartões e drag and drop (CDK) ([040fb2e](https://github.com/mosaicoo/mosaicoo-kanban/commit/040fb2edc474a2da4082ff41aeadd064e10985a0))
* **ui:** F3 — swimlanes, agrupamento dinâmico, seleção e menu contextual ([226afca](https://github.com/mosaicoo/mosaicoo-kanban/commit/226afca63376f8285c5f47ab76ffd421434aa6a1))
* **ui:** F5 — DnD por teclado, ARIA, foco, touch e polimento ([33e09f5](https://github.com/mosaicoo/mosaicoo-kanban/commit/33e09f57ec11525ac786b7667c15d1111050c929))


### Bug Fixes

* **release:** provenance só no CI (fora do publishConfig) ([edf2c7a](https://github.com/mosaicoo/mosaicoo-kanban/commit/edf2c7a86763888600631552135e379728c95734))
* **release:** updater da constante MKB_VERSION por caminho de módulo ([f72e490](https://github.com/mosaicoo/mosaicoo-kanban/commit/f72e4901177a23dbb4e600db002fa1058e6f2362))
* **ui:** colunas da grade de lanes com a MESMA largura das colunas por padrão ([bb44857](https://github.com/mosaicoo/mosaicoo-kanban/commit/bb4485799a33e942f1f5fdca39577f0f0a98ef72))
* **ui:** espaçamento REAL entre linhas de lane na grade de swimlanes ([7791630](https://github.com/mosaicoo/mosaicoo-kanban/commit/7791630fbf4f42b8603822a38c9a8f03ef5815f3))
