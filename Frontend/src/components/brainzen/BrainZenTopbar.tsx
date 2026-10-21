import { useEffect, useRef, useState } from 'react'

import BrainZenIcon from './BrainZenIcon'
import type { BrainZenSection } from './BrainZenSidebar'

import {
  BRAINZEN_CONTENT_TYPE_OPTIONS,
  getContentTypeLabel,
  type BrainZenSortOrder,
} from './brainzenContentUtils'

type BrainZenTopbarProps = {
  section: BrainZenSection
  onSaveContent: () => void
  onShareBrain: () => void
  isCheckingBrainShare?: boolean

  selectedType: string
  onSelectedTypeChange: (type: string) => void

  selectedTags: string[]
  availableTags: string[]
  onSelectedTagsChange: (tags: string[]) => void

  sortOrder: BrainZenSortOrder
  onSortOrderChange: (order: BrainZenSortOrder) => void
  searchQuery: string
  onSearchQueryChange: (query: string) => void
}

type FilterMenu = 'type' | 'tags' | 'sort' | null

export default function BrainZenTopbar({
  section,
  onSaveContent,
  onShareBrain,
  isCheckingBrainShare = false,
  selectedType,
  onSelectedTypeChange,
  selectedTags,
  availableTags,
  onSelectedTagsChange,
  sortOrder,
  onSortOrderChange,
  searchQuery,
  onSearchQueryChange,
}: BrainZenTopbarProps) {
  const [openMenu, setOpenMenu] = useState<FilterMenu>(null)
  const filtersRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const activeMenu = section === 'brainzen' ? openMenu : null
  const filtersDisabled = section !== 'brainzen'
  // A serialized list keeps the existing topbar prop contract intact. "all"
  // represents an empty selection, which means no type restriction.
  const selectedTypes = selectedType === 'all'
    ? []
    : selectedType.split('|').filter(Boolean)

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if (
        section === 'brainzen' &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }

    document.addEventListener('keydown', handleSearchShortcut)
    return () => document.removeEventListener('keydown', handleSearchShortcut)
  }, [section])

  useEffect(() => {
    if (!activeMenu) {
      return
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        filtersRef.current &&
        event.target instanceof Node &&
        !filtersRef.current.contains(event.target)
      ) {
        setOpenMenu(null)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu(null)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeMenu])

  function toggleMenu(menu: Exclude<FilterMenu, null>) {
    setOpenMenu((current) => (current === menu ? null : menu))
  }

  function handleToggleType(type: string, checked: boolean) {
    const nextTypes = checked
      ? (selectedTypes.includes(type) ? selectedTypes : [...selectedTypes, type])
      : selectedTypes.filter((selected) => selected !== type)

    onSelectedTypeChange(nextTypes.length > 0 ? nextTypes.join('|') : 'all')
  }

  function handleToggleTag(tag: string, checked: boolean) {
    const normalizedTag = tag.toLocaleLowerCase()

    if (checked) {
      if (
        !selectedTags.some(
          (selected) => selected.toLocaleLowerCase() === normalizedTag,
        )
      ) {
        onSelectedTagsChange([...selectedTags, tag])
      }

      return
    }

    onSelectedTagsChange(
      selectedTags.filter(
        (selected) => selected.toLocaleLowerCase() !== normalizedTag,
      ),
    )
  }

  return (
    <header className="bz-topbar" aria-label="BrainZen toolbar">
      <div className={`bz-topbar-search${searchQuery.trim() ? ' is-searching' : ''}`}>
        <BrainZenIcon name="search" size={21} />

        <input
          ref={searchInputRef}
          type="text"
          placeholder="Search your content..."
          aria-label="Search your content"
          value={searchQuery}
          disabled={section !== 'brainzen'}
          onChange={(event) => onSearchQueryChange(event.target.value)}
        />

        {searchQuery && section === 'brainzen' && (
          <button
            className="bz-search-clear"
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onSearchQueryChange('')
              searchInputRef.current?.focus()
            }}
          >
            ×
          </button>
        )}

        <span className="bz-search-shortcut" aria-hidden="true">
          <kbd>Ctrl</kbd>
          <kbd>K</kbd>
        </span>
      </div>

      <div
        className="bz-topbar-filters"
        ref={filtersRef}
        aria-label="Library filters and sorting"
      >
        {/* Content type filter */}
        <div className="bz-filter-dropdown">
          <button
            type="button"
            className={`bz-toolbar-control ${selectedType !== 'all' ? 'is-selected' : ''
              }`}
            disabled={filtersDisabled}
            aria-expanded={activeMenu === 'type'}
            aria-haspopup="true"
            onClick={() => toggleMenu('type')}
          >
            <span>
              {selectedTypes.length === 0
                ? 'Type'
                : selectedTypes.length === 1
                  ? getContentTypeLabel(selectedTypes[0])
                  : `Type · ${selectedTypes.length}`}
            </span>

            <BrainZenIcon name="chevron-down" size={16} />
          </button>

          {activeMenu === 'type' && (
            <div
              className="bz-filter-menu bz-type-menu"
              aria-label="Filter by content type"
            >
              <div className="bz-filter-menu-heading">
                <span>Filter by type</span>
                <button
                  type="button"
                  className="bz-filter-clear"
                  disabled={selectedTypes.length === 0}
                  onClick={() => onSelectedTypeChange('all')}
                >
                  Clear
                </button>
              </div>
              <p className="bz-filter-empty">Select any combination of types. Clear the selection to show all types.</p>
              <div className="bz-tag-options">
                {BRAINZEN_CONTENT_TYPE_OPTIONS.map((option) => {
                  const checked = selectedTypes.includes(option.value)

                  return (
                    <label className="bz-tag-option" key={option.value}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => handleToggleType(option.value, event.target.checked)}
                      />
                      <span>{option.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Multi-select tag filter */}
        <div className="bz-filter-dropdown">
          <button
            type="button"
            className={`bz-toolbar-control ${selectedTags.length > 0 ? 'is-selected' : ''
              }`}
            disabled={filtersDisabled}
            aria-expanded={activeMenu === 'tags'}
            aria-haspopup="true"
            onClick={() => toggleMenu('tags')}
          >
            <span>
              {selectedTags.length > 0
                ? `Tags · ${selectedTags.length}`
                : 'Tags'}
            </span>

            <BrainZenIcon name="chevron-down" size={16} />
          </button>

          {activeMenu === 'tags' && (
            <div
              className="bz-filter-menu bz-tags-menu"
              aria-label="Filter by tags"
            >
              <div className="bz-filter-menu-heading">
                <span>Filter by tags</span>

                <button
                  type="button"
                  className="bz-filter-clear"
                  disabled={selectedTags.length === 0}
                  onClick={() => onSelectedTagsChange([])}
                >
                  Clear
                </button>
              </div>

              {availableTags.length === 0 ? (
                <p className="bz-filter-empty">
                  No tags in your library yet.
                </p>
              ) : (
                <div className="bz-tag-options">
                  {availableTags.map((tag) => {
                    const checked = selectedTags.some(
                      (selected) =>
                        selected.toLocaleLowerCase() ===
                        tag.toLocaleLowerCase(),
                    )

                    return (
                      <label className="bz-tag-option" key={tag}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) =>
                            handleToggleTag(tag, event.target.checked)
                          }
                        />

                        <span>{tag}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sorting */}
        <div className="bz-filter-dropdown">
          <button
            type="button"
            className="bz-toolbar-control bz-toolbar-sort"
            disabled={filtersDisabled}
            aria-expanded={activeMenu === 'sort'}
            aria-haspopup="true"
            onClick={() => toggleMenu('sort')}
          >
            <BrainZenIcon name="sort" size={19} />

            <span>
              {sortOrder === 'newest' ? 'Newest first' : 'Oldest first'}
            </span>

            <BrainZenIcon name="chevron-down" size={16} />
          </button>

          {activeMenu === 'sort' && (
            <div
              className="bz-filter-menu bz-sort-menu"
              aria-label="Sort saved content"
            >
              <button
                type="button"
                className={`bz-filter-option ${sortOrder === 'newest' ? 'is-selected' : ''
                  }`}
                aria-pressed={sortOrder === 'newest'}
                onClick={() => {
                  onSortOrderChange('newest')
                  setOpenMenu(null)
                }}
              >
                <span>Newest first</span>

                {sortOrder === 'newest' && (
                  <span className="bz-filter-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>

              <button
                type="button"
                className={`bz-filter-option ${sortOrder === 'oldest' ? 'is-selected' : ''
                  }`}
                aria-pressed={sortOrder === 'oldest'}
                onClick={() => {
                  onSortOrderChange('oldest')
                  setOpenMenu(null)
                }}
              >
                <span>Oldest first</span>

                {sortOrder === 'oldest' && (
                  <span className="bz-filter-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bz-topbar-actions">
        {section === 'brainzen' && (
          <button
            type="button"
            className="bz-share-brain-button"
            onClick={onShareBrain}
            disabled={isCheckingBrainShare}
            aria-label="Share your BrainZen library"
          >
            <BrainZenIcon name="link" size={19} />
            <span>{isCheckingBrainShare ? 'Checking…' : 'Share Brain'}</span>
          </button>
        )}
        <button
          type="button"
          className="bz-save-content-button"
          onClick={onSaveContent}
          aria-label={
            section === 'brainzen'
              ? 'Go to Save Content form'
              : 'Return to BrainZen and save content'
          }
        >
          <BrainZenIcon name="plus" size={21} />
          <span>Save Content</span>
        </button>
      </div>
    </header>
  )
}
