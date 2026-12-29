# Adaptive Panel versioning and release contract

Adaptive Panel follows **Semantic Versioning 2.0.0**. `package.json` is the canonical version source for a release; all other version-bearing files must agree with it before artifacts can be produced.

## Public compatibility surface

The public compatibility contract includes:

- the public UUID `adaptive-panel@mykesarria`;
- persisted settings keys and their meaning;
- the `panel-profiles-json` document format and migration behavior;
- documented user-visible behavior of panel geometry, style, interactions and global options;
- upgrade behavior and preservation of existing preferences;
- documented Cinnamon/session compatibility;
- the distributed GitHub and Cinnamon Spices package formats.

Internal TypeScript class boundaries are not a public API unless explicitly documented as such.

## Version increments

- **MAJOR**: incompatible change to the public compatibility surface, including a UUID/namespace break or a settings/profile migration that cannot preserve the previous contract.
- **MINOR**: backwards-compatible user feature, supported-platform capability, packaging/publication capability, or substantial compatible architectural capability shipped as part of a release.
- **PATCH**: backwards-compatible bug fix, translation correction, documentation correction, or small maintenance change that does not add a new public capability.

Pre-releases use normal SemVer identifiers, for example `3.6.0-beta.1` and `3.6.0-rc.1`. Build metadata is permitted by SemVer but is not used for ordinary published releases.

## Release immutability

A published version is immutable. Changing any distributed byte requires a new version. Release artifacts and their SHA-256 manifests are generated together and must not be edited after publication.

## Automated release gate

`python3 tools/release_check.py source` validates the source tree before build. It checks exact version agreement across package metadata, lockfile, Cinnamon metadata, installer, changelog, documentation and publication roadmap, plus the previous baseline stored in `BUILD.json` generation metadata.

`python3 tools/release_check.py artifacts` validates generated artifact names, embedded versions and SHA-256 manifests.

A tag build must use `v<package-version>` exactly. GitHub Actions runs the same contracts used locally; it does not silently rewrite versions or publish a release automatically.
