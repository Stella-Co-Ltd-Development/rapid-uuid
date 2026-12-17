# Contributing

## Issues

- Search existing issues before opening a new one and keep each issue focused on one problem or request.
- Use the provided issue forms. Include the Node.js version, operating system and architecture, and the exact package version or commit for bug reports.
- Include a minimal reproduction, the command that was run, the expected result, and the actual result. Do not include secrets, credentials, private data, or real production UUIDs.
- Feature requests should describe the use case, the proposed behavior, and any impact on the public API or supported Node.js versions.
- Performance reports must include the environment, benchmark command, and raw measurements. Do not report a single timing as a general guarantee.
- Report security vulnerabilities privately to the maintainers or through the repository's GitHub security advisory feature instead of opening a public issue.

## Pull requests

- Open a pull request against `main`, link the related issue, and keep the change focused. Separate unrelated refactors into their own pull request.
- Write commit messages in English using a short imperative subject, for example `fix: handle refill failure`. Keep commits small and logically grouped.
- Use `npm ci --ignore-scripts` for installing dependencies. Before requesting review, run:

  ```sh
  npm run check
  ```

  Run `npm run bench` as well when the change can affect generation or conversion performance.

- Add or update tests for behavior changes. The type tests and packed-tarball consumer checks must continue to pass.
- Update `README.md` and `CHANGELOG.md` when public behavior, package identity, supported Node.js versions, or distribution contents change.
- Preserve the approved generator implementation: `src/generator.ts` must keep producing the same JavaScript as the approved baseline after erased types and comments are removed. Do not edit the approved specification copy or weaken quality gates to make a check pass.
- Keep the package ESM-only, expose only the root named export `fastUUID(): string`, and do not add runtime dependencies.
- Do not commit `node_modules/`, `dist/`, `artifacts/`, local tarballs, or local documentation under `docs/dev/`.
- Do not run `npm publish` or change registry credentials as part of a contribution. Releases are handled separately by maintainers.
- Complete the pull request template and wait for the required checks and review approval before merging.
