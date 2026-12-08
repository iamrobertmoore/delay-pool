import { describe, expect, it } from "vitest";
import { isStation, searchStations, stationName, STATION_NAMES } from "./stations";

describe("station list", () => {
  it("covers every National Rail station by CRS code", () => {
    expect(Object.keys(STATION_NAMES).length).toBeGreaterThan(2500);
    expect(stationName("CBE")).toBe("Canterbury East");
    expect(stationName("VIC")).toBe("London Victoria");
    expect(stationName("STP")).toBe("London St Pancras");
    expect(stationName("ZZZ")).toBe("ZZZ");
    expect(isStation("BTN")).toBe(true);
    expect(isStation("btn")).toBe(false);
    expect(isStation("ZZZ")).toBe(false);
  });

  it("finds stations by code, name start, word start and fragment", () => {
    expect(searchStations("cbe")[0]).toEqual({ crs: "CBE", name: "Canterbury East" });
    expect(searchStations("canterb").map((s) => s.crs)).toEqual(expect.arrayContaining(["CBE", "CBW"]));
    expect(searchStations("bridge", 50).some((s) => s.name === "London Bridge")).toBe(true);
    expect(searchStations("kings cross")[0]?.crs).toBe("KGX");
    expect(searchStations("")).toEqual([]);
    expect(searchStations("whitstable")[0]?.crs).toBe("WHI");
  });
});
