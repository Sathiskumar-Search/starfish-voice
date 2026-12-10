import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="text-center">
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-2xl font-semibold">Page not found</h1>
        <Link href="/" className={`${buttonVariants({ variant: "secondary" })} mt-4`}>
          Go to Command Centre
        </Link>
      </div>
    </main>
  );
}
