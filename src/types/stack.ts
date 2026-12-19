export type ServiceId =
  | 'apache'
  | 'nginx'
  | 'php'
  | 'node'
  | 'mysql'
  | 'dns'
  | 'ssl';

export type ServiceStatus = 'running' | 'stopped' | 'error';

export type WebEngine = 'apache' | 'nginx' | 'proxy';

export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT';

export type KeyAlgorithm = 'ECDSA-P256' | 'RSA-2048' | 'RSA-4096';

export type CertStatus = 'valid' | 'expiring' | 'revoked';

export type NavSection =
  | 'overview'
  | 'vhosts'
  | 'dns'
  | 'ssl'
  | 'node'
  | 'mysql'
  | 'configs'
  | 'dmg';

export interface StackService {
  id: ServiceId;
  name: string;
  subtitle: string;
  status: ServiceStatus;
  version: string;
  availableVersions: string[];
  port: number;
  sslPort?: number;
  autoStart: boolean;
  pid: number | null;
  memoryMb: number;
  cpuPercent: number;
  configPath: string;
  dataPath: string;
  logLines: string[];
}

export interface VirtualHost {
  id: string;
  domain: string;
  aliases: string[];
  engine: WebEngine;
  documentRoot: string;
  phpVersion: string;
  proxyTargetPort?: number;
  sslEnabled: boolean;
  sslCertId?: string;
  forceHttps: boolean;
  http2: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface DnsRecord {
  id: string;
  host: string;
  type: DnsRecordType;
  value: string;
  ttl: number;
  enabled: boolean;
  comment: string;
}

export interface SslCertificate {
  id: string;
  commonName: string;
  sans: string[];
  algorithm: KeyAlgorithm;
  issuedAt: string;
  expiresAt: string;
  status: CertStatus;
  trustedInKeychain: boolean;
  serial: string;
}

export interface NodeApp {
  id: string;
  name: string;
  framework: 'Express' | 'Next.js' | 'Fastify' | 'Vite' | 'NestJS';
  nodeVersion: string;
  directory: string;
  entryCommand: string;
  port: number;
  status: ServiceStatus;
  domain?: string;
  envPairs: Array<{ key: string; value: string }>;
}

export interface MysqlDatabase {
  id: string;
  name: string;
  charset: 'utf8mb4' | 'utf8mb3' | 'latin1';
  collation: string;
  sizeMb: number;
  tablesCount: number;
  createdAt: string;
}

export interface MysqlUser {
  id: string;
  username: string;
  host: string;
  databases: string[];
  privileges: 'ALL PRIVILEGES' | 'READ & WRITE' | 'READ ONLY';
  authPlugin: 'caching_sha2_password' | 'mysql_native_password';
}

export interface DmgBuildConfig {
  appName: string;
  bundleId: string;
  version: string;
  buildNumber: string;
  minMacOS: '12.0' | '13.0' | '14.0';
  architectures: 'universal' | 'arm64' | 'x86_64';
  volumeName: string;
  signingIdentity: string;
  notarize: boolean;
  compression: 'UDZO' | 'ULFO' | 'UDBZ';
  includeHomebrewFallback: boolean;
  installLaunchAgents: boolean;
  defaultTld: string;
  rootPath: string;
  includeSampleSite: boolean;
}

export interface RootCaConfig {
  commonName: string;
  organization: string;
  country: string;
  validityYears: number;
  trustedInSystemKeychain: boolean;
  certPath: string;
}

export interface StackState {
  services: StackService[];
  vhosts: VirtualHost[];
  dnsRecords: DnsRecord[];
  certificates: SslCertificate[];
  rootCa: RootCaConfig;
  nodeApps: NodeApp[];
  databases: MysqlDatabase[];
  mysqlUsers: MysqlUser[];
  dmgConfig: DmgBuildConfig;
  mysqlSettings: {
    bindAddress: string;
    maxConnections: number;
    innodbBufferPoolMb: number;
    slowQueryLog: boolean;
    sqlMode: string;
  };
  phpSettings: {
    memoryLimit: string;
    uploadMaxFilesize: string;
    postMaxSize: string;
    maxExecutionTime: number;
    displayErrors: boolean;
    opcacheEnabled: boolean;
    xdebugEnabled: boolean;
    timezone: string;
  };
  dnsSettings: {
    tld: string;
    listenAddress: string;
    upstreamServers: string[];
    wildcardEnabled: boolean;
    cacheSize: number;
  };
}

export interface PortConflict {
  port: number;
  services: Array<{ id: string; name: string; kind: 'service' | 'node' }>;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}
