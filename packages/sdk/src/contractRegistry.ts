/**
 * ContractRegistry
 * Known escrow deployments and token contracts per network.
 *
 * Only real, verifiable deployments are listed. A network with no escrow
 * deployment has `escrowContractId: null`, and `getEscrowContractId` throws
 * for it instead of returning a placeholder address.
 */
import { ValidationError } from "./errors";

export interface NetworkContracts {
  /** Escrow contract deployed from an attested release, or null if none. */
  escrowContractId: string | null;
  /** Circle USDC Stellar Asset Contract. */
  usdcTokenId: string;
  /** Native XLM Stellar Asset Contract. */
  xlmTokenId: string;
}

export const KNOWN_CONTRACTS: Record<"testnet" | "public", NetworkContracts> = {
  testnet: {
    // v0.4.0 release build, source-verifiable on StellarExpert.
    escrowContractId: "CAPFQHLCXCQ7WMUUL23G7ASEGT24BDF2P7HWGH6RI7ORIEAJEBBJJ3OL",
    // USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
    usdcTokenId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    xlmTokenId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  },
  public: {
    // Not deployed to mainnet yet; see ROADMAP.md.
    escrowContractId: null,
    // USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
    usdcTokenId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    xlmTokenId: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
  },
};

function resolveKey(network: string): "testnet" | "public" {
  const key = (network || "testnet").toLowerCase().trim();
  if (key === "mainnet" || key === "public") return "public";
  if (key === "testnet") return "testnet";
  throw new ValidationError(`No known contracts for network "${network}" (supported: testnet, mainnet)`);
}

export class SdkContractRegistry {
  static get(network: string = "testnet"): NetworkContracts {
    return KNOWN_CONTRACTS[resolveKey(network)];
  }

  /** Escrow contract ID for a network. Throws if the escrow is not deployed there. */
  static getEscrowContractId(network: string = "testnet"): string {
    const id = this.get(network).escrowContractId;
    if (!id) {
      throw new ValidationError(
        `The escrow contract is not deployed on ${network}. Pass your own contractId to EscrowClient.`
      );
    }
    return id;
  }

  static getUsdcTokenId(network: string = "testnet"): string {
    return this.get(network).usdcTokenId;
  }

  static getXlmTokenId(network: string = "testnet"): string {
    return this.get(network).xlmTokenId;
  }
}
