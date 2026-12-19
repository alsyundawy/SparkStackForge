# Changelog

## 1.0.0
- Added unified control console for Nginx, Apache HTTP Server, PHP-FPM, Node.js, MySQL, DNS (dnsmasq), Local SSL CA, and Virtual Hosts.
- Implemented live config generators for `nginx.conf`, `httpd.conf`, `php.ini`, `my.cnf`, `init-mysql.sql`, `dnsmasq.conf`, `/etc/resolver/<tld>`, and OpenSSL SAN `.cnf` files.
- Added pure input validation and live port conflict detection with automated `node:test` coverage.
- Added Universal DMG Builder export (`jszip`) generating `build-universal-dmg.sh`, `Package.swift`, SwiftUI shell, LaunchAgents, and GitHub Actions `macos-14` workflow targeting macOS 12.0+ (`arm64` + `x86_64`).
- Added light and dark theme support with persistent `localStorage` state.
