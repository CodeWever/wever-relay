import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const fixtureDirectory = mkdtempSync(join(tmpdir(), "wever-relay-esm-bundle-"));
const originalBundle = join(fixtureDirectory, "handler-without-shim.mjs");
const repairedBundle = join(fixtureDirectory, "handler-with-shim.mjs");

beforeAll(() => {
  buildBundle(originalBundle, true);
  buildBundle(repairedBundle, false);
});

afterAll(() => {
  rmSync(fixtureDirectory, { recursive: true, force: true });
});

describe("Lambda pure ESM bundle", () => {
  it("preserves the initialization regression that occurs without createRequire", () => {
    const probe = importBundle(originalBundle);

    expect(probe.status).not.toBe(0);
    expect(probe.stderr).toContain('Dynamic require of "node:stream" is not supported');
  });

  it("imports cleanly, exports handler, and serves the safe demo page with the shim", () => {
    const probe = probeDemoPage(repairedBundle);

    expect(probe.status).toBe(0);
    const result = JSON.parse(probe.stdout) as {
      body: string;
      callbackWaitsForEmptyEventLoop: boolean;
      contentType: string;
      handlerType: string;
      statusCode: number;
    };
    expect(result).toMatchObject({
      callbackWaitsForEmptyEventLoop: false,
      contentType: "text/html; charset=utf-8",
      handlerType: "function",
      statusCode: 200
    });
    expect(result.body).toContain("<h1>Wever Relay</h1>");
    expect(result.body).toContain('<input id="access-key" type="password" autocomplete="off" required>');
    expect(result.body).not.toMatch(/<input id="access-key"[^>]*\bvalue\s*=/i);
    expect(readFileSync(repairedBundle, "utf8")).not.toMatch(/postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@/i);
  });
});

function buildBundle(outfile: string, withoutShim: boolean): void {
  execFileSync(process.execPath, [
    "scripts/build-lambda.mjs",
    outfile,
    ...(withoutShim ? ["--without-esm-require-shim"] : [])
  ], { stdio: "pipe" });
}

function importBundle(bundlePath: string) {
  return spawnSync(process.execPath, [
    "--input-type=module",
    "--eval",
    `await import(${JSON.stringify(pathToFileURL(bundlePath).href)});`
  ], { encoding: "utf8", env: {} });
}

function probeDemoPage(bundlePath: string) {
  const source = `
    const module = await import(${JSON.stringify(pathToFileURL(bundlePath).href)});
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
  return spawnSync(process.execPath, ["--input-type=module", "--eval", source], {
    encoding: "utf8",
    env: {}
  });
}
