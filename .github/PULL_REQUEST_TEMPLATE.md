<!-- Fill in the sections that apply. Description, motivation and testing are
     expected in every pull request. -->

## Description

<!-- What does this pull request change? -->

## Motivation

<!-- Why is the change needed? Which problem does it solve? -->

Closes #<!-- issue number, if any -->

## Type of change

- [ ] `fix`: bug fix, no API change
- [ ] `feat`: new feature, no breaking change
- [ ] `feat!` / `fix!`: breaking change (describe the impact below)
- [ ] `docs`, `refactor`, `test`, `chore`, `ci`: no change to the published runtime

## Breaking changes

<!-- What breaks, and how do users migrate? Otherwise write "None". -->

## Testing

<!-- How was the change verified? Paste relevant output. -->

- [ ] `npm test` (unit tests and public API guard-rail)
- [ ] `npm run e2e` (when the change is visible in the board or the designer)
- [ ] Checked in the browser (for UI changes): describe or attach a screenshot

## Checklist

- [ ] If the public API changed, `api-surface.spec.ts` is updated in this pull request.
- [ ] Affected documentation (`README.md`, `docs/`) is updated.
- [ ] Commits follow Conventional Commits and are signed off (`git commit -s`).
- [ ] The diff contains no secrets, credentials or real personal data.
- [ ] `CHANGELOG.md` is not edited by hand.
