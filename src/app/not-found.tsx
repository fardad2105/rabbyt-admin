import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold text-iris-600">404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink">This page doesn’t exist</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">Check the address, or head back to the overview.</p>
      <ButtonLink href="/" className="mt-6">
        Go to overview
      </ButtonLink>
    </main>
  );
}
