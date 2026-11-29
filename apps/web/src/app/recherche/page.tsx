import type { Metadata } from "next";
import { SwimmerSearch } from "@/components/swimmer-search";

export const metadata: Metadata = { title: "Recherche" };

export default function SearchPage() {
  return (
    <main>
      <header className="flex flex-col gap-4 bg-ink px-4 pt-5 pb-7 text-on-ink">
        <h1 className="display-l uppercase">Recherche</h1>
        <SwimmerSearch />
      </header>
    </main>
  );
}
