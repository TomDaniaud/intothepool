/** Une suggestion de la recherche, quel que soit son type */
export type SearchHit =
  | {
      type: "swimmer";
      score: number;
      iuf: string;
      lastName: string;
      firstName: string;
      birthYear: number | null;
      clubName: string | null;
    }
  | {
      type: "competition";
      score: number;
      id: string;
      name: string;
      location: string | null;
      level: string;
      startDate: string;
      endDate: string | null;
    }
  | { type: "club"; score: number; id: string; name: string; region: string | null };
