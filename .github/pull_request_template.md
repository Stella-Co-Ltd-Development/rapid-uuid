## Summary

Describe the problem and the change in one or two sentences.

## Related issue

Closes #

## Changes

-

## Validation

- [ ] `npm ci --ignore-scripts` completed
- [ ] `npm run check` passed
- [ ] `npm run bench` passed when the change can affect performance
- [ ] Tests were added or updated for behavior changes

## Checklist

- [ ] The change is focused and commit messages are in English
- [ ] Public API remains the root named export `fastUUID(): string`
- [ ] No runtime dependencies or extra package exports were added
- [ ] `src/generator.ts` remains equivalent to the approved generator
- [ ] Quality gates and tests were not weakened or skipped
- [ ] Documentation and changelog were updated when needed
- [ ] No `node_modules/`, `dist/`, `artifacts/`, tarballs, `docs/dev/`, or secrets are included
- [ ] No `npm publish` or registry credential changes are included
