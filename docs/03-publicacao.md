# mosaicoo-kanban — Publicação (F6)

Pipeline de release de `@mosaicoo/kanban`, GitHub Pages do playground e o
plugin de Module Federation. Herdado do `@mosaicoo/svg-engine`, com as lições
dele já incorporadas.

> **Licença**: Apache-2.0 (padrão Mosaicoo, mesma do `@mosaicoo/svg-engine`).
> `LICENSE` na raiz e em `projects/kanban/` (o ng-packagr o inclui no pacote);
> `"license": "Apache-2.0"` no `package.json`.

## 1. Versionamento

A versão publicável mora em `projects/kanban/package.json` (a raiz é
`private`). `standard-version` (`.versionrc.js`) faz o bump por conventional
commits e **propaga para a constante `MKB_VERSION`** (`core/.../version.ts`) —
`board`/`MKB_VERSION` em runtime == versão do pacote (o gate de saúde exige
essa igualdade).

```bash
npm run release:dry                    # pré-visualiza bump + CHANGELOG
npm run release -- --release-as 0.1.0  # 1ª publicação sugerida (pré-1.0)
git push --follow-tags origin main     # dispara o Release (tag vX.Y.Z)
```

## 2. Publicação no npm (Trusted Publishing / OIDC)

`.github/workflows/release.yml` dispara na tag `v*.*.*` e faz:
build:release → test → e2e → **gate de saúde** → `npm publish dist/kanban`.

- **Sem `NPM_TOKEN` no repo**: usa OIDC (`id-token: write`) + provenance.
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

1. `exports` map resolve os 4 entry points (`.`/`core`/`ui`/`adapters`) +
   `./styles/*.css`;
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
Receituário: copiar o `plugin-business-v21` (Angular 21 AOT; `webpack.config.js`
com `scriptType` clássico + `shared` singleton de `@angular/*`+`@angular/cdk`
+rxjs; `deploy-to-host.js`). O plugin liga adapter (API Mosaicoo), contexto de
tenant e tokens de tema; o produto continua sem conhecer o host.
