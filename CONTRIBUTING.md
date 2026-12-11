# Contributing

Thank you for your interest in `mosaicoo-kanban`. This guide explains how to
propose changes.

## Before you start

- Read the [architecture overview](docs/architecture.md). Two rules are
  essential: the `core` entry point stays headless and dependency-free, and
  domain-specific behavior is expressed as configuration (JSON) and registered
  functions, never as code inside the library.
- For a large change, open an issue first to agree on the approach. Large pull
  requests without prior discussion may be declined.
- Do not report security problems in public issues. Follow
  [SECURITY.md](SECURITY.md).

## Workflow

1. Fork the repository and create a branch from `main`.
2. Make your change, following the standards below.
3. Run the linter, the build and the tests locally (see
   [Development](docs/development.md)).
4. Open a pull request against `main` and fill in the template.
5. CI runs on the pull request, and a maintainer reviews it before merging.

Pull requests from forks run CI without access to secrets, and they cannot
publish packages. Write access, releases and repository administration are
reserved to the maintainers.

## Standards

- **Commit messages** follow [Conventional Commits](https://www.conventionalcommits.org/)
  and are written in English: `feat(ui): ...`, `fix(core): ...`, `docs: ...`.
  Mark breaking changes with `!` after the type or with a `BREAKING CHANGE:`
  footer. The changelog is generated from these messages at release time, so
  do not edit `CHANGELOG.md`.
- **Developer Certificate of Origin.** Sign off every commit with
  `git commit -s`. The `Signed-off-by` line states that you have the right to
  submit the code under the project's license (see the
  [Developer Certificate of Origin](https://developercertificate.org/)).
- **Public API.** If you add, remove or rename an export, update
  `projects/kanban/src/api-surface.spec.ts` in the same commit and explain the
  change in the pull request.
- **Tests.** Add or update unit tests for behavior changes. Add an end-to-end
  test when the change is visible in the board or the designer.
- **Documentation.** Update the README or the guides in `docs/` when you change
  behavior, configuration options or public APIs. Documentation is written in
  American English.
- **Style.** Formatting follows `.prettierrc` and `.editorconfig`. Follow the
  conventions of the surrounding code.

## Dependencies

Add dependencies sparingly. Each new dependency is assessed for real need,
active maintenance, a permissive license compatible with MIT, known
vulnerabilities, bundle impact and supply-chain risk. The `core` entry point
must keep zero dependencies.

## License

By submitting a pull request, you agree that your contribution is licensed
under the project's [MIT License](LICENSE).
