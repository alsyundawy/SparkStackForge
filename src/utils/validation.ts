import type {
  DnsRecordType,
  NodeApp,
  PortConflict,
  StackService,
  ValidationResult,
} from '../types/stack';

const DOMAIN_PATTERN =
  /^(?:\*\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})$/i;

const IPV4_PATTERN =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

const IPV6_PATTERN = /^(?:::1|[0-9a-fA-F:]{2,39})$/;

const DB_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

const BUNDLE_ID_PATTERN = /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+){2,}$/;

const UNSAFE_CONTROL_CHARS = /[\r\n\0]/;

export function validateDomain(domain: string, allowWildcard = false): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(domain)) {
    return { valid: false, error: 'Domain name contains invalid control characters.' };
  }
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, error: 'Domain name is required.' };
  }
  if (!allowWildcard && trimmed.startsWith('*.')) {
    return { valid: false, error: 'Wildcard prefix (*.) is not allowed here.' };
  }
  if (!DOMAIN_PATTERN.test(trimmed)) {
    return { valid: false, error: 'Enter a valid domain such as app.test.' };
  }
  return { valid: true };
}

export function validatePort(port: number): ValidationResult {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { valid: false, error: 'Port must be an integer between 1 and 65535.' };
  }
  return { valid: true };
}

export function validateAbsolutePath(path: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(path)) {
    return { valid: false, error: 'Path contains invalid control characters.' };
  }
  const trimmed = path.trim();
  if (!trimmed) {
    return { valid: false, error: 'Directory path is required.' };
  }
  if (!trimmed.startsWith('/')) {
    return { valid: false, error: 'Use an absolute macOS path starting with /.' };
  }
  if (trimmed.split('/').some((segment) => segment === '..')) {
    return { valid: false, error: 'Path must not contain parent traversal (..).' };
  }
  if (/[;&|`$"'<>]/.test(trimmed)) {
    return { valid: false, error: 'Path contains unsupported shell or config characters.' };
  }
  return { valid: true };
}

export function validateDnsValue(type: DnsRecordType, value: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(value)) {
    return { valid: false, error: 'Record value contains invalid control characters.' };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: 'Record value is required.' };
  }
  if (type === 'A' && !IPV4_PATTERN.test(trimmed)) {
    return { valid: false, error: 'A record must be a valid IPv4 address.' };
  }
  if (type === 'AAAA' && !IPV6_PATTERN.test(trimmed)) {
    return { valid: false, error: 'AAAA record must be a valid IPv6 address (e.g. ::1).' };
  }
  if (type === 'CNAME' && !DOMAIN_PATTERN.test(trimmed.toLowerCase())) {
    return { valid: false, error: 'CNAME target must be a valid domain name.' };
  }
  if (type === 'MX' && !/^\d{1,5}\s+[a-z0-9.-]+\.[a-z]{2,24}$/i.test(trimmed)) {
    return { valid: false, error: 'MX record must include priority and host (e.g. 10 mail.test).' };
  }
  return { valid: true };
}

export function validateDbIdentifier(name: string): ValidationResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, error: 'Identifier is required.' };
  }
  if (!DB_NAME_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'Start with a letter; use only letters, numbers, and underscores.',
    };
  }
  return { valid: true };
}

export function validateBundleId(bundleId: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(bundleId)) {
    return { valid: false, error: 'Bundle identifier contains invalid characters.' };
  }
  const trimmed = bundleId.trim();
  if (!BUNDLE_ID_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'Use reverse-DNS notation such as com.sparkstackforge.macos.',
    };
  }
  return { valid: true };
}

const GITHUB_REPO_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;

export function validateGithubRepo(repo: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(repo)) {
    return { valid: false, error: 'Repository name contains invalid control characters.' };
  }
  const trimmed = repo.trim();
  if (!trimmed) {
    return { valid: false, error: 'GitHub repository (owner/repo) is required.' };
  }
  if (trimmed.includes('..') || !GITHUB_REPO_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'Use owner/repo format such as sparkstackforge/sparkstackforge.',
    };
  }
  return { valid: true };
}

const NPM_PACKAGE_PATTERN =
  /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

export function validatePackageName(name: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(name)) {
    return { valid: false, error: 'Package name contains invalid control characters.' };
  }
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 214) {
    return { valid: false, error: 'Enter a valid package name (1–214 characters).' };
  }
  if (!NPM_PACKAGE_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'Use lowercase npm/Yarn format such as axios or @types/node.',
    };
  }
  return { valid: true };
}

export function validatePasswordStrength(password: string): ValidationResult {
  if (UNSAFE_CONTROL_CHARS.test(password)) {
    return { valid: false, error: 'Password cannot contain newline or null characters.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  return { valid: true };
}

export function detectPortConflicts(
  services: StackService[],
  nodeApps: NodeApp[]
): PortConflict[] {
  const map = new Map<
    number,
    Array<{ id: string; name: string; kind: 'service' | 'node' }>
  >();

  for (const service of services) {
    if (service.status !== 'running' || service.id === 'ssl' || service.id === 'node') {
      continue;
    }
    const existing = map.get(service.port) ?? [];
    existing.push({ id: service.id, name: service.name, kind: 'service' });
    map.set(service.port, existing);

    if (service.sslPort) {
      const sslExisting = map.get(service.sslPort) ?? [];
      sslExisting.push({
        id: `${service.id}-ssl`,
        name: `${service.name} (HTTPS)`,
        kind: 'service',
      });
      map.set(service.sslPort, sslExisting);
    }
  }

  for (const app of nodeApps) {
    if (app.status !== 'running') {
      continue;
    }
    const existing = map.get(app.port) ?? [];
    existing.push({ id: app.id, name: app.name, kind: 'node' });
    map.set(app.port, existing);
  }

  const conflicts: PortConflict[] = [];
  for (const [port, list] of map.entries()) {
    if (list.length > 1) {
      conflicts.push({ port, services: list });
    }
  }

  return conflicts.sort((a, b) => a.port - b.port);
}
