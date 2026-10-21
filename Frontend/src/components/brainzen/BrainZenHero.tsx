export default function BrainZenHero() {
  return (
    <section className="bz-hero" id="brainzen-home" aria-labelledby="bz-hero-title">
      <div className="bz-hero-copy">
        <p className="bz-hero-kicker">
          <span aria-hidden="true" />
          BRAINZEN
        </p>
        <h1 id="bz-hero-title">
          Your knowledge,
          <br />
          <em>organized in one place.</em>
        </h1>
        <p className="bz-hero-description">
          Save, find and revisit the things that matter. From articles and videos
          <br className="bz-hero-desktop-break" />
          to notes and images — keep everything in your personal universe.
        </p>
      </div>
    </section>
  )
}
