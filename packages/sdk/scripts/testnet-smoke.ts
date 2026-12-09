/**
 * Testnet smoke check: exercises the SDK against the deployed escrow contract
 * through its public API only. Everything is simulated, so no keys are needed.
 *
 *   npm run smoke:testnet -w @stellar-purplepay/escrow-sdk
 *
 * Env overrides: ESCROW_CONTRACT_ID, SMOKE_SOURCE_ACCOUNT (any funded testnet account)
 */
import { Keypair } from "@stellar/stellar-sdk";
import { EscrowClient, SdkContractRegistry, toAtomicUnits } from "../src";

const CONTRACT_ID = process.env.ESCROW_CONTRACT_ID ?? SdkContractRegistry.getEscrowContractId("testnet");
// Defaults to the protocol admin account, which is funded on testnet.
const SOURCE = process.env.SMOKE_SOURCE_ACCOUNT ?? "GBWFZHBYEKF5MR2MHW7JAZX6ZRI2PKKBL6IALEMJSBMU4JMDSIB34KP5";

async function main() {
  const client = new EscrowClient({
    rpcUrl: "https://soroban-testnet.stellar.org",
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: CONTRACT_ID,
  });

  let failures = 0;
  const check = async (label: string, run: () => Promise<unknown>) => {
    try {
      console.log(`PASS ${label}:`, await run());
    } catch (err) {
      failures++;
      console.error(`FAIL ${label}: ${err instanceof Error ? err.message : err}`);
    }
  };

  await check("getContractHealth", async () => {
    const h = await client.getContractHealth();
    if (!h.isResponsive) throw new Error(h.error ?? "contract not responsive");
    return { isPaused: h.isPaused, ledger: h.latestLedgerSequence };
  });

  await check("get_contract_version", async () =>
    (await client.simulate({ contractId: CONTRACT_ID, method: "get_contract_version", args: {} })).result
  );

  await check("get_receipt_counter", async () => (await client.simulate(client.prepareGetReceiptCounter())).result);

  await check("create_escrow (simulated)", async () => {
    const prepared = client.prepareCreateEscrow({
      jobId: `smoke-${Date.now()}`,
      client: SOURCE,
      freelancer: Keypair.random().publicKey(),
      tokenAddress: SdkContractRegistry.getXlmTokenId("testnet"),
      amount: toAtomicUnits("1", 7),
      timeoutTimestamp: Math.floor(Date.now() / 1000) + 7 * 86400,
      arbitratorAddress: Keypair.random().publicKey(),
      milestones: [
        { description: "Milestone 1", percentage: 50 },
        { description: "Milestone 2", percentage: 50 },
      ],
    });
    const sim = await client.simulate(prepared, SOURCE);
    return `ok, min resource fee ${sim.minResourceFee} stroops`;
  });

  await check("contract errors decode to names", async () => {
    try {
      await client.simulate({ contractId: CONTRACT_ID, method: "get_escrow", args: { job_id: "does-not-exist" } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("EscrowNotFound")) throw new Error(`unexpected error: ${msg}`);
      return msg;
    }
    throw new Error("expected get_escrow on a missing job to fail");
  });

  if (failures > 0) {
    console.error(`${failures} check(s) failed against ${CONTRACT_ID}`);
    process.exit(1);
  }
  console.log(`All checks passed against ${CONTRACT_ID}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
