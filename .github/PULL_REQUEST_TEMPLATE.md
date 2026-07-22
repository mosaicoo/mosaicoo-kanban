<!-- Preencha o que se aplica ao seu tipo de mudança. Seções irrelevantes
     podem ser removidas, mas descrição, motivação e testes são esperados. -->

## O que muda

<!-- Descrição clara da alteração. -->

## Motivação

<!-- Por que esta mudança é necessária? Qual problema resolve? -->

Closes #<!-- número da issue, se houver -->

## Tipo

- [ ] `fix` — correção de bug (sem quebra de API)
- [ ] `feat` — nova funcionalidade (sem quebra de API)
- [ ] `feat!` / `fix!` — **breaking change** (descreva o impacto abaixo)
- [ ] `docs` / `chore` / `refactor` / `test` — sem efeito no runtime publicado

## Breaking changes

<!-- Se houver, descreva o que quebra e o caminho de migração. Senão: "Nenhuma". -->

## Evidência de testes

<!-- Como foi verificado? Cole a saída relevante. -->

- [ ] `npm test` (unitários + guard-rail de API)
- [ ] `npm run e2e` (quando a mudança é observável no board/designer)
- [ ] Verificado no navegador (quando é UI) — descreva ou anexe screenshot

## Checklist

- [ ] A superfície pública mudou? Então `api-surface.spec.ts` foi atualizado no MESMO PR.
- [ ] Documentação afetada foi atualizada (`README`, `docs/`).
- [ ] Commits seguem Conventional Commits (`feat(scope):`, `fix(scope):`, `!` p/ breaking).
- [ ] Sem segredos, credenciais ou dados reais no diff.
- [ ] O CHANGELOG é gerado no release (standard-version) — não editar à mão.
