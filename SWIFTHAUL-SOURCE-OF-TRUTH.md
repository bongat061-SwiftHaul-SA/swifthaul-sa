# SwiftHaul source of truth

## Active working baseline

- Active preview: https://bongat061-swifthaul-sa.github.io/swifthaul-sa-preview/
- Source repository: https://github.com/bongat061-SwiftHaul-SA/swifthaul-sa
- Canonical working branch: `staging/driver-dash-stages-boosts`
- Preview/publishing repository: https://github.com/bongat061-SwiftHaul-SA/swifthaul-sa-preview
- Publishing branch: `main`

## Rules

1. All Customer, Driver, and Company Admin application code changes must be made in the canonical source repository and branch above.
2. The preview repository is deployment infrastructure only. Do not independently edit application code in its generated output.
3. The preview workflow must always check out the canonical source branch. Alternate source refs are disabled to prevent accidental branch mixing.
4. Do not copy files from another branch into the canonical branch without first comparing dependencies and recording the change.
5. Before each preview deployment, run build, syntax, asset-reference, and feature-presence checks for all three applications.
6. A successful build is not proof of functional readiness. Critical user workflows must also be tested in the deployed preview.
7. Preserve a known-good commit before substantial changes. Record the commit, changed files, checks, and outstanding issues.
8. Do not modify production databases, DNS, Namhost files, or release settings as part of preview work unless explicitly authorized.

## Current status

The supplied preview URL is the agreed visual/functional baseline for the next recovery audit. The canonical source branch above is the editable source of that preview. This is a staging/testing environment, not a declaration of production readiness.
