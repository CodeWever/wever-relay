import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("submission demo infrastructure definitions", () => {
  it("keeps the production handoff on AWS IAM and limits the demo route in both modes", () => {
    const template = readFileSync("infra/template.yaml", "utf8");
    const modes = JSON.parse(readFileSync("infra/deployment-modes.json", "utf8")) as Record<string, {
      accountConcurrency: { operator: string; value: number };
      reservedConcurrency: number | null;
      rateLimit: number;
      burstLimit: number;
      monthlyQuota: number;
    }>;
    const handoffBlock = template.slice(template.indexOf("        Handoffs:"), template.indexOf("        DemoPage:"));
    const pageBlock = template.slice(template.indexOf("        DemoPage:"), template.indexOf("        DemoRun:"));
    const runBlock = template.slice(template.indexOf("        DemoRun:"), template.indexOf("    Metadata:"));
    const fallbackRule = template.slice(template.indexOf("  ReducedAccountFallbackRequiresExactQuotaTen:"), template.indexOf("Conditions:"));

    expect(template).toContain("DefaultAuthorizer: AWS_IAM");
    expect(handoffBlock).toContain("Path: /handoffs");
    expect(handoffBlock).not.toContain("Authorizer: NONE");
    expect(pageBlock).toContain("Path: /demo");
    expect(pageBlock).toContain("Authorizer: NONE");
    expect(runBlock).toContain("Path: /demo/run");
    expect(runBlock).toContain("Authorizer: NONE");
    expect(runBlock).toContain("ApiKeyRequired: true");
    expect(fallbackRule).toContain("RuleCondition: !Equals [!Ref DeploymentMode, reduced-account-fallback]");
    expect(fallbackRule).toContain("Assert: !Equals [!Ref LiveAccountConcurrencyQuota, 10]");
    expect(template).toContain('ReservedConcurrentExecutions: !If [IsStandardMode, 2, !Ref "AWS::NoValue"]');
    expect(template).toContain("RateLimit: !If [IsReducedAccountFallback, 1, 2]");
    expect(template).toContain("BurstLimit: !If [IsReducedAccountFallback, 1, 2]");
    expect(template).toContain("Limit: !If [IsReducedAccountFallback, 250, 300]");

    expect(modes.standard).toEqual({
      accountConcurrency: { operator: "at-least", value: 12 },
      reservedConcurrency: 2,
      rateLimit: 2,
      burstLimit: 2,
      monthlyQuota: 300
    });
    expect(modes["reduced-account-fallback"]).toEqual({
      accountConcurrency: { operator: "equals", value: 10 },
      reservedConcurrency: null,
      rateLimit: 1,
      burstLimit: 1,
      monthlyQuota: 250
    });
  });

  it("separates narrow steady-state deployment rights from API bootstrap", () => {
    const steady = JSON.parse(readFileSync("infra/wever-relay-deployer-policy.template.json", "utf8")) as { Statement: Array<{ Action: string | string[]; Resource: string | string[] }> };
    const bootstrap = JSON.parse(readFileSync("infra/wever-relay-api-bootstrap-policy.template.json", "utf8")) as { Statement: Array<{ Action: string | string[]; Resource: string | string[] }> };
    const steadyActions = steady.Statement.flatMap(({ Action }) => typeof Action === "string" ? [Action] : Action);
    const steadyResources = steady.Statement.flatMap(({ Resource }) => typeof Resource === "string" ? [Resource] : Resource);

    expect(steadyActions).not.toContain("lambda:TagResource");
    expect(steadyActions).toContain("lambda:PutFunctionConcurrency");
    expect(steadyActions).toContain("lambda:GetFunctionConcurrency");
    expect(steadyActions).toContain("lambda:DeleteFunctionConcurrency");
    expect(steadyResources).toContain("arn:aws:apigateway:us-west-2::/restapis/${API_ID}");
    expect(steadyResources).not.toContain("arn:aws:apigateway:us-west-2::/restapis*");
    expect(bootstrap.Statement).toHaveLength(1);
    expect(bootstrap.Statement[0]?.Action).toBe("apigateway:POST");
    expect(bootstrap.Statement[0]?.Resource).toEqual([
      "arn:aws:apigateway:us-west-2::/restapis",
      "arn:aws:apigateway:us-west-2::/apikeys",
      "arn:aws:apigateway:us-west-2::/usageplans"
    ]);
  });
});
