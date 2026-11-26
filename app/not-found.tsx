import Link from "next/link";
import { Mountain } from "lucide-react";
export default function NotFound() {
  return (
    <div className="container empty-state page-empty">
      <Mountain size={50} strokeWidth={1} />
      <span className="eyebrow">A LITTLE OFF THE MAP</span>
      <h1>This trail doesn’t go anywhere.</h1>
      <p>Let’s find you a better way out there.</p>
      <Link href="/shop" className="button primary">
        Explore the collection
      </Link>
    </div>
  );
}
