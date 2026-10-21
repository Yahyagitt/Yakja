import { useEffect, useState, type FormEvent } from 'react'
import '../css/LandingPage.css'

const GITHUB_URL = 'https://github.com/Yahyagitt/brainzen'
const CONTACT_EMAIL = 'yahyamohd232@gmail.com'

// Public profile links shown in the About section.
const LINKEDIN_URL = 'https://www.linkedin.com/in/mohammedyahyaahmed/'
const HASHNODE_URL = 'https://hashnode.com/@yahyaahmed'
const X_URL = 'https://x.com/yahyx_ahm3d'
const SOCIAL_LINKS = [
    { label: 'LINKEDIN', href: LINKEDIN_URL },
    { label: 'HASHNODE', href: HASHNODE_URL },
    { label: 'X / TWITTER', href: X_URL },
    { label: 'GITHUB', href: GITHUB_URL },
] as const

const faqs = [
    {
        question: 'What is Yakja?',
        answer:
            "A personal space for saving and revisiting useful content. BrainZen is its knowledge experience: keep links and resources together, add your own context, and find them later.",
    },
    {
        question: 'How is it different from a folder or playlist?',
        answer:
            "Yakja is designed around flexible organization and search across saved content, so finding a resource does not depend only on remembering where you put it.",
    },
    {
        question: 'Can I share an entire Brain or a single item?',
        answer:
            'The sharing experience supports both individual items and a collection, with a separate view for the person opening a shared link.',
    },
    {
        question: "Will shared content keep the other person's organization?",
        answer:
            "You can view shared content and save a copy into your own space, where you can organize it with your own notes and tags.",
    },
    {
        question: 'Can Yakja remind me to revisit something?',
        answer:
            'Reminders are designed for in-app reminders, browser notifications, and email reminders. Actual email delivery depends on the service configuration.',
    },
    {
        question: 'What can I save?',
        answer:
            'Yakja is being built for useful resources such as links, articles, videos, images, documents, and other content supported by the current implementation.',
    },
]

function Mark() {
    return <img className="yk-mark" src="/assets/landing/yakja-logo.png" alt="" aria-hidden="true" />
}

type FeatureArtworkProps = {
    image: string
    fallback: string
    className?: string
}

function FeatureArtwork({ image, fallback, className = '' }: FeatureArtworkProps) {
    return (
        <div className={`yk-feature-art ${className}`} aria-hidden="true">
            <span className="yk-feature-art-fallback">{fallback}</span>
            <img
                src={image}
                alt=""
                loading="lazy"
                decoding="async"
                onError={(event) => { event.currentTarget.hidden = true }}
            />
        </div>
    )
}

function Arrow() {
    return <span aria-hidden="true" className="yk-arrow">↗</span>
}

type LandingPageProps = {
    onRequestSignIn: () => void
}

export default function LandingPage({ onRequestSignIn }: LandingPageProps) {
    const [menuOpen, setMenuOpen] = useState(false)

    // Reveal sections as they enter the viewport without attaching scroll handlers.
    useEffect(() => {
        const landingRoot = document.querySelector<HTMLElement>('.yk-landing')
        if (!landingRoot) return

        const revealTargets = Array.from(
            landingRoot.querySelectorAll<HTMLElement>('.yk-reveal'),
        )
        const prefersReducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches

        if (prefersReducedMotion || !('IntersectionObserver' in window)) {
            revealTargets.forEach((target) => target.classList.add('is-visible'))
            return
        }

        landingRoot.classList.add('yk-reveal-enabled')
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return
                    entry.target.classList.add('is-visible')
                    observer.unobserve(entry.target)
                })
            },
            { threshold: 0.01, rootMargin: '0px 0px -4% 0px' },
        )

        revealTargets.forEach((target) => observer.observe(target))

        return () => {
            observer.disconnect()
            landingRoot.classList.remove('yk-reveal-enabled')
        }
    }, [])

    function closeMenu() {
        setMenuOpen(false)
    }

    function handleContactSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const name = String(form.get('name') ?? '').trim()
        const email = String(form.get('email') ?? '').trim()
        const subject = String(form.get('subject') ?? '').trim()
        const message = String(form.get('message') ?? '').trim()
        const body = [`Hi Yahya,`, '', message, '', `From: ${name}`, `Reply email: ${email}`].join('\n')
        window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject || `Yakja message from ${name}`)}&body=${encodeURIComponent(body)}`
    }

    return (
        <main className="yk-landing" id="home">
            <header className="yk-header">
                <a className="yk-brand" href="#home" onClick={closeMenu} aria-label="Yakja home">
                    <Mark /><span>YAKJA</span>
                </a>
                <button className="yk-menu-toggle" type="button" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen((open) => !open)}>
                    <span /><span />
                </button>
                <nav className={`yk-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
                    <a href="#home" onClick={closeMenu}>Home</a>
                    <a href="#why-yakja" onClick={closeMenu}>Why Yakja</a>
                    <a href="#faq" onClick={closeMenu}>FAQ</a>
                    <a href="#about" onClick={closeMenu}>About</a>
                    <a href="#contact" onClick={closeMenu}>Contact</a>
                    <button className="yk-nav-cta" type="button" onClick={() => { closeMenu(); onRequestSignIn() }}>Try now <Arrow /></button>
                </nav>
            </header>

            <section className="yk-hero" aria-labelledby="yk-hero-title">
                <div className="yk-hero-copy yk-reveal">
                    <p className="yk-kicker"><span /> YOUR KNOWLEDGE. ONE UNIVERSE.</p>
                    <h1 id="yk-hero-title">YAKJA</h1>
                    <p className="yk-hero-tagline">Keep what matters.</p>
                    <div className="yk-red-rule" />
                    <p className="yk-hero-subhead">A SECOND BRAIN THAT THINKS YOUR WAY.</p>
                    <p className="yk-hero-description">Save the things worth keeping. Organize them on your terms. Find them when you need them, and share a little of your entire brain—without losing your way.</p>
                    <div className="yk-hero-actions">
                        <button className="yk-button yk-button-primary" type="button" onClick={onRequestSignIn}>TRY NOW <Arrow /></button>
                        <a className="yk-button yk-button-ghost" href={GITHUB_URL} target="_blank" rel="noreferrer">STAR ON GITHUB <Arrow /></a>
                    </div>
                </div>
                <a className="yk-demo-card yk-reveal" href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="View demo on GitHub">
                    <span className="yk-demo-preview"><img src="/assets/landing/demo-preview.png" alt="" loading="eager" decoding="async" /><span className="yk-play-icon" /></span>
                    <span className="yk-demo-label"><strong>VIEW DEMO ON GITHUB</strong><small>Open the project repository <Arrow /></small></span>
                </a>
                <div className="yk-hero-bottom yk-reveal"><span>01 / YOUR PERSONAL KNOWLEDGE SPACE</span><span>BUILT FOR THE IDEAS YOU RETURN TO <b>✦</b></span></div>
            </section>

            <section className="yk-section yk-why" id="why-yakja">
                <div className="yk-section-intro yk-reveal">
                    <div><p className="yk-kicker"><span /> THE REASON YAKJA EXISTS</p><h2>Saving was easy.<br /><em>Finding it again wasn't.</em></h2></div>
                    <p className="yk-intro-copy">Most tools tell you where to put your ideas. Yakja starts with a different question: why should you have to think like the tool?</p>
                </div>
                <div className="yk-feature-grid">
                    <article className="yk-feature-card yk-reveal">
                        <div className="yk-feature-content">
                            <div className="yk-feature-top"><span>01</span><small>ORGANIZE YOUR WAY</small></div>
                            <div className="yk-feature-body">
                                <h3>One link. A hundred ways to save it.</h3>
                                <p>People remember the same useful thing differently. Rigid folders and identical titles do not reflect how each person thinks.</p>
                            </div>
                            <div className="yk-feature-foot"><b>YAKJA SOLVES IT</b><p>Save with your own titles, tags and notes. Duplicate handling helps keep the same thing from cluttering your space.</p></div>
                        </div>
                        <FeatureArtwork image="/assets/landing/problem-01-duplicates.jpeg" fallback="ᛟ" className="yk-art-rune" />
                    </article>

                    <article className="yk-feature-card yk-reveal">
                        <div className="yk-feature-content">
                            <div className="yk-feature-top"><span>02</span><small>SEARCH BEYOND PLAYLISTS</small></div>
                            <div className="yk-feature-body">
                                <h3>A playlist can still become a pile.</h3>
                                <p>Playlists separate content, but once they fill up, the same old problem returns: where was that one thing?</p>
                            </div>
                            <div className="yk-feature-foot"><b>YAKJA SOLVES IT</b><p>Keep your structure and search across saved content. Find it by details and tags, not by remembering a playlist.</p></div>
                        </div>
                        <FeatureArtwork image="/assets/landing/problem-02-playlists.jpeg" fallback="✳" className="yk-art-orbit" />
                    </article>

                    <article className="yk-feature-card yk-reveal">
                        <div className="yk-feature-content">
                            <div className="yk-feature-top"><span>03</span><small>SHARE ON YOUR TERMS</small></div>
                            <div className="yk-feature-body">
                                <h3>Sharing shouldn't stop at one item.</h3>
                                <p>Sometimes one link is not enough. Repeatedly sharing the same content can create clutter and copies.</p>
                            </div>
                            <div className="yk-feature-foot"><b>YAKJA SOLVES IT</b><p>Share your entire Brain or one item. Disable a share link when you're done, with duplicate protection helping keep things tidy.</p></div>
                        </div>
                        <FeatureArtwork image="/assets/landing/problem-03-sharing.jpeg" fallback="↗" className="yk-art-share" />
                    </article>

                    <article className="yk-feature-card yk-reveal">
                        <div className="yk-feature-content">
                            <div className="yk-feature-top"><span>04</span><small>MAKE IT YOURS</small></div>
                            <div className="yk-feature-body">
                                <h3>Don't inherit someone else's system.</h3>
                                <p>A shared collection makes sense to the person who built it—but their labels and structure may not make sense to you.</p>
                            </div>
                            <div className="yk-feature-foot"><b>YAKJA SOLVES IT</b><p>Preview shared content, then save it to your own space and organize it in the way that works for your brain.</p></div>
                        </div>
                        <FeatureArtwork image="/assets/landing/problem-04-make-it-yours.jpeg" fallback="⟳" className="yk-art-copy" />
                    </article>

                    <article className="yk-feature-card yk-feature-wide yk-reveal">
                        <div className="yk-feature-content">
                            <div className="yk-feature-top"><span>05</span><small>RETURN TO WHAT MATTERS</small></div>
                            <div className="yk-feature-body">
                                <h3>Saved today. Forgotten tomorrow.</h3>
                                <p>Useful stuff ends up buried or disappears into the pile when life gets busy.</p>
                            </div>
                            <div className="yk-feature-foot">
                                <b>YAKJA SOLVES IT</b>
                                <p>Set a reminder and come back to it. Designed for in-app reminders, browser notifications and email reminders.</p>
                                <div className="yk-mini-tags"><span>IN-APP</span><span>BROWSER NOTIFICATIONS</span><span>EMAIL</span><span>WHEN YOU REOPEN YAKJA</span></div>
                            </div>
                        </div>
                        <FeatureArtwork image="/assets/landing/problem-05-reminders.jpeg" fallback="◷" className="yk-art-clock" />
                    </article>
                </div>
            </section>

            <section className="yk-section yk-faq" id="faq">
                <div className="yk-faq-intro yk-reveal"><Mark /><p className="yk-kicker"><span /> QUESTIONS BEFORE YOU ENTER</p><h2>A few things<br /><em>worth knowing.</em></h2><p>A little clarity before you start building your personal universe of ideas.</p><a className="yk-text-link" href={`mailto:${CONTACT_EMAIL}`}>DIDN'T FIND YOUR ANSWER? <strong>Send me a message <Arrow /></strong></a></div>
                <div className="yk-faq-list yk-reveal">{faqs.map((faq) => <details className="yk-faq-item yk-reveal" key={faq.question}><summary>{faq.question}<span aria-hidden="true">+</span></summary><p>{faq.answer}</p></details>)}</div>
            </section>

            <section className="yk-section yk-about" id="about">
                <div className="yk-about-art yk-reveal"><img src="/assets/landing/about-yahya.png" alt="Monochrome sketch portrait used in the Yakja project introduction" loading="lazy" decoding="async" /></div>
                <div className="yk-about-copy yk-reveal"><p className="yk-kicker"><span /> THE PERSON BEHIND THE PROJECT</p><h2>Hi👋. I am Yahya<br /><em>the mind behind it.</em></h2><p>I'm a developer interested in how we learn, connect ideas and build tools that feel natural to use. Yakja began with a simple thought: your second brain should adapt to the way you think—not force you into someone else's system.</p><p>I'm building it step by step, learning through the real work of designing, implementing and refining a product. The goal is not to save more things. It's to make the things worth saving useful again.</p><div className="yk-about-tags"><span>CURIOSITY</span><span>INTENTIONAL LEARNING</span><span>BUILT IN PUBLIC</span></div><div className="yk-social-links">{SOCIAL_LINKS.filter((link) => link.href).map((link) => <a key={link.label} href={link.href} target="_blank" rel="noreferrer">{link.label} <Arrow /></a>)}<a href={`mailto:${CONTACT_EMAIL}`}>EMAIL <Arrow /></a><a href="#contact">CONTACT <Arrow /></a></div></div>
            </section>

            <section className="yk-section yk-contact" id="contact">
                <div className="yk-contact-copy yk-reveal"><p className="yk-kicker"><span /> LET'S START A CONVERSATION</p><h2>Have a thought?<br /><em>Send it my way.</em></h2><p>Feedback, a question about Yakja, a collaboration idea—or a resource you think belongs in this universe. I'd like to hear from you.</p><p className="yk-contact-note"><span>✉</span> Good ideas begin with a conversation.<small>The message is addressed to Yahya and opens in your email app for you to send.</small></p></div>
                <form className="yk-contact-form yk-reveal" onSubmit={handleContactSubmit}>
                    <div className="yk-form-top"><span>YOUR MESSAGE</span><span>MESSAGE / 01</span></div>
                    <div className="yk-form-row"><label>Your name<input name="name" autoComplete="name" placeholder="How should I address you?" required maxLength={100} /></label><label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} /></label></div>
                    <label>Subject<input name="subject" placeholder="What is this about?" required maxLength={160} /></label>
                    <label>Your message<textarea name="message" placeholder="Tell me what's on your mind..." rows={5} required maxLength={5000} /></label>
                    <div className="yk-form-bottom"><small>Prefer email? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></small><button className="yk-button yk-button-primary" type="submit">OPEN EMAIL TO SEND <Arrow /></button></div>
                    <p className="yk-form-disclaimer">Your email app opens with yahyamohd232@gmail.com in the To field. Review and press Send there; this page does not send or store the message itself.</p>
                </form>
            </section>

            <footer className="yk-footer yk-reveal"><a className="yk-brand" href="#home"><Mark /><span>YAKJA</span></a><p>A universe for the things you want to keep—and the ideas you don't want to lose.</p><a className="yk-footer-curiosity" href="#home"><img src="/assets/landing/footer-chibi.png" alt="" loading="lazy" decoding="async" /><span><strong>Stay curious.</strong><small>Your next thought has a home.</small></span></a><div className="yk-footer-links"><a href="#why-yakja">WHY YAKJA</a><a href="#faq">FAQ</a><a href="#about">ABOUT</a><a href="#contact">CONTACT</a><a href={GITHUB_URL} target="_blank" rel="noreferrer">GITHUB <Arrow /></a></div><div className="yk-footer-bottom"><span>© {new Date().getFullYear()} YAKJA · BUILT WITH INTENTION</span><a href="#home" aria-label="Back to top">BACK TO TOP ↑</a></div></footer>
        </main>
    )
}
