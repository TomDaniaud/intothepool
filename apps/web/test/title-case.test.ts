import { describe, expect, it } from "vitest";
import { titleCase } from "../src/lib/format";

describe("titleCase", () => {
  it("met en casse normale les lieux écrits en capitales", () => {
    expect(titleCase("CHERBOURG-EN-COTENTIN")).toBe("Cherbourg-en-Cotentin");
    expect(titleCase("DAUPHINS D'ANNECY")).toBe("Dauphins d'Annecy");
    expect(titleCase("LES DAUPHINS DE ST-OMER")).toBe("Les Dauphins de St-Omer");
  });

  it("garde les sigles de clubs en capitales", () => {
    expect(titleCase("CN MARSEILLE")).toBe("CN Marseille");
    expect(titleCase("EN CAEN")).toBe("EN Caen");
    expect(titleCase("PHOENIX ASD")).toBe("Phoenix ASD");
    expect(titleCase("ASPTT GRENOBLE")).toBe("ASPTT Grenoble");
  });
});
