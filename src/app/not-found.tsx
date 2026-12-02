import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <div className="mb-4 text-6xl">🧭</div>
        <h1 className="font-display text-4xl font-semibold text-forest">Off the map</h1>
        <p className="mt-2 text-muted">This page took a wrong turn.</p>
        <Link href="/" className="btn btn-forest mt-6">
          Take me home
        </Link>
      </div>
    </div>
  );
}
