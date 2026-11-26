import Link from "next/link";
import { Mountain, Compass, Plus } from "lucide-react";
import { Catalog } from "@/components/catalog";
import { Benefits } from "@/components/chrome";

export default function Home() {
  return (
    <>
      <section className="hero">
        <img
          className="hero-image"
          src="/images/mountain.jpg"
          alt="Sunlight falling across a rugged mountain valley"
          fetchPriority="high"
        />
        <div className="hero-shade" />
        <div className="hero-content container">
          <span className="hero-eyebrow">
            <span /> OUT THERE IS A GOOD PLACE TO BE.
          </span>
          <h1>
            Take the
            <br />
            <em>long way.</em>
          </h1>
          <p>
            Good gear for the trails less travelled.
            <br />
            And all the little adventures in between.
          </p>
          <div className="hero-buttons">
            <Link href="/shop" className="button orange">
              Find your next adventure
            </Link>
            <Link href="/story" className="hero-story">
              Meet Northline
            </Link>
          </div>
          <div className="hero-caption">
            <Compass size={17} />
            <span>BUILT FOR THE WAY OUT.</span>
          </div>
        </div>
        <div className="hero-location">
          <Mountain size={21} />
          <span>
            A HIGHER KIND OF EVERYDAY.<small>THE CANADIAN ROCKIES</small>
          </span>
        </div>
      </section>
      <div className="brand-note">
        <Mountain size={19} />
        <span>
          For early starts. Unmarked trails. And stories worth bringing home.
        </span>
        <span className="note-end">THAT’S THE NORTHLINE WAY.</span>
      </div>
      <Catalog home />
      <section className="adventure-banner container">
        <div>
          <span className="eyebrow">THE WEEKEND DOESN’T NEED A PLAN.</span>
          <h2>
            Just a good pack.
            <br />
            And a little curiosity.
          </h2>
          <p>
            Room for the essentials.
            <br />
            Ready for the unexpected.
          </p>
          <Link href="/shop?category=Packs" className="button primary">
            Find your pack
          </Link>
        </div>
        <div className="banner-pack">
          <img
            src="/images/summit-pack.svg"
            alt="Northline Summit expedition pack"
            loading="lazy"
          />
          <span className="pack-seal">
            <Mountain size={26} />
            <span>
              GO A LITTLE
              <br />
              FURTHER.
            </span>
          </span>
        </div>
        <span className="banner-footnote">PACK LESS. EXPERIENCE MORE.</span>
      </section>
      <Benefits />
    </>
  );
}
