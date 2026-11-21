"use client";

import { Button, LinkButton } from "@/components/ui";

export default function PageError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">We couldn’t open this page</h1>
      <p className="text-sm text-muted">
        Please try again. If the problem continues, go back to home and open the
        page from there.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={retry}>Try again</Button>
        <LinkButton href="/" variant="secondary">
          Go to home
        </LinkButton>
      </div>
    </main>
  );
}
