import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';

const repoRoot = path.resolve(__dirname, '../..');
const contractPath = path.join(repoRoot, 'docs/api-contract.md');
const openApiPath = path.join(repoRoot, 'docs/openapi.yaml');

function toOpenApiPath(contractPathStr: string): string {
  return contractPathStr.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

const contractMd = fs.readFileSync(contractPath, 'utf8');
const contractEndpoints = new Set<string>();

// Match rows in the Endpoints table: | 1 | `GET` | `/health` | ...
const rowRegex = /^\|\s*\d+\s*\|\s*`(GET|POST|PUT|PATCH|DELETE)`\s*\|\s*`([^`]+)`\s*\|/gm;
for (const match of contractMd.matchAll(rowRegex)) {
  const method = match[1].toUpperCase();
  const normalizedPath = toOpenApiPath(match[2].trim());
  contractEndpoints.add(`${method} ${normalizedPath}`);
}

const openApiDoc = yaml.parse(fs.readFileSync(openApiPath, 'utf8')) as {
  paths?: Record<string, Record<string, unknown>>;
};

const openApiEndpoints = new Set<string>();
const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);

for (const [p, operations] of Object.entries(openApiDoc.paths ?? {})) {
  for (const method of Object.keys(operations)) {
    if (httpMethods.has(method.toLowerCase())) {
      openApiEndpoints.add(`${method.toUpperCase()} ${p}`);
    }
  }
}

const missingInOpenApi = [...contractEndpoints].filter((e) => !openApiEndpoints.has(e));
const extraInOpenApi = [...openApiEndpoints].filter((e) => !contractEndpoints.has(e));

if (missingInOpenApi.length > 0 || extraInOpenApi.length > 0) {
  console.error('Contract drift detected between docs/api-contract.md and docs/openapi.yaml!');
  if (missingInOpenApi.length > 0) {
    console.error('  Missing in openapi.yaml:', missingInOpenApi);
  }
  if (extraInOpenApi.length > 0) {
    console.error('  Extra in openapi.yaml:', extraInOpenApi);
  }
  process.exit(1);
}

console.log(`Contract check passed: ${contractEndpoints.size} endpoints match between api-contract.md and openapi.yaml.`);

