import { describe, expect, it } from "vitest";
import { cents, friendly, money, plusMinutes, shortStation } from "./format";

describe("format", () => {
  it("shows money the way the board does", () => {
    expect(money(0.5)).toBe("$0.50");
    expect(money(4.6712)).toBe("$4.67");
    expect(money(12.4)).toBe("$12");
  });
  it("shows a price as cents per dollar of cover, never zero", () => {
    expect(cents(0.1728)).toBe("17¢");
    expect(cents(0.001)).toBe("1¢");
  });
  it("adds the threshold to a due time, across midnight", () => {
    expect(plusMinutes("16:51", 5)).toBe("16:56");
    expect(plusMinutes("23:58", 5)).toBe("00:03");
  });
  it("shortens London termini", () => {
    expect(shortStation("London Victoria")).toBe("Victoria");
    expect(shortStation("Whitstable")).toBe("Whitstable");
  });
  it("explains program errors in plain words", () => {
    expect(friendly("Error Code: SlippageExceeded")).toBe("The price moved. Try again.");
    expect(friendly("this train has left: cover is closed")).toBe("This train has left: cover is closed.");
    expect(friendly("User rejected the request.")).toBe("Cancelled in the wallet.");
    expect(friendly("something else")).toBe("something else");
  });
});
