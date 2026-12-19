# Documentation Notes

## Architecture
- `src/types/stack.ts`: Strongly typed schema for services, virtual hosts, DNS records, SSL certificates, Node.js apps, MySQL databases/users, and DMG build settings.
- `src/utils/validation.ts`: Pure validation helpers (domain/wildcard, port, absolute path, DNS record values, SQL identifiers, bundle ID) and port conflict detector.
- `src/utils/stackGenerators.ts`: Pure deterministic generators for server configs, SQL setup scripts, OpenSSL scripts, LaunchAgent plists, SwiftPM macOS 12+ universal scaffold, and DMG build pipeline.
- `src/utils/dmgExporter.ts`: Browser ZIP archiver powered by `jszip`.
- `src/components/*`: Modular view components adhering to WCAG AA contrast, tabular numerals, and dual-theme Tailwind CSS v4 tokens.

## Platform Note
Because this web application runs in a browser/Linux container, final compilation, code signing, notarization, and `hdiutil` `.dmg` creation execute on macOS 12+ (or via the included `.github/workflows/build-macos-dmg.yml` workflow on `macos-14`).
