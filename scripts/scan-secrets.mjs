import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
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
