import Link from "next/link";
import { Mountain, Compass, Leaf } from "lucide-react";
import { Benefits } from "@/components/chrome";
export const metadata = { title: "Our story" };
export default function Story() {
  return (
    <>
      <section className="story-hero container">
        <span className="eyebrow">BASED IN CALGARY. AT HOME OUT THERE.</span>
        <h1>
          Some things are better
          <br />
          <em>the long way around.</em>
        </h1>
        <p>
          The early start. The unfamiliar trail. The extra hour by the lake.
          <br />
          We’re here for the little things that turn a day outside into a story.
        </p>
        <img
          src="/images/mountain.jpg"
          alt="A rugged mountain peak against an open sky"
        />
      </section>
      <section className="story-copy container">
        <span className="eyebrow">THE NORTHLINE WAY</span>
        <h2>
          Good gear.
          <br />A little more possibility.
        </h2>
        <div>
          <p>
            Northline started with a simple idea: getting outside should feel
            like an invitation. You don’t need to summit something, set a
            record, or have every route figured out. You just need a little
            curiosity and gear you can count on.
          </p>
          <p>
            Inspired by the foothills and peaks west of Calgary, our collection
            brings together the everyday essentials that earn their place in a
            pack. Thoughtful materials, useful details, and room for the
            unexpected.
          </p>
          <p>
            For a morning on your local trail. A weekend under the stars. Or the
            long way home.
          </p>
          <Link className="button primary" href="/shop">
            Find your kind of outside
          </Link>
        </div>
      </section>
      <section className="story-values container">
        {[
          [
            Mountain,
            "Out there is for everyone.",
            "First walk or hundredth summit. There’s room on the trail.",
          ],
          [
            Compass,
            "Make the useful beautiful.",
            "Every pocket, layer, and little detail should earn its place.",
          ],
          [
            Leaf,
            "Go a little more thoughtfully.",
            "Choose well. Take care of your gear. Leave the trail a little better.",
          ],
        ].map(([Icon, title, copy]) => {
          const ValueIcon = Icon as typeof Mountain;
          return (
            <article key={String(title)}>
              <ValueIcon size={32} strokeWidth={1.3} />
              <h3>{String(title)}</h3>
              <p>{String(copy)}</p>
            </article>
          );
        })}
      </section>
      <Benefits />
    </>
  );
}
