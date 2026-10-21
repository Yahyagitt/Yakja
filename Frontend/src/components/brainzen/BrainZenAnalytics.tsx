import { useMemo, type ReactNode } from 'react'

import '../../css/brainzen/BrainZenAnalytics.css'

type AnalyticsContent = {
  type?: string | null
}

type BrainZenAnalyticsProps = {
  content: ReadonlyArray<AnalyticsContent>
  isLoading: boolean
  error: string | null
}

type AnalyticsCategoryKey =
  | 'articles'
  | 'videos'
  | 'x'
  | 'instagram'
  | 'reddit'
  | 'other'

type AnalyticsIconName =
  | 'database'
  | 'article'
  | 'video'
  | 'x'
  | 'instagram'
  | 'reddit'
  | 'other'

type AnalyticsCategory = {
  key: AnalyticsCategoryKey
  label: string
  icon: AnalyticsIconName
}

type AnalyticsCounts = Record<AnalyticsCategoryKey, number>

const LEFT_CATEGORIES: AnalyticsCategory[] = [
  {
    key: 'articles',
    label: 'Articles',
    icon: 'article',
  },
  {
    key: 'videos',
    label: 'Videos',
    icon: 'video',
  },
  {
    key: 'x',
    label: 'X',
    icon: 'x',
  },
]

const RIGHT_CATEGORIES: AnalyticsCategory[] = [
  {
    key: 'instagram',
    label: 'Instagram',
    icon: 'instagram',
  },
  {
    key: 'reddit',
    label: 'Reddit',
    icon: 'reddit',
  },
  {
    key: 'other',
    label: 'Other',
    icon: 'other',
  },
]

const ICON_DRAWINGS: Record<AnalyticsIconName, ReactNode> = {
  database: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
      <path d="M4 18c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),

  article: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h8M8 9h2" />
    </>
  ),

  video: (
    <>
      <path d="M5 3.5h2.5L20 12 7.5 20.5H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
    </>
  ),

  x: (
    <path
      d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.4 5.4 22H2.3l7.3-8.4L1.9 2h6.4l4.4 6.5L18.9 2Zm-1.1 18h1.7L7.5 3.9H5.7L17.8 20Z"
      fill="currentColor"
      stroke="none"
    />
  ),

  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" />
    </>
  ),

  reddit: (
    <>
      <path d="m14.5 5.2 1-2.7 2.5.7" />
      <circle cx="19.2" cy="4.1" r="1.1" />
      <path d="M4.5 10.1c-1.2-1.1-2.8-.4-2.8 1.1 0 1.2.9 2.1 2.1 2.3M19.5 10.1c1.2-1.1 2.8-.4 2.8 1.1 0 1.2-.9 2.1-2.1 2.3" />
      <path d="M4.7 11.4a7.3 6.6 0 1 0 14.6 0 7.3 6.6 0 1 0-14.6 0Z" />
      <circle cx="9" cy="11" r=".7" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r=".7" fill="currentColor" stroke="none" />
      <path d="M9.1 14.2c1.6 1.2 4.2 1.2 5.8 0" />
    </>
  ),

  other: (
    <>
      <path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0" />
      <path d="m14 10.5 1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0" />
      <path d="m8.5 15 7-7" />
    </>
  ),
}

function AnalyticsIcon({
  name,
  size = 20,
}: {
  name: AnalyticsIconName
  size?: number
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_DRAWINGS[name]}
    </svg>
  )
}

/**
 * Each saved resource belongs to exactly one analytics category.
 *
 * Unknown or newly introduced types are safely included under "Other"
 * until we explicitly assign them to a dedicated category.
 */
function calculateCategoryCounts(
  content: ReadonlyArray<AnalyticsContent>,
): AnalyticsCounts {
  const counts: AnalyticsCounts = {
    articles: 0,
    videos: 0,
    x: 0,
    instagram: 0,
    reddit: 0,
    other: 0,
  }

  for (const item of content) {
    const type = (item.type ?? '').trim().toLowerCase()

    switch (type) {
      case 'article':
        counts.articles += 1
        break

      case 'video':
      case 'youtube':
        counts.videos += 1
        break

      case 'x':
      case 'tweet':
        // Count both the current X type and legacy Tweet entries together.
        counts.x += 1
        break

      case 'instagram':
        counts.instagram += 1
        break

      case 'reddit':
        counts.reddit += 1
        break

      default:
        // Images, audio, PDFs, Facebook, AI tools, news, and unclassified types stay in Other.
        counts.other += 1
        break
    }
  }

  return counts
}

function CategoryRow({
  category,
  count,
  maxCount,
}: {
  category: AnalyticsCategory
  count: number | null
  maxCount: number
}) {
  const numericCount = count ?? 0

  const fillPercentage =
    count !== null && maxCount > 0
      ? (numericCount / maxCount) * 100
      : 0

  return (
    <div className="bz-analytics-row">
      <AnalyticsIcon name={category.icon} />

      <div className="bz-analytics-label-group">
        <span className="bz-analytics-category-label">
          {category.label}
        </span>

        {category.key === 'other' && (
          <details className="bz-analytics-info">
            <summary
              aria-label="Explain which content types are included in Other"
              title="What is included in Other?"
            >
              i
            </summary>

            <span className="bz-analytics-tooltip" role="tooltip">
              Other includes Images, Audio, PDFs, Facebook, ChatGPT, Gemini,
              Perplexity, News, and other unclassified content types. X and Reddit
              have their own categories.
            </span>
          </details>
        )}
      </div>

      <div
        className="bz-analytics-track"
        aria-hidden="true"
      >
        <div
          className="bz-analytics-bar"
          style={{ width: `${fillPercentage}%` }}
        />
      </div>

      <span className="bz-analytics-count">
        {count === null ? '—' : count.toLocaleString()}
      </span>
    </div>
  )
}

export default function BrainZenAnalytics({
  content,
  isLoading,
  error,
}: BrainZenAnalyticsProps) {
  const counts = useMemo(
    () => calculateCategoryCounts(content),
    [content],
  )

  const hasReliableData = !isLoading && !error

  const maxCount = hasReliableData
    ? Math.max(...Object.values(counts))
    : 0

  const totalSaved = hasReliableData ? content.length : null

  return (
    <section
      className="bz-analytics"
      aria-labelledby="bz-analytics-heading"
    >
      <div className="bz-analytics-total">
        <div className="bz-analytics-total-icon">
          <AnalyticsIcon name="database" size={42} />
        </div>

        <div className="bz-analytics-total-copy">
          <p className="bz-analytics-total-label">
            Total Saved
          </p>

          <p
            className="bz-analytics-total-number"
            aria-live="polite"
          >
            {totalSaved === null
              ? '—'
              : totalSaved.toLocaleString()}
          </p>

          <p className="bz-analytics-total-caption">
            pieces of content
          </p>
        </div>
      </div>

      <div className="bz-analytics-distribution">
        <div className="bz-analytics-heading-row">
          <h2 id="bz-analytics-heading">
            Content by type
          </h2>

          {isLoading && (
            <span
              className="bz-analytics-status"
              role="status"
            >
              Loading…
            </span>
          )}

          {!isLoading && error && (
            <span
              className="bz-analytics-status bz-analytics-status-error"
              role="status"
            >
              Statistics unavailable
            </span>
          )}
        </div>

        <div className="bz-analytics-category-columns">
          <div className="bz-analytics-category-column">
            {LEFT_CATEGORIES.map((category) => (
              <CategoryRow
                key={category.key}
                category={category}
                count={
                  hasReliableData
                    ? counts[category.key]
                    : null
                }
                maxCount={maxCount}
              />
            ))}
          </div>

          <div className="bz-analytics-category-column">
            {RIGHT_CATEGORIES.map((category) => (
              <CategoryRow
                key={category.key}
                category={category}
                count={
                  hasReliableData
                    ? counts[category.key]
                    : null
                }
                maxCount={maxCount}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}