import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import { EscrowClient } from "../src/client";
import {
  encodeInvocationArgs,
  escrowSpec,
  describeContractError,
  contractErrorName,
  PreparedInvocation,
} from "../src/transactions";

/**
 * Every prepare* method must produce arguments the deployed contract accepts.
 * These tests encode each one with the spec generated from the contract wasm,
 * so a renamed parameter or a changed Rust type fails here instead of on-chain.
 */
const addr = () => Keypair.random().publicKey();
const CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const TOKEN = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const HASH = "a".repeat(64);
const future = () => Math.floor(Date.now() / 1000) + 7 * 86400;

const client = new EscrowClient({
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  contractId: CONTRACT,
  circuitBreaker: false,
});

const cases: Array<[string, () => PreparedInvocation]> = [
  ["create_escrow", () =>
    client.prepareCreateEscrow({
      jobId: "job-1",
      client: addr(),
      freelancer: addr(),
      tokenAddress: TOKEN,
      amount: 10_000_000n,
      timeoutTimestamp: future(),
      arbitratorAddress: addr(),
      milestones: [
        { description: "Design", percentage: 40 },
        { description: "Build", percentage: 60 },
      ],
    })],
  ["start_work", () => client.prepareStartWork("job-1", addr())],
  ["submit_deliverable", () => client.prepareSubmitDeliverable("job-1", addr(), HASH)],
  ["submit_milestone_deliverable", () => client.prepareSubmitMilestoneDeliverable("job-1", addr(), 1, HASH)],
  ["release_milestone", () => client.prepareReleaseMilestone("job-1", addr(), 1)],
  ["release_partial_milestone", () => client.prepareReleasePartialMilestone("job-1", addr(), 1, "1.5")],
  ["set_milestone_deadline", () => client.prepareSetMilestoneDeadline("job-1", addr(), 1, future())],
  ["cancel_expired_milestone", () => client.prepareCancelExpiredMilestone("job-1", addr(), 1)],
  ["extend_milestone_deadline", () => client.prepareExtendMilestoneDeadline("job-1", addr(), 1, 86400)],
  ["claim_timeout_refund", () => client.prepareClaimTimeoutRefund("job-1")],
  ["raise_dispute", () => client.prepareRaiseDispute("job-1", addr())],
  ["submit_dispute_evidence", () => client.prepareSubmitDisputeEvidence("job-1", addr(), HASH)],
  ["resolve_dispute", () => client.prepareResolveDispute("job-1", addr(), 5n, 5n)],
  ["vote_dispute", () => client.prepareVoteDispute("job-1", addr(), 5n, 5n)],
  ["pause", () => client.preparePause()],
  ["unpause", () => client.prepareUnpause()],
  ["mutual_cancel", () => client.prepareMutualCancel("job-1")],
  ["set_fee_bps", () => client.prepareSetFeeBps(100)],
  ["set_treasury", () => client.prepareSetTreasury(addr())],
  ["set_admin", () => client.prepareSetAdmin(addr())],
  ["register_arbitrator", () => client.prepareRegisterArbitrator(addr(), TOKEN, 1_000n)],
  ["slash_arbitrator_bond", () => client.prepareSlashArbitrator(addr(), addr(), addr(), TOKEN, 100n)],
  ["get_receipt_counter", () => client.prepareGetReceiptCounter()],
  ["withdraw_arbitrator_bond", () => client.prepareWithdrawArbitratorBond(addr(), TOKEN, 100n)],
  ["archive_completed_escrow", () => client.prepareArchiveCompletedEscrow("job-1")],
  ["set_dispute_cooldown", () => client.prepareSetDisputeCooldown(addr(), 3600)],
  ["get_dispute_cooldown", () => client.prepareGetDisputeCooldown()],
];

describe("prepare* output matches the contract spec", () => {
  test.each(cases)("%s encodes against the contract spec", (method, build) => {
    const prepared = build();
    expect(prepared.method).toBe(method);
    const scvals = encodeInvocationArgs(prepared);
    const inputs = escrowSpec.getFunc(method).inputs;
    expect(scvals).toHaveLength(inputs.length);
  });
});

describe("hash arguments", () => {
  test.each([
    ["submit_deliverable", () => client.prepareSubmitDeliverable("job-1", addr(), HASH), 2],
    ["submit_milestone_deliverable", () => client.prepareSubmitMilestoneDeliverable("job-1", addr(), 1, HASH), 3],
    ["submit_dispute_evidence", () => client.prepareSubmitDisputeEvidence("job-1", addr(), HASH), 2],
  ] as const)("%s encodes the hex hash as exactly 32 bytes", (_m, build, idx) => {
    const scval = encodeInvocationArgs(build())[idx];
    expect(Buffer.from(scValToNative(scval))).toEqual(Buffer.from(HASH, "hex"));
  });
});

describe("contract error decoding", () => {
  test("maps contract error codes to Rust variant names", () => {
    expect(contractErrorName(5)).toBe("EscrowNotFound");
    expect(describeContractError("HostError: Error(Contract, #19)").message).toBe(
      "ContractPaused (contract error #19)"
    );
    expect(describeContractError("HostError: Error(Contract, #19)").code).toBe(19);
  });

  test("leaves non-contract errors unchanged", () => {
    expect(describeContractError("network down").message).toBe("network down");
  });
});
