import {
  Account,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  contract,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import type { Transaction } from "@stellar/stellar-sdk";
import { ESCROW_CONTRACT_SPEC } from "./generated/contractSpec";
import {
  SimulationFailedError,
  TransactionExecutionError,
  ValidationError,
} from "./errors";

/**
 * The shape returned by every `EscrowClient.prepare*` method.
 * `args` uses the contract's own parameter and field names (snake_case).
 */
export interface PreparedInvocation {
  contractId: string;
  method: string;
  args: Record<string, unknown>;
}

export interface BuildOptions {
  /** Inclusion fee in stroops before resource fees are added. Default: BASE_FEE. */
  fee?: string;
  /** Transaction validity window in seconds. Default: 300. */
  timeoutSeconds?: number;
}

export interface SimulateOutcome<T = unknown> {
  /** Decoded return value of the contract function. */
  result: T;
  /** Minimum resource fee reported by the RPC, in stroops. */
  minResourceFee: string;
  /** Latest ledger the simulation ran against. */
  latestLedger: number;
}

export interface SubmitOutcome<T = unknown> {
  hash: string;
  ledger: number;
  /** Decoded return value, when the method returns one. */
  result?: T;
}

export interface SubmitOptions {
  /** Give up polling after this many milliseconds. Default: 60_000. */
  timeoutMs?: number;
  /** Delay between status polls. Default: 1_000. */
  pollIntervalMs?: number;
}

/** Spec generated from the compiled contract; drives all argument encoding. */
export const escrowSpec = new contract.Spec([...ESCROW_CONTRACT_SPEC]);

const CONTRACT_ERRORS: Map<number, string> = (() => {
  const map = new Map<number, string>();
  for (const entry of escrowSpec.errorCases()) {
    map.set(entry.value, entry.name.toString());
  }
  return map;
})();

/** Name of a contract error code, e.g. 5 -> "EscrowNotFound". */
export function contractErrorName(code: number): string | undefined {
  return CONTRACT_ERRORS.get(code);
}

/**
 * Turns a raw RPC/host error string into a readable message. Contract errors
 * surface as `Error(Contract, #N)`; those are mapped to the Rust variant name.
 */
export function describeContractError(raw: string): { message: string; code?: number } {
  const match = /Error\(Contract, #(\d+)\)/.exec(raw);
  if (match) {
    const code = Number(match[1]);
    const name = contractErrorName(code);
    return { code, message: name ? `${name} (contract error #${code})` : `Contract error #${code}` };
  }
  return { message: raw };
}

/** Encodes `prepared.args` into ScVals using the contract spec. */
export function encodeInvocationArgs(prepared: PreparedInvocation): xdr.ScVal[] {
  try {
    return escrowSpec.funcArgsToScVals(prepared.method, prepared.args as object);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ValidationError(`Cannot encode arguments for ${prepared.method}: ${reason}`);
  }
}

/**
 * Decodes a contract return value. Functions returning `Result<T, EscrowError>`
 * decode to an Ok/Err wrapper; this unwraps Ok to `T` (Err already surfaces as
 * a failed simulation or transaction).
 */
export function decodeReturnValue<T = unknown>(method: string, retval: xdr.ScVal): T {
  const native = escrowSpec.funcResToNative(method, retval) as unknown;
  if (
    native !== null &&
    typeof native === "object" &&
    typeof (native as { isOk?: unknown }).isOk === "function" &&
    typeof (native as { unwrap?: unknown }).unwrap === "function"
  ) {
    return (native as { unwrap(): T }).unwrap();
  }
  return native as T;
}

/** Builds the unsigned InvokeHostFunction operation for a prepared call. */
export function buildInvokeOperation(prepared: PreparedInvocation): xdr.Operation {
  return new Contract(prepared.contractId).call(prepared.method, ...encodeInvocationArgs(prepared));
}

/**
 * Simulates, assembles and submits Soroban transactions for the escrow contract.
 * Used by `EscrowClient`, but usable on its own.
 */
export class EscrowTransactor {
  public readonly server: rpc.Server;

  constructor(
    rpcUrl: string,
    public readonly networkPassphrase: string,
    serverOptions?: rpc.Server.Options
  ) {
    this.server = new rpc.Server(rpcUrl, {
      allowHttp: rpcUrl.startsWith("http://"),
      ...serverOptions,
    });
  }

  private assemble(source: Account, prepared: PreparedInvocation, opts: BuildOptions = {}): Transaction {
    return new TransactionBuilder(source, {
      fee: opts.fee ?? BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(buildInvokeOperation(prepared))
      .setTimeout(opts.timeoutSeconds ?? 300)
      .build();
  }

  /**
   * Simulates a call without submitting it. For read-only methods no funded
   * account is needed: pass no `source` and a throwaway account is used.
   */
  async simulate<T = unknown>(prepared: PreparedInvocation, source?: string): Promise<SimulateOutcome<T>> {
    const account = source
      ? await this.server.getAccount(source)
      : new Account(Keypair.random().publicKey(), "0");
    const tx = this.assemble(account, prepared);
    const sim = await this.server.simulateTransaction(tx);

    if (rpc.Api.isSimulationError(sim)) {
      const { message, code } = describeContractError(sim.error);
      throw new SimulationFailedError(`${prepared.method} failed in simulation: ${message}`, {
        code,
        raw: sim.error,
      });
    }

    const retval = sim.result?.retval;
    return {
      result: (retval ? decodeReturnValue<T>(prepared.method, retval) : undefined) as T,
      minResourceFee: sim.minResourceFee,
      latestLedger: sim.latestLedger,
    };
  }

  /**
   * Builds a ready-to-sign transaction: loads the source account, simulates,
   * and attaches the footprint, auth entries and resource fee.
   * Returns base64 XDR for a wallet such as Freighter to sign.
   */
  async buildTransaction(prepared: PreparedInvocation, source: string, opts: BuildOptions = {}): Promise<string> {
    const account = await this.server.getAccount(source);
    const tx = this.assemble(account, prepared, opts);
    try {
      const ready = await this.server.prepareTransaction(tx);
      return ready.toXDR();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const { message, code } = describeContractError(raw);
      throw new SimulationFailedError(`${prepared.method} failed in simulation: ${message}`, { code, raw });
    }
  }

  /** Submits a signed transaction and waits for it to land in a ledger. */
  async submit<T = unknown>(signedXdr: string, method?: string, opts: SubmitOptions = {}): Promise<SubmitOutcome<T>> {
    const tx = TransactionBuilder.fromXDR(signedXdr, this.networkPassphrase);
    const sent = await this.server.sendTransaction(tx);

    if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
      throw new TransactionExecutionError(`Transaction rejected by RPC (${sent.status})`, sent.hash);
    }

    const deadline = Date.now() + (opts.timeoutMs ?? 60_000);
    const interval = opts.pollIntervalMs ?? 1_000;

    for (;;) {
      const status = await this.server.getTransaction(sent.hash);
      if (status.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        const retval = status.returnValue;
        return {
          hash: sent.hash,
          ledger: status.ledger,
          result: method && retval ? decodeReturnValue<T>(method, retval) : undefined,
        };
      }
      if (status.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new TransactionExecutionError(`Transaction ${sent.hash} failed on-chain`, sent.hash);
      }
      if (Date.now() > deadline) {
        throw new TransactionExecutionError(`Timed out waiting for transaction ${sent.hash}`, sent.hash);
      }
      await new Promise((r) => setTimeout(r, interval));
    }
  }
}
