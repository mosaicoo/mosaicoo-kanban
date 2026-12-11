# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

> **License.** Starting with the release after 0.4.0, the project is distributed under the MIT License (see [LICENSE](LICENSE)). Versions already published to npm (up to 0.4.0, and the `0.3.x` line) remain under Apache-2.0 and are not modified or republished.


### [0.4.1](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.4.0...v0.4.1) (2026-12-10)


### Bug Fixes

* **release:** publish the main line under the `latest` dist-tag again ([58759b2](https://github.com/mosaicoo/mosaicoo-kanban/commit/58759b2493568957fef7d2a7ffb95afe058b2d79)), closes [#1](https://github.com/mosaicoo/mosaicoo-kanban/issues/1)

## [0.4.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.3.1...v0.4.0) (2026-10-26)


### ⚠ BREAKING CHANGES

* **deps:** the peer ranges of `@angular/core`, `@angular/common` and `@angular/cdk` (and of the optional `@angular/forms` and `@angular/material`) move from `>=21 <23` to `>=22 <23`. Applications on Angular 21 should stay on 0.3.x.

### Features

* **deps:** require Angular 22, Angular Material/CDK 22 and TypeScript 6 ([badbc8d](https://github.com/mosaicoo/mosaicoo-kanban/commit/badbc8dafcad96f6caa13e0eaba3157f160b9a1c))

### [0.3.1](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.3.0...v0.3.1) (2026-08-31)


### Bug Fixes

* **core:** the text filter ignores diacritics as well as letter case ([ce13ab8](https://github.com/mosaicoo/mosaicoo-kanban/commit/ce13ab8e5e3b5ac41b0ec105d1fd28d35a492279))

## [0.3.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.2.0...v0.3.0) (2026-07-22)


### Features

* **designer:** cap the height of combobox panels and add a search field above 10 options ([032861f](https://github.com/mosaicoo/mosaicoo-kanban/commit/032861f14b610ac5e73e1230e259a32567e747d5))
* **designer:** restyle the designer with its own design-token layer ([2ae0972](https://github.com/mosaicoo/mosaicoo-kanban/commit/2ae09720b9782d0e8b6d77cf2cf8a94a263eea45))


### Bug Fixes

* **designer:** replace every native select with a styled combobox ([50305b6](https://github.com/mosaicoo/mosaicoo-kanban/commit/50305b6c0d23f742dc2a0b2a20fa932a68686959))
* **designer:** fix the freeze when creating a transition rule, the target combobox, dragging and the dark theme ([acf8c15](https://github.com/mosaicoo/mosaicoo-kanban/commit/acf8c155cd6245f0361d80553b8657496cccdb69))
* **ui:** a full column scrolls internally instead of overflowing its background ([2fbdf29](https://github.com/mosaicoo/mosaicoo-kanban/commit/2fbdf29b20f3a87fc532b71ad61aa3bea52de508))

## [0.2.0](https://github.com/mosaicoo/mosaicoo-kanban/compare/v0.1.0...v0.2.0) (2026-07-21)


### Features

* **designer:** board designer as an opt-in entry point ([ccda10c](https://github.com/mosaicoo/mosaicoo-kanban/commit/ccda10ccae25e137b68a078126753dbc7e98fb95))


### Bug Fixes

* **designer:** a design file controls the theme; a plain config preserves it ([b0afff4](https://github.com/mosaicoo/mosaicoo-kanban/commit/b0afff45b31be0b523e8f552854b68c4a129c8e5))

## 0.1.0 (2026-07-21)


### Features

* **adapters:** optimistic persistence, real-time updates and host context ([93c44aa](https://github.com/mosaicoo/mosaicoo-kanban/commit/93c44aa3352d3ae88af4c8fd33722d5db19c9264))
* **core:** headless engine with state, commands, rules and undo/redo ([0a47c95](https://github.com/mosaicoo/mosaicoo-kanban/commit/0a47c9538126a1e0a4f1e49c56a3460f1581ff75))
* card entries (inner items of a card) as a first-class model ([b41b972](https://github.com/mosaicoo/mosaicoo-kanban/commit/b41b972de791bf80dbd29910d478af56ee0c4b74))
* moving entries across cards, `card.dragHandle`, drag lifecycle outputs and keyboard support for entries ([8231151](https://github.com/mosaicoo/mosaicoo-kanban/commit/82311519c443c3c50e4420ca1f72d35e91e1ed9e))
* configurable spacing tokens, visual polish and performance ([4465844](https://github.com/mosaicoo/mosaicoo-kanban/commit/446584412810222d55093be8cf73505fbf6600b0))
* workspace, entry points, public API guard-rail, design tokens and CI ([59788ae](https://github.com/mosaicoo/mosaicoo-kanban/commit/59788aea142c0b376a9edc49544ae48ca91ab066))
* declarative card made of composable blocks, and `meta.color` for column headers ([519e674](https://github.com/mosaicoo/mosaicoo-kanban/commit/519e674d70afb964bff251163f117c11cc2e4245))
* column and lane reordering (`moveGroup`, drag and keyboard) ([f4f9ca3](https://github.com/mosaicoo/mosaicoo-kanban/commit/f4f9ca32a27b9e312b9ad60c9904ede9c08ce839))
* npm release with OIDC, package health gate and GitHub Pages ([2ddc791](https://github.com/mosaicoo/mosaicoo-kanban/commit/2ddc79187c8eeb669fb7e029f44bdce018b980eb))
* **ui:** board with columns, cards and drag and drop ([040fb2e](https://github.com/mosaicoo/mosaicoo-kanban/commit/040fb2edc474a2da4082ff41aeadd064e10985a0))
* **ui:** swimlanes, dynamic grouping, selection and context menu ([226afca](https://github.com/mosaicoo/mosaicoo-kanban/commit/226afca63376f8285c5f47ab76ffd421434aa6a1))
* **ui:** keyboard drag and drop, ARIA, focus management, touch and visual polish ([33e09f5](https://github.com/mosaicoo/mosaicoo-kanban/commit/33e09f57ec11525ac786b7667c15d1111050c929))


### Bug Fixes

* **release:** enable provenance only in CI, not in `publishConfig` ([edf2c7a](https://github.com/mosaicoo/mosaicoo-kanban/commit/edf2c7a86763888600631552135e379728c95734))
* **release:** load the `MKB_VERSION` updater by module path ([f72e490](https://github.com/mosaicoo/mosaicoo-kanban/commit/f72e4901177a23dbb4e600db002fa1058e6f2362))
* **ui:** swimlane grid columns default to the same width as regular columns ([bb44857](https://github.com/mosaicoo/mosaicoo-kanban/commit/bb4485799a33e942f1f5fdca39577f0f0a98ef72))
* **ui:** real spacing between lane rows in the swimlane grid ([7791630](https://github.com/mosaicoo/mosaicoo-kanban/commit/7791630fbf4f42b8603822a38c9a8f03ef5815f3))
