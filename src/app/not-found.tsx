import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Shell } from "@/components/shell";
import { cn } from "cn";

export default function NotFound() {
  return (
    <Shell>
      <h1 className="condensed text-4xl font-semibold tracking-tight">
        That claim is not on this book.
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
        The sample book has six files. If the number is wrong, the desk has
        nothing to read and will not invent one.
      </p>
      <Link
        href="/"
        className={cn(buttonVariants({ size: "lg" }), "mt-6 h-10 px-4")}
      >
        Back to the book
      </Link>
    </Shell>
  );
}
