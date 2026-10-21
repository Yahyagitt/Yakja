
import { UserButton } from '@clerk/react'

import BrainZenIcon from './BrainZenIcon'

export type BrainZenSection = 'brainzen' | 'shared-links' | 'search-shared-links' | 'reminders'

type BrainZenSidebarProps = {
  activeSection: BrainZenSection
  displayName: string
  email: string
  missedReminderCount?: number
  onNavigate: (section: BrainZenSection) => void
}

export default function BrainZenSidebar({
  activeSection,
  displayName,
  email,
  missedReminderCount = 0,
  onNavigate,
}: BrainZenSidebarProps) {
  return (
    <aside className="bz-sidebar" aria-label="Yakja workspace sidebar">
      <a
        className="bz-sidebar-brand"
        href="#brainzen-home"
        aria-label="Yakja BrainZen home"
        onClick={(event) => {
          event.preventDefault()
          onNavigate('brainzen')
        }}
      >
        <img
          className="bz-sidebar-logo"
          src="/assets/landing/yakja-logo.png"
          alt=""
          aria-hidden="true"
          decoding="async"
          onError={(event) => {
            event.currentTarget.hidden = true
          }}
        />
        <span className="bz-sidebar-brand-word">YAKJA</span>
        <span className="bz-sidebar-brand-caption">
          YOUR KNOWLEDGE.
          <br />
          ONE UNIVERSE.
        </span>
      </a>

      <nav className="bz-sidebar-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`bz-nav-item${activeSection === 'brainzen' ? ' is-active' : ''}`}
          aria-current={activeSection === 'brainzen' ? 'page' : undefined}
          onClick={() => onNavigate('brainzen')}
        >
          <BrainZenIcon name="database" size={23} />
          <span className="bz-nav-label">BrainZen</span>
        </button>

        <button
          type="button"
          className={`bz-nav-item${activeSection === 'shared-links' ? ' is-active' : ''}`}
          aria-current={activeSection === 'shared-links' ? 'page' : undefined}
          onClick={() => onNavigate('shared-links')}
        >
          <BrainZenIcon name="link" size={23} />
          <span className="bz-nav-label">Shared Links</span>
        </button>

        <button
          type="button"
          className={`bz-nav-item${activeSection === 'search-shared-links' ? ' is-active' : ''}`}
          aria-current={activeSection === 'search-shared-links' ? 'page' : undefined}
          onClick={() => onNavigate('search-shared-links')}
        >
          <BrainZenIcon name="search" size={23} />
          <span className="bz-nav-label">Search Shared Links</span>
        </button>

        <button
          type="button"
          className={`bz-nav-item${activeSection === 'reminders' ? ' is-active' : ''}`}
          aria-current={activeSection === 'reminders' ? 'page' : undefined}
          onClick={() => onNavigate('reminders')}
        >
          <BrainZenIcon name="bell" size={23} />
          <span className="bz-nav-label">Reminders</span>
          {missedReminderCount > 0 && (
            <span className="bz-nav-count" aria-label={`${missedReminderCount} missed reminders`}>
              {missedReminderCount > 99 ? '99+' : missedReminderCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="bz-nav-item is-unavailable"
          disabled
          title="Agents are planned for a future release."
          aria-label="Agents, coming soon"
        >
          <BrainZenIcon name="users" size={23} />
          <span className="bz-nav-label">Agents</span>
          <span className="bz-nav-badge">Soon</span>
        </button>
      </nav>

      <div className="bz-sidebar-divider" aria-hidden="true" />

      <footer className="bz-sidebar-profile">
        <div className="bz-profile-avatar">
          <UserButton />
        </div>
        <div className="bz-profile-copy">
          <p className="bz-profile-name" title={displayName}>
            {displayName}
          </p>
          <p className="bz-profile-email" title={email}>
            {email || 'Signed in to Yakja'}
          </p>
        </div>
      </footer>
    </aside>
  )
}
