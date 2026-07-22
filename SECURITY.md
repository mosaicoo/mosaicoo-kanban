# Política de Segurança

## Versões com suporte

O projeto está na série `0.x`. O suporte de segurança vale para a **última
versão minor publicada** no npm (`@mosaicoo/kanban`). Versões anteriores da
série `0.x` não recebem correções retroativas — atualize para a mais recente.

| Versão | Suporte |
|---|---|
| 0.3.x (mais recente) | ✅ |
| < 0.3 | ❌ |

## Como reportar uma vulnerabilidade

**Não abra uma issue pública** para falhas de segurança. Use o canal privado:

- **GitHub Security Advisories** (preferido):
  [reportar em privado](https://github.com/mosaicoo/mosaicoo-kanban/security/advisories/new).
  O relato fica visível só para os mantenedores até a correção ser publicada.
- Como alternativa, contato por e-mail ao mantenedor da Mosaicoo.
  <!-- PENDÊNCIA: confirmar/registrar o alias oficial (ex.: security@mosaicoo.tech)
       e substituir esta linha. -->

Inclua, se possível: versão afetada, entry point (`core`/`ui`/`adapters`/
`designer`), passos de reprodução e impacto. **Não** inclua segredos nem dados
reais de terceiros no relato.

## O que esperar

- **Confirmação** do recebimento em até 3 dias úteis.
- **Avaliação** e classificação de severidade; manteremos você informado.
- **Correção coordenada**: publicamos a correção e um advisory; o crédito ao
  relator é dado quando desejado.
- Pedimos **divulgação responsável**: não torne a falha pública antes da
  correção estar disponível.

## Escopo

Cobre o código deste repositório e o pacote `@mosaicoo/kanban` publicado no
npm. Vulnerabilidades em dependências de terceiros devem ser reportadas ao
projeto de origem — se afetarem este pacote, avise-nos para coordenarmos a
atualização.

O núcleo (`core`) é headless e sem dependências; ele não faz rede, storage nem
acesso a DOM. Persistência e contexto (permissões, tenant) são responsabilidade
do **host** que integra a biblioteca — a validação de autorização de dados não
é feita pelo produto.
