import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="font-display text-4xl font-semibold text-forest">Page not found</h1>
        <p className="mt-2 text-muted">The link may be broken or the page was removed.</p>
        <Link href="/" className="btn btn-forest mt-6">
          Back to trips
        </Link>
      </div>
    </div>
  );
}
