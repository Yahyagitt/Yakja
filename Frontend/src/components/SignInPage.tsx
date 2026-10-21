
import { useEffect, useState } from 'react'
import { SignIn, SignUp } from '@clerk/react'

import '../css/SignInPage.css'

type AuthMode = 'sign-in' | 'sign-up'
type AuthView = AuthMode | 'recovery'

type SignInPageProps = {
    mode: AuthMode
    onBackToLanding: () => void
    redirectUrl?: string
}

function getAuthViewFromHash(): AuthView {
    const hash = window.location.hash.toLowerCase()

    if (
        hash.includes('forgot-password') ||
        hash.includes('reset-password')
    ) {
        return 'recovery'
    }

    return 'sign-in'
}

const clerkAppearance = {
    variables: {
        colorPrimary: '#c91535',
        colorBackground: 'transparent',
        colorForeground: '#f5f1ef',
        colorMutedForeground: '#b6b0af',
        colorInput: 'rgba(9, 10, 12, 0.58)',
        colorInputForeground: '#f5f1ef',
        colorDanger: '#ff5369',
        borderRadius: '6px',
        fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    },
    elements: {
        // Explicitly target the container holding the social buttons.
        socialButtonsBlockButtons: 'yk-social-provider-grid',
    },
    options: {
        socialButtonsPlacement: 'bottom' as const,
        socialButtonsVariant: 'blockButton' as const,
    },
}

export default function SignInPage({
    mode,
    onBackToLanding,
    redirectUrl,
}: SignInPageProps) {
    const [authView, setAuthView] = useState<AuthView>(() =>
        mode === 'sign-up' ? 'sign-up' : getAuthViewFromHash(),
    )

    useEffect(() => {
        const syncAuthView = () => {
            setAuthView(
                mode === 'sign-up' ? 'sign-up' : getAuthViewFromHash(),
            )
        }

        window.addEventListener('hashchange', syncAuthView)
        window.addEventListener('popstate', syncAuthView)

        return () => {
            window.removeEventListener('hashchange', syncAuthView)
            window.removeEventListener('popstate', syncAuthView)
        }
    }, [mode])

    const heading =
        mode === 'sign-up'
            ? 'Create your account.'
            : authView === 'recovery'
                ? 'Recover access.'
                : 'Welcome back.'

    const subheading =
        mode === 'sign-up'
            ? 'JOIN THE YAKJA UNIVERSE'
            : authView === 'recovery'
                ? 'GET BACK TO YOUR UNIVERSE'
                : 'SIGN IN TO YAKJA'

    const signInUrl = redirectUrl
        ? `/?view=signin&returnTo=${encodeURIComponent(redirectUrl)}`
        : '/?view=signin'
    const signUpUrl = redirectUrl
        ? `/?view=signup&returnTo=${encodeURIComponent(redirectUrl)}`
        : '/?view=signup'

    return (
        <main
            className="yk-signin-page"
            data-auth-view={mode === 'sign-up' ? 'sign-up' : authView}
        >
            <button
                className="yk-signin-brand"
                type="button"
                onClick={onBackToLanding}
                aria-label="Return to Yakja landing page"
            >
                <img
                    src="/assets/landing/yakja-logo.png"
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    onError={(event) => {
                        event.currentTarget.hidden = true
                    }}
                />
                <span>YAKJA</span>
            </button>

            <div className="yk-signin-layout">
                <section
                    className="yk-signin-story"
                    aria-labelledby="yk-signin-story-title"
                >
                    <span className="yk-signin-story-mark" aria-hidden="true" />

                    <div className="yk-signin-story-copy">
                        <p className="yk-signin-eyebrow">
                            YOUR KNOWLEDGE. ONE UNIVERSE.
                        </p>

                        <h1 id="yk-signin-story-title">
                            Your universe.
                            <br />
                            <em>Your knowledge.</em>
                        </h1>

                        <p className="yk-signin-tagline">
                            Keep what matters.
                        </p>

                        <span
                            className="yk-signin-story-rule"
                            aria-hidden="true"
                        />
                    </div>
                </section>

                <section
                    className="yk-signin-panel"
                    aria-labelledby="yk-signin-title"
                >
                    <span
                        className="yk-signin-corner yk-signin-corner-top"
                        aria-hidden="true"
                    />
                    <span
                        className="yk-signin-corner yk-signin-corner-bottom"
                        aria-hidden="true"
                    />

                    <div className="yk-signin-panel-heading">
                        <span
                            className="yk-signin-panel-rule"
                            aria-hidden="true"
                        />

                        <h2 id="yk-signin-title">{heading}</h2>
                        <p>{subheading}</p>
                    </div>

                    <div className="yk-signin-clerk">
                        {mode === 'sign-up' ? (
                            <SignUp
                                routing="hash"
                                signInUrl={signInUrl}
                                forceRedirectUrl={redirectUrl}
                                fallbackRedirectUrl={redirectUrl ?? '/'}
                                appearance={clerkAppearance}
                            />
                        ) : (
                            <SignIn
                                routing="hash"
                                signUpUrl={signUpUrl}
                                forceRedirectUrl={redirectUrl}
                                fallbackRedirectUrl={redirectUrl ?? '/'}
                                appearance={clerkAppearance}
                            />
                        )}
                    </div>
                </section>
            </div>
        </main>
    )
}
