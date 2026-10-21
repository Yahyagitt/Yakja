import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type SubmitEvent } from 'react'

import {
  useAuth,
  useUser,
} from '@clerk/react'

import './App.css'
import './css/brainzen/BrainZenShell.css'
import './css/WorkspaceScrollContainer.css'
import './css/AppLoading.css'
import './css/brainzen/BrainZenLibrary.css'
import './css/brainzen/BrainZenSearch.css'
import LandingPage from './components/LandingPage'
import SignInPage from './components/SignInPage'
import SharedContentPage from './components/SharedContentPage'

import { generateEmbedding } from './utils/generateEmbeddings'
import { buildEmbeddingText } from './utils/buildEmbeddingText'

import type {
  CreateContentRequest,
  Content,
  UpdateContent,
  UpdateContentRequest,
} from './types/content.types'

import {
  ContentApiError,
  createContent,
  deleteContent,
  updateContent,
} from './api/content.api'
import { searchContent } from './api/search.api'
import type { SearchFilters, SearchResult, SearchMode } from './types/search.types'

import ReminderCenter from './components/ReminderCenter'
import { createReminder, REMINDERS_CHANGED_EVENT } from './api/reminder.api'
import { createBrainShare, createContentShare, deleteContentShare, listShares } from './api/share.api'
import type { ContentShareLink, SharedResource } from './api/share.api'
import ShareLinkConfirmation from '../src/components/ShareLinkConfirmation'
import BrainZenHero from './components/brainzen/BrainZenHero'
import BrainZenSidebar, { type BrainZenSection } from './components/brainzen/BrainZenSidebar'
import BrainZenTopbar from './components/brainzen/BrainZenTopbar'
import BrainZenAnalytics from './components/brainzen/BrainZenAnalytics'

import BrainZenLibrary from './components/brainzen/BrainZenLibrary'
import SharedLinksPage from './components/SharedLinksPage'
import SearchSharedLinksPage from '../src/components/SearchSharedLinksPage'

import {
  BRAINZEN_CONTENT_TYPE_OPTIONS,
  compareContentByDate,
  getContentTags,
} from './components/brainzen/brainzenContentUtils'

import type {
  BrainZenContentItem,
  BrainZenSortOrder,
  BrainZenViewMode,
} from './components/brainzen/brainzenContentUtils'


const API_URL = import.meta.env.VITE_API_URL

// Keep the last selected workspace section when the user reloads Yakja.
// Store only a known section value so malformed/stale localStorage values
// never lead to an empty workspace.
const WORKSPACE_SECTION_STORAGE_KEY = 'yakja:active-workspace-section'

function getInitialWorkspaceSection(): BrainZenSection {
  if (typeof window === 'undefined') return 'brainzen'

  try {
    const savedSection = window.localStorage.getItem(WORKSPACE_SECTION_STORAGE_KEY)
    if (
      savedSection === 'brainzen' ||
      savedSection === 'shared-links' ||
      savedSection === 'search-shared-links' ||
      savedSection === 'reminders'
    ) {
      return savedSection
    }
  } catch {
    // Storage can be disabled by browser privacy settings. The app remains usable.
  }

  return 'brainzen'
}

type SavedContentSummary = BrainZenContentItem

type ContentListResponse = {
  message: string
  content: SavedContentSummary[]
}

type SingleContentResponse = {
  message: string
  content: UpdateContent
}



type SignedOutPage = 'landing' | 'sign-in' | 'sign-up'


function getSignedOutPageFromLocation(): SignedOutPage {
  const view = new URLSearchParams(window.location.search).get('view')

  if (view === 'signin') return 'sign-in'
  if (view === 'signup') return 'sign-up'

  return 'landing'
}

function getShareReturnUrlFromLocation(): string | undefined {
  const returnTo = new URLSearchParams(window.location.search).get('returnTo')
  return returnTo && /^\/share\/[a-f0-9]{32}\/?$/i.test(returnTo)
    ? returnTo
    : undefined
}

function App() {
  const { isLoaded, isSignedIn } = useAuth()
  const [signedOutPage, setSignedOutPage] = useState<SignedOutPage>(
    getSignedOutPageFromLocation,
  )

  useEffect(() => {
    const syncPageWithLocation = () => {
      setSignedOutPage(getSignedOutPageFromLocation())
    }

    window.addEventListener('popstate', syncPageWithLocation)
    return () => window.removeEventListener('popstate', syncPageWithLocation)
  }, [])

  const navigateSignedOutPage = (nextPage: SignedOutPage) => {
    const nextUrl = new URL(window.location.href)

    if (nextPage === 'landing') {
      nextUrl.searchParams.delete('view')
      nextUrl.searchParams.delete('returnTo')
    } else {
      nextUrl.searchParams.set(
        'view',
        nextPage === 'sign-in' ? 'signin' : 'signup',
      )
    }

    // Clerk uses the URL hash for its own sign-in steps. Clear that hash
    // when changing between the public landing and sign-in pages.
    nextUrl.hash = ''
    window.history.pushState(
      {},
      '',
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
    )
    setSignedOutPage(nextPage)
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }

  if (!isLoaded) {
    return (
      <main className="yk-app-loading" role="status" aria-live="polite">
        <div className="yk-app-loading__ambient" aria-hidden="true" />
        <div className="yk-app-loading__content">
          <div className="yk-app-loading__emblem">
            <img
              src="/assets/landing/yakja-logo.png"
              alt=""
              aria-hidden="true"
              onError={(event) => { event.currentTarget.hidden = true }}
            />
          </div>
          <p className="yk-app-loading__eyebrow">YOUR KNOWLEDGE. ONE UNIVERSE.</p>
          <h1>Opening your universe<span>.</span></h1>
          <div className="yk-app-loading__progress" aria-hidden="true"><span /></div>
          <p className="yk-app-loading__status">Preparing your space</p>
        </div>
      </main>
    )
  }

  // Route all /share paths through the shared page so malformed IDs get a clear
  // invalid-link state instead of silently falling back to the regular workspace.
  const sharedRouteMatch = window.location.pathname.match(/^\/share(?:\/(.*))?$/i)
  if (sharedRouteMatch) {
    const rawShareId = (sharedRouteMatch[1] ?? '').replace(/\/+$/, '').toLowerCase()
    return <SharedContentPage shareId={rawShareId} />
  }

  if (!isSignedIn) {
    if (signedOutPage !== 'landing') {
      return (
        <SignInPage
          key={signedOutPage}
          mode={signedOutPage}
          redirectUrl={getShareReturnUrlFromLocation()}
          onBackToLanding={() => navigateSignedOutPage('landing')}
        />
      )
    }

    return (
      <LandingPage
        onRequestSignIn={() => navigateSignedOutPage('sign-in')}
      />
    )
  }

  return <BrainZenWorkspace />
}




function BrainZenWorkspace() {
  const { user } = useUser()
  const { getToken } = useAuth()

  const identityLabel =
    user?.username ??
    user?.firstName ??
    user?.primaryEmailAddress?.emailAddress ??
    'your account'
  const identityEmail = user?.primaryEmailAddress?.emailAddress ?? ''
  const [activeSection, setActiveSection] = useState<BrainZenSection>(getInitialWorkspaceSection)
  const [missedReminderCount, setMissedReminderCount] = useState(0)
  const [requestedContentDetailsId, setRequestedContentDetailsId] = useState<string | null>(null)

  // Persist navigation after every section change. This is intentionally scoped
  // to the authenticated workspace; public share/auth routes remain untouched.
  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_SECTION_STORAGE_KEY, activeSection)
    } catch {
      // Navigation continues to work if persistent storage is unavailable.
    }
  }, [activeSection])

  // The app uses nested scroll containers instead of document scrolling. Some
  // browsers can restore their previous scroll offsets across a reload, which
  // can clip the top of a restored section's hero. Start the workspace at the
  // top on mount; this does not change the saved active section.
  useLayoutEffect(() => {
    const main = document.querySelector<HTMLElement>('.bz-main')
    const sidebar = document.querySelector<HTMLElement>('.bz-sidebar')

    if (main && main.scrollTop !== 0) main.scrollTop = 0
    if (sidebar && sidebar.scrollTop !== 0) sidebar.scrollTop = 0
  }, [])
  const [selectedType, setSelectedType] = useState('all')

  const [selectedTags, setSelectedTags] = useState<string[]>([])

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searchMode, setSearchMode] = useState<SearchMode | null>(null)
  const [searchRetryNonce, setSearchRetryNonce] = useState(0)
  const searchRequestId = useRef(0)

  const [sortOrder, setSortOrder] =
    useState<BrainZenSortOrder>('newest')

  const [viewMode, setViewMode] =
    useState<BrainZenViewMode>('grid')

  function handleSaveContentNavigation() {
    setActiveSection('brainzen')
    // If the last opened form came from a shared resource and was cancelled,
    // do not accidentally carry that resource's values into a fresh library form.
    if (createModalOrigin === 'shared-resource') {
      setObj({ link: '', type: '', title: '', description: '', tags: [] })
      setCreateTagsInput('')
    }
    // For an interrupted library draft, preserve the literal tag text exactly as typed.
    setCreateModalOrigin('library')
    setError(null)
    setMessage(null)
    setIsCreateModalOpen(true)
  }

  function handleWorkspaceNavigation(section: BrainZenSection) {
    setActiveSection(section)

    document.querySelector<HTMLElement>('.bz-main')?.scrollTo({
      top: 0,
      left: 0,
      behavior: 'auto',
    })
  }


  // Open the existing BrainZen content-detail modal from a linked reminder.
  // The requested ID is transient; the user's selected workspace section remains
  // persisted by the existing navigation effect.
  function handleViewReminderContent(contentId: string) {
    if (!contentId) return
    setRequestedContentDetailsId(contentId)
    handleWorkspaceNavigation('brainzen')
  }

  const handleRequestedContentDetailsHandled = useCallback(() => {
    setRequestedContentDetailsId(null)
  }, [])


  const [obj, setObj] = useState<Content>({
    link: '',
    type: '',
    title: '',
    description: '',
    tags: [],
  })
  // Keep the user's literal tag text separate from the parsed tag array so editing punctuation
  // and moving the caret behave like a normal text input.
  const [createTagsInput, setCreateTagsInput] = useState('')
  const [createModalOrigin, setCreateModalOrigin] = useState<'library' | 'shared-resource'>('library')
  const [sharedResourceSaveResult, setSharedResourceSaveResult] = useState<{ link: string; type: string; title: string; sequence: number } | null>(null)
  const sharedResourceSaveSequence = useRef(0)
  const [revokedShareIds, setRevokedShareIds] = useState<string[]>([])

  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)


  const [savedContent, setSavedContent] = useState<SavedContentSummary[]>([])
  const [isLoadingContent, setIsLoadingContent] = useState(true)
  const [contentListError, setContentListError] = useState<string | null>(null)
  const availableTags = useMemo(() => {
    const uniqueTags = new Map<string, string>()

    // Include tags from the currently loaded library.
    for (const item of savedContent) {
      for (const tag of getContentTags(item)) {
        const normalizedTag = tag.toLocaleLowerCase()

        if (!uniqueTags.has(normalizedTag)) {
          uniqueTags.set(normalizedTag, tag)
        }
      }
    }

    // Retain selected tags if a refresh temporarily removes them.
    for (const tag of selectedTags) {
      const normalizedTag = tag.toLocaleLowerCase()

      if (!uniqueTags.has(normalizedTag)) {
        uniqueTags.set(normalizedTag, tag)
      }
    }

    return [...uniqueTags.values()].sort((left, right) =>
      left.localeCompare(right, undefined, {
        sensitivity: 'base',
      }),
    )
  }, [savedContent, selectedTags])

  const visibleSavedContent = useMemo(() => {
    const isSearchActive = searchQuery.trim().length > 0
    const sourceContent = isSearchActive ? searchResults : savedContent

    const filtered = sourceContent.filter((item) => {
      const normalizedType = item.type.trim().toLowerCase()

      // Selected content types use OR matching; "all" disables this filter.
      // Keep this client-side check for multi-select because the current search API
      // accepts one type value, not an array of types.
      const selectedTypes = selectedType === 'all'
        ? []
        : selectedType.split('|').filter(Boolean)

      if (selectedTypes.length > 0 && !selectedTypes.includes(normalizedType)) {
        return false
      }

      // Multiple selected tags use OR matching.
      if (selectedTags.length > 0) {
        const itemTags = getContentTags(item).map((tag) =>
          tag.toLocaleLowerCase(),
        )

        const hasMatchingTag = selectedTags.some((selectedTag) =>
          itemTags.includes(selectedTag.toLocaleLowerCase()),
        )

        if (!hasMatchingTag) {
          return false
        }
      }

      return true
    })

    // Preserve backend relevance order while searching. Only the regular
    // library is sorted by the selected chronological order.
    if (isSearchActive) {
      return filtered
    }

    return filtered.sort((left, right) =>
      compareContentByDate(left, right, sortOrder),
    )
  }, [savedContent, searchQuery, searchResults, selectedType, selectedTags, sortOrder])

  const hasActiveContentFilters =
    searchQuery.trim().length > 0 ||
    selectedType !== 'all' ||
    selectedTags.length > 0


  const [editingContent, setEditingContent] = useState<UpdateContent | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const [editObj, setEditObj] = useState<Content>({
    link: '',
    type: '',
    title: '',
    description: '',
    tags: [],
  })
  const [editTagInput, setEditTagInput] = useState('')

  const [isLoadingEdit, setIsLoadingEdit] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [updateMessage, setUpdateMessage] = useState<string | null>(null)

  const [isShareBrainConfirmOpen, setIsShareBrainConfirmOpen] = useState(false)
  const [brainShareCheckError, setBrainShareCheckError] = useState<string | null>(null)
  const [brainShareLink, setBrainShareLink] = useState<ContentShareLink | null>(null)
  const [brainShareError, setBrainShareError] = useState<string | null>(null)
  const [isCheckingBrainShare, setIsCheckingBrainShare] = useState(false)
  const [isCreatingBrainShare, setIsCreatingBrainShare] = useState(false)
  const [isCopyingBrainShare, setIsCopyingBrainShare] = useState(false)
  const [brainShareCopied, setBrainShareCopied] = useState(false)
  const [isBrainShareDeleteConfirmOpen, setIsBrainShareDeleteConfirmOpen] = useState(false)
  const [isDeletingBrainShare, setIsDeletingBrainShare] = useState(false)




  const loadSavedContent = useCallback(
    async (providedToken?: string) => {
      try {
        // Always cross an async boundary before updating loading state.
        const token = await (
          providedToken
            ? Promise.resolve(providedToken)
            : getToken()
        )

        setIsLoadingContent(true)
        setContentListError(null)

        if (!token) {
          throw new Error(
            'Your session could not be verified. Please sign in again.',
          )
        }

        const response = await fetch(
          `${API_URL}/api/v1/get-content`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        )

        const data: ContentListResponse = await response.json()

        if (!response.ok) {
          throw new Error(data.message ?? 'Failed to load saved content')
        }

        setSavedContent(data.content)
      } catch (caughtError: unknown) {
        setContentListError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Failed to load saved content',
        )
      } finally {
        setIsLoadingContent(false)
      }
    },
    [getToken, setIsLoadingContent, setContentListError, setSavedContent],
  )




  // Load saved resources when the workspace mounts.
  // Load saved resources when the workspace mounts.
  // Defer the initial request so its state updates do not run
  // synchronously inside the effect.
  useEffect(() => {
    const initialLoadTimeout = window.setTimeout(() => {
      void loadSavedContent()
    }, 0)

    return () => {
      window.clearTimeout(initialLoadTimeout)
    }
  }, [loadSavedContent])


  // Debounce search requests and discard responses belonging to older queries.
  useEffect(() => {
    if (activeSection !== 'brainzen') return

    const normalizedQuery = searchQuery.trim()

    if (!normalizedQuery) {
      const clearTimeoutId = window.setTimeout(() => {
        setSearchResults([])
        setSearchError(null)
        setSearchMode(null)
        setIsSearching(false)
      }, 0)

      return () => window.clearTimeout(clearTimeoutId)
    }

    const requestId = ++searchRequestId.current
    const debounceTimeoutId = window.setTimeout(() => {
      void (async () => {
        setIsSearching(true)
        setSearchError(null)

        try {
          const token = await getToken()

          if (!token) {
            throw new Error('Your session could not be verified. Please sign in again.')
          }

          const filters: SearchFilters = {}
          const selectedTypes = selectedType === 'all'
            ? []
            : selectedType.split('|').filter(Boolean)

          // The existing backend contract supports one type value. Preserve its
          // server-side prefilter for a single selection; multi-select is applied
          // to the returned results by visibleSavedContent above.
          if (selectedTypes.length === 1) filters.type = selectedTypes[0]
          if (selectedTags.length > 0) filters.tags = selectedTags

          const response = await searchContent(
            normalizedQuery,
            token,
            Object.keys(filters).length > 0 ? filters : undefined,
            50,
          )

          if (requestId !== searchRequestId.current) return
          setSearchResults(response.results)
          setSearchMode(response.searchMode ?? null)
        } catch (caughtError: unknown) {
          if (requestId !== searchRequestId.current) return
          setSearchResults([])
          setSearchMode(null)
          setSearchError(
            caughtError instanceof Error ? caughtError.message : 'Search failed',
          )
        } finally {
          if (requestId === searchRequestId.current) setIsSearching(false)
        }
      })()
    }, 400)

    return () => {
      window.clearTimeout(debounceTimeoutId)
      if (searchRequestId.current === requestId) searchRequestId.current += 1
    }
  }, [activeSection, searchQuery, selectedType, selectedTags, getToken, searchRetryNonce])




  async function handleCreateContent(
    event: SubmitEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setIsGenerating(true)
    setError(null)
    setMessage(null)

    try {
      const tagSeen = new Set<string>()
      const finalTags = createTagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => {
          if (!tag) return false
          const key = tag.toLocaleLowerCase()
          if (tagSeen.has(key)) return false
          tagSeen.add(key)
          return true
        })
      const contentDraft: Content = { ...obj, tags: finalTags }

      // Generate embeddings from the final, user-edited values in the save form.
      const semanticText = buildEmbeddingText(contentDraft)
      const result = await generateEmbedding(semanticText)

      const payload: CreateContentRequest = {
        link: contentDraft.link,
        type: contentDraft.type,
        title: contentDraft.title,
        description: contentDraft.description,
        tags: contentDraft.tags,
        embedding: result,
      }

      // Retrieve the Clerk session token before calling the backend.
      const token = await getToken()

      if (!token) {
        throw new Error(
          'Your session could not be verified. Please sign in again.',
        )
      }

      const data = await createContent(payload, token)

      setMessage(data.message)
      setUpdateError(null)
      setUpdateMessage(data.message)
      if (createModalOrigin === 'shared-resource') {
        sharedResourceSaveSequence.current += 1
        setSharedResourceSaveResult({
          link: contentDraft.link,
          type: contentDraft.type,
          title: contentDraft.title.trim() || 'Untitled resource',
          sequence: sharedResourceSaveSequence.current,
        })
      }
      setIsCreateModalOpen(false)
      setCreateModalOrigin('library')
      setObj({ link: '', type: '', title: '', description: '', tags: [] })
      setCreateTagsInput('')

      // Refresh the saved list after successful creation.
      await loadSavedContent(token)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Failed to create content',
      )
    } finally {
      setIsGenerating(false)
    }
  }


  function hasSemanticChanges(
    original: UpdateContent,
    edited: {
      title: string
      description?: string
      tags: string[]
    },
  ): boolean {
    const titleChanged =
      edited.title.trim().toLowerCase() !==
      original.title.trim().toLowerCase()

    const descriptionChanged =
      (edited.description ?? '').trim() !==
      (original.description ?? '').trim()

    const tagsChanged =
      JSON.stringify(
        edited.tags
          .map((tag) => tag.trim().toLowerCase())
          .sort(),
      ) !==
      JSON.stringify(
        original.tags
          .map((tag) => tag.trim().toLowerCase())
          .sort(),
      )

    return titleChanged || descriptionChanged || tagsChanged
  }


  function buildUpdatePayload(
    original: UpdateContent,
    edited: Content,
    generatedEmbedding?: number[],
  ): UpdateContentRequest {
    const payload: UpdateContentRequest = {
      version: original.version,
    }

    if (edited.link !== original.link) {
      payload.link = edited.link
    }

    if (edited.type !== original.type) {
      payload.type = edited.type
    }

    if (
      edited.title.trim().toLowerCase() !==
      original.title.trim().toLowerCase()
    ) {
      payload.title = edited.title
    }

    if (
      (edited.description ?? '').trim() !==
      (original.description ?? '').trim()
    ) {
      payload.description = edited.description
    }

    const tagsChanged =
      JSON.stringify(
        edited.tags
          .map((tag) => tag.trim().toLowerCase())
          .sort(),
      ) !==
      JSON.stringify(
        original.tags
          .map((tag) => tag.trim().toLowerCase())
          .sort(),
      )

    if (tagsChanged) {
      payload.tags = edited.tags
    }

    const semanticChanged = hasSemanticChanges(original, {
      title: edited.title,
      description: edited.description,
      tags: edited.tags,
    })

    if (semanticChanged) {
      if (generatedEmbedding === undefined) {
        throw new Error(
          'Embedding is required when semantic content changes',
        )
      }

      payload.embedding = generatedEmbedding
    }

    return payload
  }



  async function handleStartEditing(item: SavedContentSummary) {
    setIsLoadingEdit(true)
    setEditingContent(null)
    setEditTagInput('')
    setUpdateError(null)
    setUpdateMessage(null)

    try {
      const token = await getToken()

      if (!token) {
        throw new Error(
          'Your session could not be verified. Please sign in again.',
        )
      }

      const response = await fetch(
        `${API_URL}/api/v1/content/${item._id}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      const data: SingleContentResponse = await response.json()

      if (!response.ok) {
        throw new Error(data.message ?? 'Failed to load content for editing')
      }

      const original = data.content

      setEditingContent(original)

      setEditObj({
        link: original.link,
        type: original.type,
        title: original.title,
        description: original.description ?? '',
        tags: original.tags,
      })
    } catch (caughtError: unknown) {
      setUpdateError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Failed to load content for editing',
      )
    } finally {
      setIsLoadingEdit(false)
    }
  }



  async function handleUpdateContent(
    event: SubmitEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!editingContent) {
      setUpdateError('Select a resource to edit first.')
      return
    }

    setIsUpdating(true)
    setUpdateError(null)
    setUpdateMessage(null)

    try {
      const token = await getToken()

      if (!token) {
        throw new Error(
          'Your session could not be verified. Please sign in again.',
        )
      }

      // Generate a new embedding only if semantic content changed.
      let generatedEmbedding: number[] | undefined

      const semanticChanged = hasSemanticChanges(editingContent, {
        title: editObj.title,
        description: editObj.description,
        tags: editObj.tags,
      })

      if (semanticChanged) {
        const semanticText = buildEmbeddingText(editObj)
        generatedEmbedding = await generateEmbedding(semanticText)
      }

      const payload = buildUpdatePayload(
        editingContent,
        editObj,
        generatedEmbedding,
      )

      const data = await updateContent(
        editingContent._id,
        payload,
        token,
      )

      setUpdateMessage(data.message)
      setEditingContent(null)

      await loadSavedContent(token)
    } catch (caughtError: unknown) {
      if (
        caughtError instanceof ContentApiError &&
        caughtError.status === 409
      ) {
        setUpdateError(
          'This resource was changed by another request. Reload it before trying again.',
        )
      } else {
        setUpdateError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Failed to update content',
        )
      }
    } finally {
      setIsUpdating(false)
    }
  }


  async function handleDeleteSavedContent(item: SavedContentSummary) {
    setUpdateError(null)
    setUpdateMessage(null)
    try {
      const token = await getToken()
      if (!token) {
        throw new Error('Your session could not be verified. Please sign in again.')
      }

      const result = await deleteContent(item._id, token)
      if (editingContent?._id === item._id) {
        setEditingContent(null)
      }
      setUpdateMessage(result.message)
      await loadSavedContent(token)
    } catch (caughtError: unknown) {
      const errorMessage = caughtError instanceof Error ? caughtError.message : 'Failed to delete content'
      setUpdateError(errorMessage)
      throw new Error(errorMessage, { cause: caughtError })
    }
  }

  async function handleSetContentReminder(
    item: SavedContentSummary | null,
    reminderAt: string,
    note: string,
    title: string,
    idempotencyKey: string,
  ) {
    const parsedReminderAt = new Date(reminderAt)
    if (Number.isNaN(parsedReminderAt.getTime()) || parsedReminderAt.getTime() <= Date.now()) {
      throw new Error('Choose a date and time in the future.')
    }

    const token = await getToken()
    if (!token) {
      throw new Error('Your session could not be verified. Please sign in again.')
    }

    const payload = {
      title: title.trim() || (item ? `Review: ${item.title.trim() || 'Saved resource'}` : 'Yakja reminder'),
      ...(note.trim() ? { note: note.trim() } : {}),
      reminderAt: parsedReminderAt.toISOString(),
      ...(item ? { contentId: item._id } : {}),
    }

    // A retry of the same BrainZen form intent reuses its request key. New forms get new keys.
    const result = await createReminder(payload, token, idempotencyKey)
    setUpdateError(null)
    setUpdateMessage(result.message)
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT))
  }

  function buildShareUrl(shareId: string): string {
    return `${window.location.origin}/share/${encodeURIComponent(shareId)}`
  }

  function handleShareRevoked(shareId: string) {
    setRevokedShareIds((current) => current.includes(shareId) ? current : [...current, shareId])
  }

  async function handleFindExistingContentShare(item: SavedContentSummary): Promise<ContentShareLink | null> {
    const token = await getToken()
    if (!token) throw new Error('Your session could not be verified. Please sign in again.')
    const records = await listShares('content', token)
    const existing = records.find((record) => record.shareType === 'content' && record.contentId === item._id)
    return existing ? { shareId: existing.shareId, url: buildShareUrl(existing.shareId) } : null
  }

  async function handleShareSavedContent(item: SavedContentSummary) {
    const token = await getToken()
    if (!token) throw new Error('Your session could not be verified. Please sign in again.')
    // This is called only after the user confirms. The backend returns the existing
    // share ID when one already exists, so retries do not create duplicate links.
    const result = await createContentShare(item._id, token)
    setUpdateError(null)
    return result
  }

  async function handleRequestShareBrain() {
    setBrainShareCopied(false)
    setIsCheckingBrainShare(true)
    setBrainShareError(null)
    setBrainShareCheckError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Your session could not be verified. Please sign in again.')
      const records = await listShares('brain', token)
      const existing = records.find((record) => record.shareType === 'brain')
      if (existing) {
        setBrainShareLink({ shareId: existing.shareId, url: buildShareUrl(existing.shareId) })
        return
      }
      setIsShareBrainConfirmOpen(true)
    } catch (caughtError) {
      // Even if listing is temporarily unavailable, the create endpoint is
      // idempotent. We still ask explicitly before asking it to reuse/create a link.
      setBrainShareCheckError(caughtError instanceof Error ? caughtError.message : 'Could not check for an existing Shared Brain link.')
      setIsShareBrainConfirmOpen(true)
    } finally {
      setIsCheckingBrainShare(false)
    }
  }

  async function handleConfirmShareBrain() {
    if (isCreatingBrainShare) return
    setIsCreatingBrainShare(true)
    setBrainShareError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Your session could not be verified. Please sign in again.')
      const link = await createBrainShare(token)
      setBrainShareLink(link)
      setIsShareBrainConfirmOpen(false)
      setBrainShareCheckError(null)
    } catch (caughtError) {
      setBrainShareError(caughtError instanceof Error ? caughtError.message : 'Could not create a Shared Brain link.')
    } finally {
      setIsCreatingBrainShare(false)
    }
  }

  async function handleCopyBrainShare() {
    if (!brainShareLink || isCopyingBrainShare) return
    setIsCopyingBrainShare(true)
    setBrainShareCopied(false)
    setBrainShareError(null)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.')
      await navigator.clipboard.writeText(brainShareLink.url)
      setBrainShareCopied(true)
    } catch (caughtError) {
      setBrainShareError(caughtError instanceof Error ? caughtError.message : 'Could not copy the Shared Brain link.')
    } finally {
      setIsCopyingBrainShare(false)
    }
  }

  async function handleConfirmDeleteBrainShare() {
    if (!brainShareLink || isDeletingBrainShare) return
    setIsDeletingBrainShare(true)
    setBrainShareError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Your session could not be verified. Please sign in again.')
      await deleteContentShare(brainShareLink.shareId, token)
      handleShareRevoked(brainShareLink.shareId)
      setBrainShareLink(null)
      setIsBrainShareDeleteConfirmOpen(false)
      setUpdateMessage('Shared Brain link deleted. Your content remains in BrainZen.')
    } catch (caughtError) {
      setBrainShareError(caughtError instanceof Error ? caughtError.message : 'Could not delete the Shared Brain link.')
    } finally {
      setIsDeletingBrainShare(false)
    }
  }

  async function handleDeleteContentShare(shareId: string) {
    const token = await getToken()
    if (!token) throw new Error('Your session could not be verified. Please sign in again.')
    await deleteContentShare(shareId, token)
    handleShareRevoked(shareId)
    setUpdateMessage('Share link deleted. Your content remains in BrainZen.')
  }

  function handleSaveSharedResource(resource: SharedResource): void {
    const tags = getContentTags(resource)
    setCreateModalOrigin('shared-resource')
    setObj({
      link: resource.link,
      type: resource.type,
      title: resource.title.trim() || 'Untitled resource',
      description: resource.description ?? '',
      tags,
    })
    setCreateTagsInput(tags.join(', '))
    setError(null)
    setMessage(null)
    setIsCreateModalOpen(true)
  }

  function handleCancelEditing() {
    setEditingContent(null)
    setUpdateError(null)
    setUpdateMessage(null)
  }


  return (
    <div className="bz-app-shell">
      <BrainZenSidebar
        activeSection={activeSection}
        displayName={identityLabel}
        email={identityEmail}
        missedReminderCount={missedReminderCount}
        onNavigate={handleWorkspaceNavigation}
      />

      <div className="bz-app-main">
        {activeSection === 'brainzen' && (
          <BrainZenTopbar
            section={activeSection}
            onSaveContent={handleSaveContentNavigation}
            onShareBrain={() => { void handleRequestShareBrain() }}
            isCheckingBrainShare={isCheckingBrainShare}
            selectedType={selectedType}
            onSelectedTypeChange={setSelectedType}
            selectedTags={selectedTags}
            availableTags={availableTags}
            onSelectedTagsChange={setSelectedTags}
            sortOrder={sortOrder}
            onSortOrderChange={setSortOrder}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
          />
        )}

        <main className="bz-main">
          {activeSection === 'brainzen' ? (
            <>
              <BrainZenHero />

              <BrainZenAnalytics
                content={savedContent}
                isLoading={isLoadingContent}
                error={contentListError}
              />

              <div className="workspace-main bz-legacy-workspace">
                <BrainZenLibrary
                  content={visibleSavedContent}
                  allContent={savedContent}
                  totalContentCount={savedContent.length}
                  isLoading={isLoadingContent}
                  isSearching={isSearching}
                  searchQuery={searchQuery}
                  searchMode={searchMode}
                  error={searchQuery.trim() ? searchError : contentListError}
                  editError={updateError}
                  editMessage={updateMessage}
                  actionsDisabled={isLoadingEdit || isUpdating}
                  hasActiveFilters={hasActiveContentFilters}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  onClearFilters={() => {
                    setSelectedType('all')
                    setSelectedTags([])
                    setSearchQuery('')
                  }}
                  onSaveContent={handleSaveContentNavigation}
                  onRetry={() => {
                    if (searchQuery.trim()) {
                      setSearchRetryNonce((current) => current + 1)
                    } else {
                      void loadSavedContent()
                    }
                  }}
                  onEdit={(item) => {
                    void handleStartEditing(item)
                  }}
                  onDelete={handleDeleteSavedContent}
                  onSetReminder={handleSetContentReminder}
                  onShare={handleShareSavedContent}
                  onFindExistingShare={handleFindExistingContentShare}
                  onDeleteShare={handleDeleteContentShare}
                  modalContentId={editingContent?._id ?? null}
                  requestedDetailsContentId={requestedContentDetailsId}
                  onRequestedDetailsHandled={handleRequestedContentDetailsHandled}
                />

                {/* UPDATE RESOURCE MODAL — mirrors the supplied Yakja design reference. */}
                {editingContent && (
                  <div className="bz-reminder-modal-backdrop yk-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isUpdating) handleCancelEditing() }}>
                    <section className="yk-update-modal" role="dialog" aria-modal="true" aria-labelledby="yk-update-title">
                      <header className="yk-update-header">
                        <div>
                          <p className="yk-modal-kicker">EDIT CONTENT</p>
                          <h2 id="yk-update-title">Update Content</h2>
                          <p className="yk-modal-intro">Make changes to your saved content. Keep it organized and easy to find later.</p>
                        </div>
                        <button type="button" className="yk-modal-close" aria-label="Close update content" disabled={isUpdating} onClick={handleCancelEditing}>×</button>
                      </header>

                      <form className="yk-update-form" onSubmit={handleUpdateContent}>
                        <div className="yk-update-field">
                          <label htmlFor="edit-content-link">Original URL <span>*</span></label>
                          <p>Paste the link you want to keep.</p>
                          <div className="yk-input-with-icon">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></svg>
                            <input id="edit-content-link" type="url" value={editObj.link} required onChange={(event) => setEditObj((previous) => ({ ...previous, link: event.target.value }))} />
                          </div>
                        </div>

                        <div className="yk-update-field">
                          <label htmlFor="edit-content-type">Content type <span>*</span></label>
                          <p>Choose a type so you can filter it later.</p>
                          <div className="yk-input-with-icon yk-select-with-icon">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6" /></svg>
                            <select id="edit-content-type" value={editObj.type} required onChange={(event) => setEditObj((previous) => ({ ...previous, type: event.target.value }))}>
                              <option value="">Choose a type</option>
                              {BRAINZEN_CONTENT_TYPE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                            </select>
                          </div>
                        </div>

                        <div className="yk-update-field">
                          <label htmlFor="edit-content-title">Title <span>*</span></label>
                          <p>Give it a name you’ll recognize later.</p>
                          <div className="yk-input-with-icon">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5V3h16v2M12 3v18M8 21h8" /></svg>
                            <input id="edit-content-title" type="text" value={editObj.title} required onChange={(event) => setEditObj((previous) => ({ ...previous, title: event.target.value }))} />
                          </div>
                        </div>

                        <div className="yk-update-field">
                          <label htmlFor="edit-content-description">Description <span className="yk-optional">· Optional</span></label>
                          <p>Add context to help you remember why it matters.</p>
                          <div className="yk-input-with-icon yk-textarea-with-icon">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" /></svg>
                            <textarea id="edit-content-description" rows={3} value={editObj.description ?? ''} onChange={(event) => setEditObj((previous) => ({ ...previous, description: event.target.value }))} />
                          </div>
                        </div>

                        <div className="yk-update-field">
                          <label htmlFor="edit-content-tags-input">Tags <span className="yk-optional">· Optional</span></label>
                          <p>Tags help you filter and search your saved content.</p>
                          <div className="yk-tag-entry">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20.6 13.4-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1" /></svg>
                            <input id="edit-content-tags-input" type="text" value={editTagInput} placeholder="Type a tag and press Enter" onChange={(event) => setEditTagInput(event.target.value)} onKeyDown={(event) => {
                              if (event.key !== 'Enter') return
                              event.preventDefault()
                              const nextTag = editTagInput.trim().replace(/^#+/, '')
                              if (!nextTag) return
                              if (!editObj.tags.some((tag) => tag.toLocaleLowerCase() === nextTag.toLocaleLowerCase())) {
                                setEditObj((previous) => ({ ...previous, tags: [...previous.tags, nextTag] }))
                              }
                              setEditTagInput('')
                            }} />
                          </div>
                          {editObj.tags.length > 0 && <div className="yk-edit-tag-list" aria-label="Selected tags">
                            {editObj.tags.map((tag) => <span className="yk-edit-tag" key={tag.toLocaleLowerCase()}>{tag}<button type="button" aria-label={`Remove tag ${tag}`} disabled={isUpdating} onClick={() => setEditObj((previous) => ({ ...previous, tags: previous.tags.filter((current) => current.toLocaleLowerCase() !== tag.toLocaleLowerCase()) }))}>×</button></span>)}
                            <button type="button" className="yk-add-tag-button" aria-label="Focus tag input" onClick={() => document.getElementById('edit-content-tags-input')?.focus()}>+</button>
                          </div>}
                        </div>

                        {updateError && <p className="yk-modal-error" role="alert">{updateError}</p>}

                        <footer className="yk-update-footer">
                          <div className="yk-update-actions">
                            <button className="yk-primary-action" type="submit" disabled={isUpdating}>
                              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h12l4 4v14H3V3h2ZM7 3v6h10V3M7 21v-7h10v7" /></svg>
                              {isUpdating ? 'Saving changes…' : 'Save Changes'}
                            </button>
                            <button className="yk-secondary-action" type="button" disabled={isUpdating} onClick={handleCancelEditing}>Cancel</button>
                          </div>
                          <div className="yk-embedding-note">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.3-2l1.4-1.1-2-3.4-1.7.7a7 7 0 0 0-3.4-2L12.7 2h-4l-.3 2.2a7 7 0 0 0-3.1 2l-1.8-.7-2 3.4L3 10a7 7 0 0 0 0 4l-1.5 1.1 2 3.4 1.8-.7a7 7 0 0 0 3.1 2l.3 2.2h4l.3-2.2a7 7 0 0 0 3.4-2l1.7.7 2-3.4L18.7 14a7 7 0 0 0 .3-2Z" transform="translate(2 0) scale(.83)" /></svg>
                            <span>Searchable details may trigger automatic embedding update.</span>
                          </div>
                        </footer>
                      </form>
                    </section>
                  </div>
                )}
              </div>
            </>
          ) : null}

          {/* Save modal is shared by BrainZen and Search Shared Links. Its structure and visual classes mirror Update Content. */}
          {isCreateModalOpen && (
            <div className="bz-reminder-modal-backdrop yk-modal-backdrop yk-create-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isGenerating) setIsCreateModalOpen(false) }}>
              <section className="yk-update-modal yk-create-modal" role="dialog" aria-modal="true" aria-labelledby="yk-create-content-title">
                <header className="yk-update-header">
                  <div>
                    <p className="yk-modal-kicker">ADD TO YOUR LIBRARY</p>
                    <h2 id="yk-create-content-title">Save a resource</h2>
                    <p className="yk-modal-intro">Keep this resource in your BrainZen library, organized and easy to find later.</p>
                  </div>
                  <button type="button" className="yk-modal-close" aria-label="Close save content" disabled={isGenerating} onClick={() => setIsCreateModalOpen(false)}>×</button>
                </header>

                <form className="yk-update-form" onSubmit={handleCreateContent}>
                  <div className="yk-update-field">
                    <label htmlFor="content-link">Resource URL <span>*</span></label>
                    <p>Paste the link you want to keep.</p>
                    <div className="yk-input-with-icon">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></svg>
                      <input
                        id="content-link"
                        type="url"
                        placeholder="https://example.com/article"
                        value={obj.link}
                        required
                        disabled={isGenerating}
                        onChange={(event) => setObj((previous) => ({ ...previous, link: event.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="yk-update-field">
                    <label htmlFor="content-type">Content type <span>*</span></label>
                    <p>Choose a type so you can filter it later.</p>
                    <div className="yk-input-with-icon yk-select-with-icon">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6" /></svg>
                      <select
                        id="content-type"
                        value={obj.type}
                        required
                        disabled={isGenerating}
                        onChange={(event) => setObj((previous) => ({ ...previous, type: event.target.value }))}
                      >
                        <option value="">Choose a type</option>
                        {BRAINZEN_CONTENT_TYPE_OPTIONS.map(({ value, label }) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="yk-update-field">
                    <label htmlFor="content-title">Title <span>*</span></label>
                    <p>Give it a name you’ll recognize later.</p>
                    <div className="yk-input-with-icon">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5V3h16v2M12 3v18M8 21h8" /></svg>
                      <input
                        id="content-title"
                        type="text"
                        placeholder="Give this resource a name"
                        value={obj.title}
                        required
                        disabled={isGenerating}
                        onChange={(event) => setObj((previous) => ({ ...previous, title: event.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="yk-update-field">
                    <label htmlFor="content-description">Description <span className="yk-optional">· Optional</span></label>
                    <p>Add context to help you remember why it matters.</p>
                    <div className="yk-input-with-icon yk-textarea-with-icon">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" /></svg>
                      <textarea
                        id="content-description"
                        rows={3}
                        placeholder="What is useful about this resource?"
                        value={obj.description ?? ''}
                        disabled={isGenerating}
                        onChange={(event) => setObj((previous) => ({ ...previous, description: event.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="yk-update-field">
                    <label htmlFor="content-tags">Tags <span className="yk-optional">· Optional</span></label>
                    <p>Tags help you filter and search your saved content. Separate tags with commas.</p>
                    <div className="yk-input-with-icon yk-create-tags-input">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20.6 13.4-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1" /></svg>
                      <input
                        id="content-tags"
                        type="text"
                        placeholder="AI, research, learning"
                        value={createTagsInput}
                        disabled={isGenerating}
                        onChange={(event) => setCreateTagsInput(event.target.value)}
                      />
                    </div>
                  </div>

                  {error && <p className="yk-modal-error" role="alert">{error}</p>}
                  {message && <p className="yk-share-feedback is-success" role="status">{message}</p>}

                  <footer className="yk-update-footer yk-create-footer">
                    <div className="yk-update-actions">
                      <button className="yk-primary-action yk-create-submit" type="submit" disabled={isGenerating} aria-busy={isGenerating}>
                        {isGenerating && <span className="yk-save-button-spinner" aria-hidden="true" />}
                        Save Resource
                      </button>
                      <button className="yk-secondary-action" type="button" disabled={isGenerating} onClick={() => { setIsCreateModalOpen(false); setError(null); setMessage(null) }}>Cancel</button>
                    </div>
                    <div className="yk-embedding-note">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.3-2l1.4-1.1-2-3.4-1.7.7a7 7 0 0 0-3.4-2L12.7 2h-4l-.3 2.2a7 7 0 0 0-3.1 2l-1.8-.7-2 3.4L3 10a7 7 0 0 0 0 4l-1.5 1.1 2 3.4 1.8-.7a7 7 0 0 0 3.1 2l.3 2.2h4l.3-2.2a7 7 0 0 0 3.4-2l1.7.7 2-3.4L18.7 14a7 7 0 0 0 .3-2Z" transform="translate(2 0) scale(.83)" /></svg>
                      <span>Your searchable details are embedded when you save.</span>
                    </div>
                  </footer>
                </form>
              </section>
            </div>
          )}

          {/* Keep reminders mounted while hidden so their existing polling and notification effects remain active. */}
          <div
            className="workspace-main bz-legacy-workspace bz-reminders-workspace"
            hidden={activeSection !== 'reminders'}
            aria-hidden={activeSection !== 'reminders'}
          >
            <ReminderCenter
              allContent={savedContent}
              onMissedCountChange={setMissedReminderCount}
              onViewContent={handleViewReminderContent}
            />
          </div>

          <SharedLinksPage
            isActive={activeSection === 'shared-links'}
            hidden={activeSection !== 'shared-links'}
            onShareRevoked={handleShareRevoked}
          />

          <SearchSharedLinksPage
            hidden={activeSection !== 'search-shared-links'}
            onSaveResource={handleSaveSharedResource}
            revokedShareIds={revokedShareIds}
            savedResourceResult={sharedResourceSaveResult}
            isSaveModalOpen={isCreateModalOpen && createModalOrigin === 'shared-resource'}
          />
        </main>
      </div>

      {isShareBrainConfirmOpen && (
        <ShareLinkConfirmation
          kind="brain"
          isSubmitting={isCreatingBrainShare}
          error={brainShareError ?? (brainShareCheckError ? `Could not check for an existing link: ${brainShareCheckError}. Continuing will ask Yakja to reuse or create one.` : null)}
          onCancel={() => {
            if (isCreatingBrainShare) return
            setIsShareBrainConfirmOpen(false)
            setBrainShareError(null)
            setBrainShareCheckError(null)
          }}
          onConfirm={() => void handleConfirmShareBrain()}
        />
      )}

      {brainShareLink && (
        <div className="bz-reminder-modal-backdrop yk-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingBrainShare) { setBrainShareLink(null); setBrainShareError(null); setBrainShareCopied(false) } }}>
          <section className="yk-share-modal" role="dialog" aria-modal="true" aria-labelledby="yk-share-brain-title">
            <header className="yk-share-heading">
              <span className="yk-share-heading-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></svg></span>
              <div className="yk-share-heading-copy">
                <p className="yk-modal-kicker">SHARE BRAINZEN</p>
                <h2 id="yk-share-brain-title">Share your Brain</h2>
              </div>
              <button type="button" className="yk-modal-close" aria-label="Close Shared Brain dialog" disabled={isDeletingBrainShare} onClick={() => { setBrainShareLink(null); setBrainShareError(null); setBrainShareCopied(false) }}>×</button>
            </header>
            <p className="yk-share-explanation">Anyone with this link who is signed in to Yakja can view your BrainZen library in read-only mode. The link stays active until you delete it.</p>
            <div className="yk-share-link-row">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></svg>
              <input type="text" aria-label="Shared Brain URL" readOnly value={brainShareLink.url} onFocus={(event) => event.currentTarget.select()} />
              <button type="button" className="yk-share-copy-button" disabled={isCopyingBrainShare || isDeletingBrainShare} onClick={() => void handleCopyBrainShare()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>
                {isCopyingBrainShare ? 'Copying…' : brainShareCopied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            {brainShareError && <p className="yk-modal-error" role="alert">{brainShareError}</p>}
            <div className="yk-share-divider" />
            <button type="button" className="yk-share-delete-button" disabled={isDeletingBrainShare} onClick={() => setIsBrainShareDeleteConfirmOpen(true)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" /></svg>
              Delete Link
            </button>
            <p className="yk-share-delete-note">This will permanently delete the link. Your content will remain in BrainZen.</p>
          </section>
        </div>
      )}

      {isBrainShareDeleteConfirmOpen && brainShareLink && (
        <div className="yk-share-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingBrainShare) setIsBrainShareDeleteConfirmOpen(false) }}>
          <section className="yk-share-confirm" role="alertdialog" aria-modal="true" aria-labelledby="yk-brain-share-delete-title">
            <button type="button" className="yk-modal-close yk-confirm-close" aria-label="Close Shared Brain deletion confirmation" disabled={isDeletingBrainShare} onClick={() => { setIsBrainShareDeleteConfirmOpen(false); setBrainShareError(null) }}>×</button>
            <span className="yk-share-confirm-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" /></svg></span>
            <h2 id="yk-brain-share-delete-title">Are you sure?</h2>
            <p>You want to permanently delete this?</p>
            {brainShareError && <p className="yk-share-feedback is-error" role="alert">{brainShareError}</p>}
            <div className="yk-share-confirm-actions">
              <button type="button" disabled={isDeletingBrainShare} onClick={() => setIsBrainShareDeleteConfirmOpen(false)}>No</button>
              <button type="button" disabled={isDeletingBrainShare} onClick={() => void handleConfirmDeleteBrainShare()}>{isDeletingBrainShare ? 'Deleting…' : 'Yes'}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
