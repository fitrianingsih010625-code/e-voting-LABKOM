import { runTests } from "./lib/testRunner";

async function main() {
  const { unit, integration } = await runTests();
  const results = [...unit, ...integration];

  for (const test of results) {
    console.log(`${test.name}: ${test.status}${test.message ? ` - ${test.message}` : ""}`);
  }

  const failures = results.filter((test) => test.status === "FAIL");
  if (failures.length > 0) {
    console.error(`${failures.length} test(s) failed`);
    process.exit(1);
  }

  console.log(`All ${results.length} tests passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
