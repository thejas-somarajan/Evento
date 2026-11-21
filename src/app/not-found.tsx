import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">We couldn’t find this page</h1>
      <p className="text-sm text-muted">
        The link may be out of date. Go back to home to find what you need.
      </p>
      <LinkButton href="/">Go to home</LinkButton>
    </main>
  );
}
