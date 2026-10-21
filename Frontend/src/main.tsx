
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/react'

import './index.css'
import App from './App.tsx'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element "#root" was not found in index.html')
}

const root = createRoot(rootElement)

// NEW: Read the public Clerk key from the Vite environment.
const clerkPublishableKey =
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim()


root.render(
  <StrictMode>
    {clerkPublishableKey ? (
      // NEW: Make Clerk authentication available to the whole React app.
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        afterSignOutUrl="/?view=signin"
        signInFallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
      >
        <App />
      </ClerkProvider>
    ) : (
      <main className="configuration-message">
        <h1>Yakja setup required</h1>
        <p>
          Add VITE_CLERK_PUBLISHABLE_KEY to Frontend/.env using the
          Publishable Key from your Clerk Dashboard.
        </p>
        <p>Restart the Vite development server after updating the file.</p>
      </main>
    )}
  </StrictMode>,
)
