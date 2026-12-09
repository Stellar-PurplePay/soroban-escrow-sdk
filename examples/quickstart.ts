/**
 * Quickstart Example: Soroban Escrow SDK
 *
 * Runs against the verified testnet deployment. It simulates every step, so it
 * needs no keys and changes nothing on-chain:
 *
 *   npx tsx examples/quickstart.ts
 *
 * Set QUICKSTART_CLIENT to your own funded testnet account to simulate as you.
 * To execute for real, sign the XDR from buildTransaction (Freighter, or
 * `stellar tx sign`) and pass it to client.submitTransaction().
 */

import { Keypair } from "@stellar/stellar-sdk";
import { EscrowClient, SdkContractRegistry, toAtomicUnits } from "../packages/sdk/src";

async function main() {
  console.log("=== Stellar Soroban Escrow SDK Quickstart ===\n");

  const client = new EscrowClient({
    rpcUrl: "https://soroban-testnet.stellar.org",
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: SdkContractRegistry.getEscrowContractId("testnet"),
  });

  // Any funded testnet account works as the client; defaults to the protocol admin.
  const clientAddress =
    process.env.QUICKSTART_CLIENT ?? "GBWFZHBYEKF5MR2MHW7JAZX6ZRI2PKKBL6IALEMJSBMU4JMDSIB34KP5";
  const freelancerAddress = Keypair.random().publicKey();
  const arbitratorAddress = Keypair.random().publicKey();

  const health = await client.getContractHealth();
  console.log(`Contract ${client.contractId}`);
  console.log(`  responsive: ${health.isResponsive}, paused: ${health.isPaused}\n`);

  // Step 1: prepare an escrow with two milestones, funded in XLM
  const jobId = `quickstart-${Date.now()}`;
  const create = client.prepareCreateEscrow({
    jobId,
    client: clientAddress,
    freelancer: freelancerAddress,
    tokenAddress: SdkContractRegistry.getXlmTokenId("testnet"),
    amount: toAtomicUnits("1", 7),
    timeoutTimestamp: Math.floor(Date.now() / 1000) + 14 * 24 * 3600,
    arbitratorAddress,
    milestones: [
      { description: "Milestone 1: Security Audit Report", percentage: 50 },
      { description: "Milestone 2: Fix Verification & Retest", percentage: 50 },
    ],
  });

  // Step 2: simulate it against the live contract
  const sim = await client.simulate(create, clientAddress);
  console.log(`1. create_escrow simulates OK (min resource fee ${sim.minResourceFee} stroops)`);

  // Step 3: build a ready-to-sign transaction
  const unsignedXdr = await client.buildTransaction(create, clientAddress);
  console.log(`2. Built transaction, ${unsignedXdr.length} chars of XDR ready for signing`);
  // const signed = await client.signWithFreighter(unsignedXdr);
  // const { hash } = await client.submitTransaction(signed);

  // Step 4: the calls that follow in a real escrow lifecycle
  const proof = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  const startWork = client.prepareStartWork(jobId, freelancerAddress);
  const deliver = client.prepareSubmitDeliverable(jobId, freelancerAddress, proof);
  const release = client.prepareReleaseMilestone(jobId, clientAddress, 1);
  console.log(`3. Next steps: ${startWork.method} -> ${deliver.method} -> ${release.method}`);

  // Step 5: reading state needs no account at all
  const { result: receipts } = await client.simulate(client.prepareGetReceiptCounter());
  console.log(`4. Settlement receipts issued so far: ${receipts}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
