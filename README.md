# 🛡️ Soroban Escrow SDK

> **Production-grade Soroban smart contract and type-safe TypeScript SDK for non-custodial milestone escrow, automated timeouts, and multi-token settlements on the Stellar network.**
>
> *Engineered for marketplaces, freelance platforms, and decentralized applications building trustless commerce on Stellar.*

---

[![CI](https://github.com/Stellar-PurplePay/soroban-escrow-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/Stellar-PurplePay/soroban-escrow-sdk/actions/workflows/ci.yml)
[![Version: 0.3.0](https://img.shields.io/badge/version-0.3.0-blue.svg)](packages/sdk/package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Stellar Soroban](https://img.shields.io/badge/Stellar-Soroban%20v27-08B5E5.svg?logo=stellar)](https://stellar.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8%2B-3178C6.svg?logo=typescript)](https://www.typescriptlang.org)
[![Rust](https://img.shields.io/badge/Rust-2021%20Edition-DEA584.svg?logo=rust)](https://www.rust-lang.org)
[![Security Policy](https://img.shields.io/badge/Security-Policy-blue.svg)](SECURITY.md)
[![Code of Conduct](https://img.shields.io/badge/Contributor-Covenant-green.svg)](CODE_OF_CONDUCT.md)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

---

## 🏷️ Repository Tags & Topics

```text
stellar, soroban, escrow, smart-contracts, typescript-sdk, rust, wasm, payments, sep-10, sep-41, milestone-payments, freighter
```

---

## 🌐 Live Deployed Contract (Stellar Testnet)

| Parameter | Value | Link |
| :--- | :--- | :--- |
| **Contract ID** | `CAPFQHLCXCQ7WMUUL23G7ASEGT24BDF2P7HWGH6RI7ORIEAJEBBJJ3OL` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CAPFQHLCXCQ7WMUUL23G7ASEGT24BDF2P7HWGH6RI7ORIEAJEBBJJ3OL) |
| **Source verification** | Verified: built by [release v0.4.0](https://github.com/Stellar-PurplePay/soroban-escrow-sdk/releases/tag/v0.4.0_contracts_escrow_soroban-escrow-contract_cli25.1.0) from commit `605e2fd` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CAPFQHLCXCQ7WMUUL23G7ASEGT24BDF2P7HWGH6RI7ORIEAJEBBJJ3OL) |
| **WASM hash** | `adbbfafc217760002e6d41eec0f6fb5085914992caf00b032e36497a8dad09ea` | |
| **Deploy transaction** | `6b6b1423a7c2dcfd...` | [View](https://stellar.expert/explorer/testnet/tx/6b6b1423a7c2dcfd6d5b7a8816c4c78abb28a1a335bb7330896e9148fd42096d) |
| **Init transaction** | `3e5dfeefd0570215...` (admin and treasury below, fee 100 bps) | [View](https://stellar.expert/explorer/testnet/tx/3e5dfeefd0570215b74d7464bbe05bcb9d5acfed5ccbad067935549694434d74) |
| **First escrow via the SDK** | `830d2ac685dcd1cc...` (`create_escrow`, 1 XLM, built with `buildTransaction`) | [View](https://stellar.expert/explorer/testnet/tx/830d2ac685dcd1cca175b0906a3091f6603027cd0d2b7efe0be7bd20140e7f08) |
| **Treasury / Admin** | `GBWFZHBYEKF5MR2MHW7JAZX6ZRI2PKKBL6IALEMJSBMU4JMDSIB34KP5` | Stellar account |
| **Network passphrase** | `Test SDF Network ; September 2015` | Testnet |
| **RPC endpoint** | `https://soroban-testnet.stellar.org` | SDF public node |

The earlier testnet deployment (`CA5DEQZ6...EDU3`) was an early build that exposes only 13 of the contract's functions and cannot be upgraded. Do not use it.

`npm run smoke:testnet -w @stellar-purplepay/escrow-sdk` checks this deployment through the SDK, and CI runs it daily.

The escrow is **not deployed on mainnet**. `SdkContractRegistry.getEscrowContractId("mainnet")` throws rather than return a placeholder.

---

## 🌟 Key Capabilities & Architectural Guarantees

- 🔒 **100% Non-Custodial Escrow**: Funds are locked exclusively inside the Soroban contract custody balance. Neither the platform admin nor any third party can unilaterally seize funds.
- 🎯 **Pro-Rata Milestone Payouts**: Define granular milestone percentages (e.g. 25% / 25% / 50%). Approving a milestone dispatches its exact allocated portion while keeping remaining milestones safely escrowed.
- 🧮 **Dust-Free Stroop Math**: Integer stroop division calculates exact allocations, automatically assigning rounding remainders to the final milestone so zero tokens remain trapped in custody.
- 🛡️ **On-Chain Fee Protection (PP-11)**: Hard on-chain ceiling constant `MAX_FEE_BPS = 1_000` (10.00% maximum platform fee). Any attempt to exceed 10% reverts with `EscrowError::InvalidFee`.
- 🛑 **Milestone Bounds & DoS Resistance (PP-14)**: Milestones are capped at a maximum of 25 items (`MAX_MILESTONES = 25`), descriptions are bounded to 256 bytes, and percentages are checked for arithmetic overflow.
- 📐 **Zero-Loss Monetary Precision (PP-12)**: TypeScript SDK utility `toAtomicUnits` validates fractional digits against the token's decimal precision, strictly rejecting excess decimal precision, negative numbers, and scientific notation.
- 🔑 **Cryptographic StrKey Validation (PP-13)**: Address inputs are checked via `@stellar/stellar-sdk`'s `StrKey` validators, ensuring base32 validity and CRC16-XModem checksum integrity.
- ⏱️ **Permissionless Timeout Refunds**: If a milestone expires past its deadline, the client can reclaim unreleased funds directly from the contract.
- ⚖️ **Tripartite Dispute Arbitration**: Counterparties can escalate disputes to a designated arbitrator with on-chain authority to split funds.
- 🔐 **SEP-0010 Stellar Web Authentication**: Integrated `Sep10Client` providing end-to-end challenge retrieval, Freighter signing, and JWT session exchange.

---

## 🏗️ Architecture & Escrow Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Client as 👤 Client
    participant SDK as 📦 Escrow SDK
    participant Contract as 🛡️ Soroban Escrow Contract
    actor Freelancer as 💻 Freelancer
    actor Arbitrator as ⚖️ Arbitrator

    Note over Client,Freelancer: 1. Setup & Funding
    Client->>SDK: prepareCreateEscrow(jobId, token, amount, milestones, timeout)
    SDK-->>Client: Serialized Invocation Payload
    Client->>Contract: create_escrow() [Transfers funds to contract]
    Note over Contract: Status: Created (Funds Locked in Custody)

    Note over Client,Freelancer: 2. Execution & Milestone Deliverables
    Freelancer->>Contract: submit_deliverable(jobId, sha256_hash)
    Note over Contract: Deliverable hash immutably anchored

    alt Milestone Approved
        Client->>Contract: release_milestone(jobId, milestone_index)
        Contract->>Freelancer: Transfer pro-rata payout (less fee)
        Note over Contract: Status: PartiallyReleased or Completed
    else Timeout Exceeded
        Note over Contract: Ledger timestamp > timeout_timestamp
        Client->>Contract: timeout_refund(jobId)
        Contract->>Client: Return unreleased tokens
        Note over Contract: Status: Refunded
    else Dispute Raised
        Client->>Contract: dispute_escrow(jobId)
        Note over Contract: Status: Disputed
        Arbitrator->>Contract: resolve_dispute(jobId, client_amt, freelancer_amt)
        Contract->>Client: Transfer client award
        Contract->>Freelancer: Transfer freelancer award
        Note over Contract: Status: Resolved
    end
```

---

## ⚡ Quick Start: Smart Contract (Rust)

### Prerequisites
- Rust `>= 1.74`
- WebAssembly target `wasm32v1-none` (`rustup target add wasm32v1-none`)

### Build & Test
```bash
# Navigate to contract directory
cd contracts/escrow

# Run 47 unit, property, and integration tests
cargo test

# Enforce zero-warning clippy linting
cargo clippy --all-targets -- -D warnings

# Check code formatting
cargo fmt --check

# Compile production-optimized WebAssembly artifact
cargo build --target wasm32v1-none --release
```

Compiled WASM bytecode will be located at:
`contracts/escrow/target/wasm32v1-none/release/soroban_escrow_contract.wasm`

---

## 📦 Quick Start: TypeScript SDK

### Installation
```bash
npm install @stellar-purplepay/escrow-sdk @stellar/stellar-sdk
```

### Complete Code Example: Milestone Escrow Lifecycle
```typescript
import { EscrowClient, SdkContractRegistry, toAtomicUnits } from "@stellar-purplepay/escrow-sdk";

// 1. Point the client at the verified testnet deployment
const client = new EscrowClient({
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  contractId: SdkContractRegistry.getEscrowContractId("testnet"),
});

const clientAddress = "G..."; // the signer (escrow client)

// 2. Prepare an escrow with two milestones, paid in testnet USDC
const create = client.prepareCreateEscrow({
  jobId: "job-website-redesign-2026",
  client: clientAddress,
  freelancer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  tokenAddress: SdkContractRegistry.getUsdcTokenId("testnet"),
  amount: toAtomicUnits("1500", 7),
  timeoutTimestamp: Math.floor(Date.now() / 1000) + 14 * 86400,
  arbitratorAddress: "GAPTL2OLC4YDSJJ6MGT3MMBWIYD4GSVKQFU26647IOMBEEXUURNUM32X",
  milestones: [
    { description: "Figma UI/UX Mockups", percentage: 40 },
    { description: "Production Next.js Frontend", percentage: 60 },
  ],
});

// 3. Build (simulate + assemble), sign in Freighter, submit
const xdr = await client.buildTransaction(create, clientAddress);
const signed = await client.signWithFreighter(xdr);
const { hash } = await client.submitTransaction(signed);

// 4. Read the escrow back (simulation only, no signature)
const { result: escrow } = await client.simulate<any>({
  contractId: client.contractId,
  method: "get_escrow",
  args: { job_id: "job-website-redesign-2026" },
});

// 5. Later: release milestone 1 (milestone IDs start at 1)
const release = client.prepareReleaseMilestone("job-website-redesign-2026", clientAddress, 1);
```

### SEP-0010 Web Authentication Client Example
```typescript
import { Sep10Client } from "@stellar-purplepay/escrow-sdk";

const sep10 = new Sep10Client({
  authEndpoint: "https://stellarpurplepay.vercel.app/api/auth/challenge",
  tokenEndpoint: "https://stellarpurplepay.vercel.app/api/auth/token",
  networkPassphrase: "Test SDF Network ; September 2015",
  homeDomain: "stellarpurplepay.vercel.app",
});

// 1. Fetch challenge transaction XDR
const { transactionXdr, networkPassphrase } = await sep10.getChallenge(
  "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7"
);

// 2. Sign with Freighter or hardware wallet (simulated here)
// const signedXdr = await window.freighter.signTransaction(transactionXdr, { networkPassphrase });

// 3. Exchange signed transaction for JWT session token
// const { token } = await sep10.exchangeToken(signedXdr);
```

---

## 🧪 Comprehensive Quality Assurance & Tests

```bash
# 1. Test Rust Contract (47 Unit, Concurrency, and Property Tests)
cd contracts/escrow
cargo test

# 2. Test TypeScript SDK (37 Test Suites / 226 Tests)
cd ../../packages/sdk
npm test

# 3. Compile TypeScript SDK
npm run build
```

---

## 📁 Repository Structure

```text
soroban-escrow-sdk/
├── contracts/
│   └── escrow/                     # Audited Soroban smart contract (Rust)
│       ├── Cargo.toml              # soroban-sdk 27.0.6 dependencies
│       └── src/
│           ├── lib.rs              # Contract entrypoints, state transitions & fee ceiling
│           ├── types.rs            # Data structures, EscrowStatus & storage keys
│           ├── errors.rs           # Typed Soroban contract errors (16–18 added)
│           └── test.rs             # 47 unit & property tests (auth, math, milestones, ceilings)
├── packages/
│   └── sdk/                        # TypeScript client SDK
│       ├── package.json            # @stellar-purplepay/escrow-sdk package definition
│       ├── tsconfig.json           # Strict TypeScript configuration
│       ├── src/
│           ├── client.ts           # EscrowClient implementation
│           ├── sep10Client.ts      # SEP-0010 Stellar Web Authentication client
│           ├── estimator.ts        # Soroban footprint and gas fee estimation
│           ├── types.ts            # Type interfaces and argument DTOs
│           ├── utils.ts            # Precision stroop conversion & StrKey checksum validation
│           └── errors.ts           # ValidationError & ClientError hierarchies
│       └── test/                   # 37 Jest test suites / 226 tests
├── docs/
│   └── SEP10_INTEGRATION_GUIDE.md  # Comprehensive guide for SEP-0010 authentication
├── examples/
│   └── quickstart.ts               # End-to-end integration walkthrough
├── .github/
│   └── workflows/ci.yml            # Automated GitHub Actions CI (Rust, Clippy, Node 18/20 Matrix)
├── CHANGELOG.md                    # Release history and audit remediation log
├── CODE_OF_CONDUCT.md              # Contributor Covenant v2.1
├── CONTRIBUTING.md                 # Development, formatting, and PR guidelines
├── SECURITY.md                     # Vulnerability reporting policy & SLAs
└── LICENSE                         # MIT License
```

---

## 📄 License & Community

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.  
Built with 💜 by the **Stellar PurplePay** community for the Stellar ecosystem.
