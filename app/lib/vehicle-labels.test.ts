import { describe, expect, it } from "vitest";
import { carImage, fuelLabel, transLabel, transmissionLegend } from "./vehicle-labels";

describe("vehicle labels", () => {
  it("labels transmissions", () => {
    expect(transLabel("AS8")).toBe("Auto (select shift) 8-spd");
    expect(transLabel("AV")).toBe("CVT");
    expect(transLabel("M6")).toBe("Manual 6-spd");
    expect(transLabel("A10")).toBe("Automatic 10-spd");
  });
  it("builds a transmission legend from the code map", () => {
    expect(transmissionLegend()).toBe("A Automatic · AM Automated manual · AS Auto (select shift) · AV CVT · M Manual · # = gears");
  });
  it("labels fuels", () => {
    expect(fuelLabel("Z")).toBe("Premium gasoline");
    expect(fuelLabel("Q")).toBe("Q");
  });
  it("maps class to image", () => {
    expect(carImage("Pickup truck: Standard")).toBe("/img/car-pickup.png");
    expect(carImage("Sport utility vehicle: Small")).toBe("/img/car-suv.png");
    expect(carImage("Minivan")).toBe("/img/car-van.png");
    expect(carImage("Mid-size")).toBe("/img/car-sedan.png");
  });
});
