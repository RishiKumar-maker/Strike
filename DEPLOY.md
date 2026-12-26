# Deploy (GitHub Pages)
1. Change the version in `src/build.js` and `sw.js` (they must match).
2. Push everything except `tests/` to the repository, then Settings → Pages → deploy from branch.
3. Open the https address twice, then try Add to Home Screen.
4. When a release is signed off: `git tag v1.0.0 && git push --tags`.
