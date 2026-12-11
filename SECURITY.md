# Security Policy

## Supported versions

`mosaicoo-kanban` is distributed as `@mosaicoo/kanban` on npm. While the
project is in the `0.x` series, security fixes are released for the latest
published minor version. Fixes may also be released on a maintenance line for
a previous Angular major, at the maintainers' discretion.

| Version | Supported |
|---|---|
| Latest `0.x` minor | ✅ |
| Older versions | ❌ |

## Reporting a vulnerability

**Do not open a public issue for a security problem.**

Report vulnerabilities privately through GitHub:

1. Open the [Security tab](https://github.com/mosaicoo/mosaicoo-kanban/security)
   of this repository.
2. Choose **Report a vulnerability**.
3. Describe the problem, the affected version and the steps to reproduce it.

The report creates a private advisory that only you and the maintainers can
see.

Include, when possible:

- the affected version and entry point (`core`, `ui`, `adapters` or
  `designer`);
- the Angular version and the browser;
- a minimal board configuration or code that reproduces the problem;
- the impact you expect.

Do not include secrets, credentials or real personal data in the report.

## What to expect

- An acknowledgment within 3 business days.
- An assessment of the report and its severity. We will keep you informed.
- A coordinated fix and a published advisory. Reporters are credited when
  they wish.

Please do not disclose the problem publicly before a fix is available.

## Scope

This policy covers the code in this repository and the `@mosaicoo/kanban`
package. Vulnerabilities in third-party dependencies should be reported to
those projects. If one affects this package, let us know so that we can update
it.

## Security considerations for applications

- **Trusted registry content.** Icon values registered as `icon:<name>` that
  start with `<`, and the HTML returned by `renderer:<name>` functions, are
  inserted without Angular sanitization. Register only content that your
  application controls, and escape any item data used to build it. Icon names
  that are not registered, and all other configuration and item values, are
  rendered as text or bound through Angular's sanitization.
- **Configuration from storage.** Validate configurations loaded from a
  database or an API with `validateConfig` before creating a board.
- **Authorization.** The library has no notion of users or tenants. Permission
  checks supplied through `host.can` only control the user interface. Your
  backend must authorize every change it receives through the adapter.
- **Network and storage.** The `core` entry point does not access the network,
  the DOM or browser storage. `RestKanbanAdapter` sends requests only to the
  URLs and with the headers that your application provides.
  `LocalStorageKanbanAdapter` stores the board in `localStorage` under the key
  that your application provides.
