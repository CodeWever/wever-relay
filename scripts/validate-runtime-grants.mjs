import { validateRuntimeGrantContract } from "./runtime-grant-contract.mjs";

const result = validateRuntimeGrantContract(process.argv[2]);
if (result.failures.length > 0) {
  console.error(result.failures.join("\n"));
  process.exit(1);
}

console.log(`Runtime grant contract passed: ${result.matrix.insertTargets.length} INSERT targets, ${result.matrix.onConflictTargets.length} ON CONFLICT targets, ${result.matrix.updateTargets.length} UPDATE targets, ${result.matrix.deleteTargets.length} DELETE targets, ${result.matrix.selectSources.length} SELECT sources, and ${result.matrix.enumTypes.length} Relay enums.`);
