import { StrKey } from "@stellar/stellar-sdk";
import { SdkContractRegistry, KNOWN_CONTRACTS } from "../src/contractRegistry";
import { ValidationError } from "../src/errors";

describe("SdkContractRegistry Utility", () => {
  it("resolves the testnet escrow deployment", () => {
    const contracts = SdkContractRegistry.get("testnet");
    expect(contracts.escrowContractId).toBe(KNOWN_CONTRACTS.testnet.escrowContractId);
    expect(SdkContractRegistry.getEscrowContractId("testnet")).toBe(
      KNOWN_CONTRACTS.testnet.escrowContractId
    );
  });

  it("every listed contract ID is a valid StrKey", () => {
    for (const net of Object.values(KNOWN_CONTRACTS)) {
      for (const id of [net.escrowContractId, net.usdcTokenId, net.xlmTokenId]) {
        if (id !== null) expect(StrKey.isValidContract(id)).toBe(true);
      }
    }
  });

  it("keeps USDC and XLM token contracts distinct", () => {
    expect(SdkContractRegistry.getUsdcTokenId("testnet")).not.toBe(
      SdkContractRegistry.getXlmTokenId("testnet")
    );
  });

  it("throws instead of returning a placeholder when mainnet has no escrow", () => {
    expect(SdkContractRegistry.get("mainnet").escrowContractId).toBeNull();
    expect(() => SdkContractRegistry.getEscrowContractId("mainnet")).toThrow(ValidationError);
    expect(SdkContractRegistry.getUsdcTokenId("public")).toBe(KNOWN_CONTRACTS.public.usdcTokenId);
  });

  it("rejects unknown networks", () => {
    expect(() => SdkContractRegistry.get("futurenet")).toThrow(ValidationError);
  });
});
