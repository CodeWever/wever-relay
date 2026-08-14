import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const files = listRepositoryFiles();
const suspicious = [
  /AKIA[0-9A-Z]{16}/g,
  /ASIA[0-9A-Z]{16}/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  /postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@/gi,
  /(?:password|secret|api[_-]?key)\s*[=:]\s*["'][^"']{8,}["']/gi
];
const findings = [];
for (const file of files) {
  if (file === "package-lock.json") continue;
  const content = readFileSync(file, "utf8");
  for (const pattern of suspicious) for (const match of content.matchAll(pattern)) findings.push(`${file}: ${match[0].slice(0, 24)}...`);
}
if (findings.length > 0) { console.error(findings.join("\n")); process.exit(1); }
console.log(`Secret scan passed across ${files.length} repository files.`);

function listRepositoryFiles() {
  try {
    return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").filter(Boolean);
  } catch {
    return walk(".");
  }
}

function walk(directory) {
  const excludedDirectories = new Set([".aws-sam", ".git", "coverage", "dist", "node_modules"]);
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === ".DS_Store") return [];
    const path = join(directory, entry.name).replace(/^\.\//, "");
    if (entry.isDirectory()) return excludedDirectories.has(entry.name) ? [] : walk(path);
    return entry.isFile() ? [path] : [];
  });
}
