# Contribuindo com o mosaicoo-kanban

Obrigado pelo interesse. Este é um produto da [Mosaicoo](https://github.com/mosaicoo),
mantido em código aberto sob a licença Apache-2.0. Contribuições são bem-vindas
dentro das diretrizes abaixo.

## Antes de começar

- Leia a **arquitetura**: [docs/01-arquitetura.md](docs/01-arquitetura.md). Duas
  regras inegociáveis: o `core` é **headless e sem dependências** (nenhuma
  regra de negócio entra nele) e **domínio é dado** (JSON serializável), nunca
  código no produto.
- Para mudanças grandes, **abra uma issue antes** e alinhe a proposta. PRs
  grandes sem discussão prévia podem ser recusados.
- Bugs de **segurança** não vão para issue pública — ver [SECURITY.md](SECURITY.md).

## Fluxo de contribuição

1. Faça um **fork** e crie um branch a partir de `main`.
2. Desenvolva seguindo os padrões do projeto (abaixo).
3. Garanta que **build, testes e lint** passam localmente.
4. Abra um **Pull Request** contra `main`, preenchendo o template.
5. O PR passa por **CI automatizado** e **revisão humana** antes do merge.
   Ninguém faz merge do próprio PR como única aprovação.

Contribuidores externos operam por fork: PRs de fork **não** têm acesso a
secrets nem à publicação. Acesso de escrita, publicação e administração são
exclusivos dos mantenedores da Mosaicoo.

## Padrões

- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/) —
  `feat(scope):`, `fix(scope):`, `docs:`, `chore:`, `!` para breaking change.
  O CHANGELOG é gerado a partir deles no release; **não edite o CHANGELOG à mão**.
- **Assinatura de origem (DCO)**: todo commit deve ser assinado com
  `git commit -s`, que adiciona `Signed-off-by:` — sua declaração de que tem o
  direito de contribuir aquele código sob a licença do projeto (ver
  [Developer Certificate of Origin](https://developercertificate.org/)).
- **API pública**: se mudar a superfície exportada, atualize
  `projects/kanban/src/api-surface.spec.ts` **no mesmo commit**. O guard-rail
  falha de propósito para forçar a decisão de semver.
- **Estilo**: Prettier (`.prettierrc`) e as convenções do código ao redor.

## Comandos

```bash
npm ci                 # instalação determinística (usa o lockfile)
npm run build          # builda a biblioteca (dist/kanban)
npm test               # unitários + guard-rail de API
npm run e2e            # end-to-end (Playwright) — sobe o playground
npm start              # serve o playground para inspeção manual
npm run health-gate    # valida o pacote real (estrutura + runtime)
```

## Novas dependências

Adicione dependências com parcimônia. Toda nova dependência é avaliada por:
necessidade real, manutenção ativa, licença compatível (permissiva), ausência
de vulnerabilidades, impacto no bundle e risco de cadeia de suprimentos. O
`core` continua com **zero dependências** — isso não se negocia.

## Licença da sua contribuição

Ao enviar um PR, você concorda que sua contribuição é licenciada sob a
**Apache-2.0** do projeto, e confirma (via `Signed-off-by`) que tem o direito
de fazê-lo. Ver [LICENSE](LICENSE).
