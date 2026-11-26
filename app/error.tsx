"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="container empty-state page-empty">
      <h1>A little bump in the trail.</h1>
      <p>We couldn’t load this page. Please try once more.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
