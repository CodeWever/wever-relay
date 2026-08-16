import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const handlerPath = resolve(".aws-sam/local/handler.mjs");
const zipPath = resolve(".aws-sam/local/relay-lambda.zip");
const handlerSource = readFileSync(handlerPath, "utf8");

const probeSource = `
const module = await import(${JSON.stringify(pathToFileURL(handlerPath).href)});
const context = { callbackWaitsForEmptyEventLoop: true };
const response = await module.handler({
  httpMethod: "GET",
  path: "/demo",
  headers: {},
  body: null,
  isBase64Encoded: false
}, context);
process.stdout.write(JSON.stringify({
  handlerType: typeof module.handler,
  statusCode: response.statusCode,
  contentType: response.headers?.["content-type"],
  body: response.body,
  callbackWaitsForEmptyEventLoop: context.callbackWaitsForEmptyEventLoop
}));
`;
const probe = spawnSync(process.execPath, ["--input-type=module", "--eval", probeSource], {
  encoding: "utf8",
  env: {}
});
if (probe.status !== 0) throw new Error(`Pure ESM Lambda import failed:\n${probe.stderr}`);

const result = JSON.parse(probe.stdout);
if (result.handlerType !== "function") throw new Error("The Lambda bundle does not export handler as a function");
if (result.statusCode !== 200) throw new Error(`GET /demo returned ${result.statusCode}`);
if (result.contentType !== "text/html; charset=utf-8") throw new Error("GET /demo returned an unexpected content type");
if (!result.body.includes("<h1>Wever Relay</h1>")) throw new Error("GET /demo did not return the expected safe HTML");
if (!result.body.includes('<input id="access-key" type="password" autocomplete="off" required>')) throw new Error("GET /demo did not return the empty access-key field");
if (/<input id="access-key"[^>]*\bvalue\s*=/i.test(result.body)) throw new Error("GET /demo embeds an access-key value");
if (result.callbackWaitsForEmptyEventLoop !== false) throw new Error("The Lambda handler did not disable empty-event-loop waiting");

assertNoCredential("Lambda bundle", handlerSource);
assertNoCredential("demo HTML", result.body);

const entries = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
if (entries.length !== 1 || entries[0] !== "handler.mjs") throw new Error(`Lambda ZIP entries are not exactly [handler.mjs]: ${JSON.stringify(entries)}`);
const zippedHandler = execFileSync("unzip", ["-p", zipPath, "handler.mjs"], { maxBuffer: 5 * 1024 * 1024 });
if (!zippedHandler.equals(readFileSync(handlerPath))) throw new Error("The zipped handler differs from the validated handler");

const zipSha256 = createHash("sha256").update(readFileSync(zipPath)).digest("hex");
console.log(`Lambda package validation passed: clean ESM import, handler export, GET /demo, credential scan, and one-file ZIP; ${statSync(zipPath).size} bytes; SHA-256 ${zipSha256}.`);

function assertNoCredential(label, content) {
  const credentialPatterns = [
    /AKIA[0-9A-Z]{16}/,
    /ASIA[0-9A-Z]{16}/,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@/i
  ];
  if (credentialPatterns.some((pattern) => pattern.test(content))) throw new Error(`${label} contains a credential-shaped value`);
  const assignments = content.matchAll(/(?:password|secret|api[_-]?key)\s*[=:]\s*["']([^"']{8,})["']/gi);
  const nonCredentialLabels = new Set(["AWS_SECRET_ACCESS_KEY", "PASSWORD"]);
  for (const assignment of assignments) {
    if (!nonCredentialLabels.has(assignment[1])) throw new Error(`${label} contains a credential-shaped assignment`);
  }
}
