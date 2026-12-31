import { Book } from "@/components/book";
import { claims } from "@/lib/claims";
import { orderCases, runCase, summarize } from "@/lib/engine";

export default function Home() {
  const files = orderCases(claims.map((claim) => runCase(claim)));
  return <Book files={files} summary={summarize(files)} />;
}
