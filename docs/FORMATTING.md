# Formatting-only maintenance

The `chore/readable-code-staging` branch is a formatting-only pass. It uses Prettier 3.6.2 with the repository configuration and excludes vendored libraries, fonts, images and generated assets.

The formatting workflow runs the same frontend regression and Firestore rules checks used by staging. The production release check is not part of this workflow because it expects production-generated SEO pages and production CSP configuration; those assumptions do not apply to this staging-only branch.

Do not merge this branch into production without reviewing the formatting diff and passing the production release workflow against the intended production build.
