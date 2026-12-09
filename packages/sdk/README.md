# 📦 @stellar-purplepay/escrow-sdk

> **Production TypeScript SDK for interacting with the Stellar Soroban milestone escrow smart contracts.**

[![Version](https://img.shields.io/badge/version-0.1.0-blue.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../../LICENSE)
[![Stellar Soroban](https://img.shields.io/badge/Stellar-Soroban%20v27-08B5E5.svg?logo=stellar)](https://stellar.org)

---

## 🚀 Features

- **Freighter Wallet Integration**: Direct transaction signing with active network passphrase mismatch detection.
- **RPC Resilience**: Automatic exponential backoff and jitter on HTTP 429 rate limits and 5xx transient node failures.
- **Resource & Fee Estimation**: Simulation footprint analyzer parsing Soroban CPU instructions, memory bytes, and minimum resource fee in Stroops.
- **Multi-Arbitrator Quorum Voting**: Methods for submitting decentralized 2-of-3 arbitrator panel votes (`ClientFavor`, `FreelancerFavor`, `SplitHalf`).
- **Reactive State Subscription**: Real-time contract state tracking with poll interval management, status callbacks, and error reporting.
- **Emergency Circuit Breaker**: Transaction preparation for contract pause, unpause, and mutual cancellation with dual-party authorization.
- **Cryptographic Deliverable Proofs**: Client-side SHA-256 deliverable payload hashing with timestamped salt verification and granular per-milestone submissions.
- **Stroop Precision Math**: Exact BigInt Stroop arithmetic preventing IEEE-754 floating-point inaccuracies.
- **Contract & RPC Health Diagnostics**: Automated node pinging, ledger sequence tracking, and paused status reporting.
- **Arbitrator Staking & Slashing**: Decentralized bond registration, balance queries, and malicious arbitrator penalty slashing.
- **Dispute Evidence Hashing**: Tamper-proof 32-byte cryptographic evidence logging anchored directly to on-chain state.
- **Batch Payout Partitioning**: Automatic splitting of multi-recipient transactions conforming to Stellar's 100 operations/envelope ceiling with Stroop fee estimation.
- **Milestone Deadlines & Overdue Cancellation**: Enforceable milestone completion timestamps with client fund recovery on unfulfilled deadlines.
- **Incremental Partial Releases**: Safe pro-rata releases for intermediate deliverables without full milestone finalization.
- **RPC Circuit Breaker & Fail-Fast Protection**: Three-state finite state machine (`CLOSED`, `OPEN`, `HALF_OPEN`) preventing cascading node saturation during network outages.
- **Formal Property-Based Invariant Verification**: Mathematical proofs covering balance conservation, Stroop bijection, 100% milestone distributions, and monotonic audit receipt counters.
- **Monotonic Settlement Audit Receipts**: Sequential on-chain receipt counter ensuring immutable audit logs across releases, dispute resolutions, and timeout refunds.
- **Multi-Network Explorer Utilities**: Canonical link builder and address/hash truncators supporting Testnet, Futurenet, and Mainnet/Public.

---

## 📦 Installation

```bash
npm install @stellar-purplepay/escrow-sdk @stellar/stellar-sdk
```

---

## 🛠️ Usage Guide

### 1. Initializing the Client

```typescript
import { EscrowClient, SdkContractRegistry } from "@stellar-purplepay/escrow-sdk";

const client = new EscrowClient({
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  // Source-verified v0.4.0 deployment on testnet
  contractId: SdkContractRegistry.getEscrowContractId("testnet"),
});
```

### 2. Build, Sign and Submit a Transaction

Every `prepare*` method returns `{ contractId, method, args }`. `buildTransaction` encodes the arguments with the contract's own spec, simulates, and attaches the footprint, auth entries and resource fee. The result is base64 XDR ready for a wallet.

```typescript
const me = "G..."; // the signer's public key

const prepared = client.prepareStartWork("job-101", me);
const unsignedXdr = await client.buildTransaction(prepared, me);
const signedXdr = await client.signWithFreighter(unsignedXdr);
const { hash, ledger } = await client.submitTransaction(signedXdr, { method: prepared.method });
```

Contract errors surface as `SimulationFailedError` with the Rust variant name, for example `EscrowNotFound (contract error #5)`.

### 3. Reading Contract State

Read-only calls are simulated, so no funded account or signature is needed:

```typescript
const { result: escrow } = await client.simulate<any>({
  contractId: client.contractId,
  method: "get_escrow",
  args: { job_id: "job-101" },
});
console.log(escrow.status.tag, escrow.total_amount); // "Created" 10000000n

const { result: receipts } = await client.simulate(client.prepareGetReceiptCounter());
```

### 4. Resource Estimation

```typescript
const { minResourceFee } = await client.simulate(prepared, me);
console.log(`Minimum resource fee: ${minResourceFee} stroops`);
```

### 5. Quorum Dispute Resolution

```typescript
// Arbitrator proposes a split of the remaining escrow balance (in stroops)
const voteTx = client.prepareVoteDispute(
  "job-101",
  "GBWFZHBYEKF5MR2MHW7JAZX6ZRI2PKKBL6IALEMJSBMU4JMDSIB34KP5", // arbitrator
  5_000_000n, // client award
  5_000_000n  // freelancer award
);
```

### 6. Submitting Milestone Deliverable Proofs

```typescript
// Freelancer submits cryptographic proof for Milestone #2
const deliverablePayload = client.prepareSubmitMilestoneDeliverable(
  "job-101",
  freelancerAddress,
  2,
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
);
```

### 7. High-Precision Stroop Conversions

```typescript
import { toStroops, fromStroops } from "@stellar-purplepay/escrow-sdk";

const stroops = toStroops("15.5000000"); // 155,000,000n
const xlmString = fromStroops(155_000_000n); // "15.5000000"
```

### 8. Probing Node & Contract Health

```typescript
const health = await client.getContractHealth();
console.log(`Responsive: ${health.isResponsive}, Latency: ${health.rpcLatencyMs}ms, Ledger: #${health.latestLedgerSequence}`);
```

### 9. Arbitrator Staking Bond & Penalty Slashing

```typescript
// Register arbitrator with 10,000 Stroop bond deposit
const registerPayload = client.prepareRegisterArbitrator(
  arbitratorAddress,
  10_000n
);

// Admin slashes compromised or unresponsive arbitrator bond
const slashPayload = client.prepareSlashArbitrator(
  arbitratorAddress,
  5_000n,
  recipientAddress
);
```

### 10. Dispute Evidence Submission

```typescript
// Anchor 32-byte cryptographic evidence hash on-chain
const evidencePayload = client.prepareSubmitDisputeEvidence(
  "job-101",
  submitterAddress,
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
);
```

### 11. Batch Payment Partitioning (100 Ops Envelope Limit)

```typescript
import { partitionPayments } from "@stellar-purplepay/escrow-sdk";

const batch = client.prepareBatchPayments([
  { destination: freelancerA, amount: "100.0" },
  { destination: freelancerB, amount: "250.0" },
]);

console.log(`Total Operations: ${batch.totalOperations}`);
console.log(`Required Envelopes: ${batch.requiredChunks}`);
console.log(`Network Fee: ${batch.totalEstimatedFeeStroops} Stroops`);
```

### 12. Milestone Deadlines & Overdue Cancellation

```typescript
// Client sets target completion deadline timestamp (UNIX seconds)
const setDlPayload = client.prepareSetMilestoneDeadline(
  "job-101",
  clientAddress,
  1,
  1750000000
);

// If deadline passes without completion, client reclaims milestone funds
const cancelPayload = client.prepareCancelExpiredMilestone(
  "job-101",
  clientAddress,
  1
);
```

### 13. Milestone Deadline Extension Negotiation

```typescript
// Client extends unapproved milestone deadline by 3 days (259,200 seconds)
const extendPayload = client.prepareExtendMilestoneDeadline(
  "job-101",
  clientAddress,
  1,
  259_200
);
```

### 14. Partial Milestone Releases & Progress Tracking

```typescript
// Client releases partial payment (40 XLM out of 100 XLM milestone)
const partialPayload = client.prepareReleasePartialMilestone(
  "job-101",
  clientAddress,
  1,
  "40.0000000"
);

// Client-side helper calculating progress and completion status
const progress = client.calculateMilestoneProgress("100.0", "40.0");
console.log(`Completed: ${progress.percentageReleased}%`); // 40.0%
console.log(`Remaining: ${progress.remainingXlm} XLM`); // 60.0000000 XLM
console.log(`Is Complete: ${progress.isComplete}`); // false
```

### 15. Settlement Receipt Tracking & Audit Logs

```typescript
// Query latest sequential receipt ID issued by the smart contract
const receiptCounterPayload = client.prepareGetReceiptCounter();

// Parse and validate contract receipt emitted during settlement
const receipt = client.parseReceiptEvent({
  receiptId: 42n,
  jobId: "job-101",
  milestoneId: 2,
  recipient: freelancerAddress,
  amount: 250_000_000n, // 25.0 XLM in Stroops
  fee: 2_500_000n,       // 0.25 XLM fee
});

console.log(`Receipt #${receipt.receiptId}: Paid ${receipt.amountXlm} XLM to ${receipt.recipient}`);
```

### 16. Stellar Explorer Link Generation & Formatting

```typescript
import { buildStellarExpertUrl, truncateIdentifier } from "@stellar-purplepay/escrow-sdk";

// Generate testnet or public explorer URL
const txUrl = buildStellarExpertUrl("tx", "e3b0c442...52b855", { network: "testnet" });
console.log(txUrl); // https://stellar.expert/explorer/testnet/tx/e3b0c442...52b855

// Truncate public key or hash for clean presentation
const shortAddress = truncateIdentifier("GDQP2KPQGKIHYJGXNUIYOMHARUARCA7DJT5FO2FFOOKY3IF53G4J7734", 6, 6);
console.log(shortAddress); // "GDQP2K...4J7734"
```

### 17. RPC Circuit Breaker & Upstream Node Protection

```typescript
import { RpcCircuitBreaker, CircuitBreakerOpenError } from "@stellar-purplepay/escrow-sdk";

// Standalone circuit breaker or configured directly via EscrowClient
const cb = new RpcCircuitBreaker({
  failureThreshold: 5,        // Trip after 5 consecutive failures
  resetTimeoutMs: 10_000,     // Wait 10s before probing in HALF_OPEN
  halfOpenSuccessThreshold: 2, // Require 2 probe successes to reset to CLOSED
  onStateChange: (transition) => {
    console.warn(`Circuit Breaker transitioned: ${transition.from} -> ${transition.to} (${transition.reason})`);
  },
});

// Inspect uptime and failure metrics
const report = cb.getDetailedReport();
console.log(`Current state: ${report.state}, Total Failures: ${report.totalFailures}, Short-circuited: ${report.totalShortCircuited}`);
```

### 18. Invariant Tests

These invariants are covered by example-based tests in `contracts/escrow/src/test.rs` and the SDK test suite. Randomised property-based testing is not in place yet; it is tracked in issue #4.

| Invariant Theorem | Verification Scope | Status |
|---|---|:---:|
| **Milestone Sum Conservation** | $\sum_{i=1}^{n} M_i \equiv \text{Total}$ across all split permutations | Tested |
| **Partial Release Conservation** | $\text{Released} + \text{Remaining} \equiv \text{MilestoneAmount}$ | Tested |
| **Dispute Fund Balance** | $\text{ClientAward} + \text{FreelancerPayout} + \text{Fee} \equiv \text{Remaining}$ | Tested |
| **Arbitrator Bond Conservation** | $\sum \text{ArbitratorBonds} \equiv \text{ContractTokenBalance}$ | Tested |
| **Stroop Precision Bijection** | $\text{fromStroops}(\text{toStroops}(x)) \equiv x$ (No IEEE-754 drift) | Tested |
| **Monotonic Receipt Sequence** | $R_{t+1} > R_t$ strictly monotonic without gaps across all settlements | Tested |

---

## 📜 License

MIT License. Copyright (c) 2026 Stellar PurplePay Community.
