# mosaicoo-kanban — Publicação

Pipeline de release de `@mosaicoo/kanban`, GitHub Pages do playground e o
plugin de Module Federation. Herdado do `@mosaicoo/svg-engine`, com as lições
dele já incorporadas.

> **Licença**: MIT (padrão dos projetos abertos da Mosaicoo). Versões publicadas até a 0.4.0 e a linha `0.3.x` já publicada permanecem sob Apache-2.0.
> `LICENSE` na raiz e em `projects/kanban/` (o ng-packagr o inclui no pacote);
> `"license": "MIT"` no `package.json`.

## 1. Versionamento

A versão publicável mora em `projects/kanban/package.json` (a raiz é
`private`). `standard-version` (`.versionrc.js`) faz o bump por conventional
commits e **propaga para a constante `MKB_VERSION`** (`core/.../version.ts`) —
`board`/`MKB_VERSION` em runtime == versão do pacote (o gate de saúde exige
essa igualdade).

```bash
npm run release:dry                     # pré-visualiza bump + CHANGELOG
npx standard-version --release-as 0.3.0 # bump + CHANGELOG + commit + tag vX.Y.Z
git push origin main                    # empurra o commit de release
git push origin v0.3.0                  # empurra a TAG (dispara o Release)
```

> ⚠️ **Duas armadilhas provadas em release** (não são estilo, quebram de fato):
> - Use `npx standard-version --release-as X.Y.Z`, **não** `npm run release --
>   --release-as X.Y.Z`: o npm engole a flag e o standard-version cai no bump
>   automático (gerou 0.0.2 e 0.1.1 errados). 
> - Empurre a tag **nominalmente**, **nunca** `git push --follow-tags`: a
>   `v0.1.0` é anotada e ancestral da `main`, então seria arrastada junto e
>   dispararia um Release de versão já publicada (o publish falha).
> - Se o próprio `release.yml` precisar de correção, **mova a tag** para o
>   commit do fix (o Actions roda a árvore da TAG, não da `main`).
> - Não cite cores hex com `#` na mensagem de commit: o conventional-changelog
>   as lê como referência de issue e polui o CHANGELOG com links inexistentes.

### 1.1 Linhas de manutenção (`release/<major>.<minor>.x`)

A `main` acompanha o Angular mais novo. Quando a `main` troca de linha Angular
(21 → 22 na 0.4.0), a linha anterior ganha uma **branch de manutenção** cortada
da última tag dela — `release/0.3.x` nasceu da `v0.3.1`. Nessa branch,
`projects/kanban/package.json` tem `publishConfig.tag = "angular-21"`: todo
`0.3.N` publicado dali sai sob a dist-tag **`angular-21`** e **não** toma a
`latest`, que pertence à linha da `main`. Semver 0.x já protege o consumidor
(`^0.3.0` é `<0.4.0`); a dist-tag protege quem instala sem versão.

O `release.yml` da própria branch publica normalmente: cortar `v0.3.N` nela e
empurrar a tag nominalmente. É o caminho de correções para hosts ainda no
Angular 21 — inclusive o `plugin-kanban-v21`, enquanto o `mosaicoo-front-end`
não migrar (o Native Federation exige a mesma versão exata do Angular).
Instalação explícita da linha: `npm i @mosaicoo/kanban@angular-21`.
Mesmo receituário da `release/0.2.x` do `@mosaicoo/svg-engine`.

## 2. Publicação no npm (Trusted Publishing / OIDC)

`.github/workflows/release.yml` dispara na tag `v*.*.*` (Node 24) e faz:
**atualizar npm → `npm ci` → build:release → test → e2e → gate de saúde →
`npm publish dist/kanban`**.

- **Sem `NPM_TOKEN` no repo**: usa OIDC (`id-token: write`) + provenance.
- **npm ≥ 11.5.1 fixado (`npm install -g npm@11`)**: o Node 24 já traz npm 11, mas o passo fica como guarda — um runner com npm 10,
  que **não** troca o token OIDC do GitHub por credencial do registro — o
  publish sai sem autenticação e o registro responde **E404** ("not in this
  registry"), não 401 (a assinatura de provenance ainda acontece, o que
  disfarça a causa). Fixamos o **major** (não `npm@latest`): cada release
  rodaria no npm da semana, e foi assim que a mudança de formato do
  `npm pack --json` (array no npm 10 → objeto `{"<pacote>": {…}}` no 11+)
  derrubou o gate no meio de uma publicação. O `health-gate.mjs` aceita os
  dois envelopes.
- **Pré-requisito (uma vez)**: no npm, configurar `@mosaicoo/kanban` como
  *Trusted Publisher* apontando para `mosaicoo/mosaicoo-kanban` +
  `.github/workflows/release.yml`. O escopo `@mosaicoo` precisa existir e o
  publicador ter permissão. Enquanto isso não existe, o publish falha de
  forma segura (nada é publicado).

### Empacotamento (lições do svg-engine)

- **Só compilado, `.map` strip, NÃO minificar** — `build:release` roda
  `ng build kanban` + `strip-maps.mjs` (remove `.map` e refs de
  `sourceMappingURL`). Minificar o FESM quebrou o svg-engine 0.1.0 (escape de
  `ɵ` → Linker → JIT); aqui não minificamos.
- **Build ANTES de testar** no CI (a ordem já está correta caso um spec passe
  a importar o `dist`).

## 3. Gate de saúde (nunca publicar versão quebrada)

`npm run health-gate` (`scripts/health-gate.mjs`) valida o **pacote real**,
não só o build — roda no CI (a cada push) e no `release.yml` antes do publish:

1. `exports` map resolve os 5 entry points (`.`/`core`/`ui`/`adapters`/
   `designer`) + `./styles/*.css`;
2. tarball **sem `.map`**, com FESM (`.mjs`) e typings (`.d.ts`);
3. **runtime**: importa o FESM do `core` e roda `createBoard` + `moveItem` +
   `validateConfig`; confere `MKB_VERSION == package.version`;
4. instala o `.tgz` num projeto temporário e resolve `@mosaicoo/kanban/core`.

> A camada mais profunda (consumir a `ui` num app Angular real, como o
> `svgengine-test-npm`) fica como próximo reforço — o gate atual já barra as
> quebras mais prováveis (bundle inutilizável, `.map` vazando, exports
> quebrado).

## 4. Playground no GitHub Pages

`.github/workflows/pages.yml` (push na `main`) builda o playground com
`--base-href /mosaicoo-kanban/`, copia `index.html → 404.html` (deep-links de
SPA) e publica via `deploy-pages`. URL:
`https://mosaicoo.github.io/mosaicoo-kanban/`. Ativar Pages = *source:
GitHub Actions* nas Settings do repo.

## 5. Plugin de Module Federation (encadeado — pós-publish)

O `plugin-kanban-v21` vive no repo **separado** `mosaicoo-plugins` (não neste),
consumindo `@mosaicoo/kanban` **do npm** — portanto só depois da 1ª publicação.
Já existe e está atualizado para a **0.3.0**. Feito no modelo do
`plugin-business-v21` (Angular 21 AOT; `webpack.config.js` com `scriptType`
clássico; `deploy-to-host.js`), expõe **dois** módulos federados:

- `./PluginKanbanModule` — o board em runtime;
- `./PluginKanbanDesignerModule` — a tela de design (chunk e Material só descem
  para quem monta esta tela).

`shared` singleton cobre `@angular/core|common|forms|platform-browser` + `rxjs`.
⚠️ `@angular/cdk` e `@angular/material` **não** entram no share scope: a chave
sem barra final só casa com o import exato do pacote, e o Angular importa
subcaminhos (`@angular/cdk/drag-drop`, `@angular/material/menu`) — eles vão
**bundlados** no remote. O plugin liga adapter (API Mosaicoo), contexto de
tenant e tokens de tema; o produto continua sem conhecer o host.
