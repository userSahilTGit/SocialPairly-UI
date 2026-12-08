import { useCallback, useEffect, useMemo, useState } from 'react'
import Navbar from '../components/Navbar'
import SiteFooter from '../components/SiteFooter'
import AdminUserProfileModal from '../components/AdminUserProfileModal'
import api from '../api/axios'
import { getMediaUrl } from '../utils/mediaUrl'
import {
    BellRing,
    Bookmark,
    Calendar,
    Check,
    ChevronDown,
    ClipboardList,
    Eye,
    Heart,
    Megaphone,
    Pencil,
    Plus,
    Search,
    Send,
    SlidersHorizontal,
    Trash2,
    UserMinus,
    Users,
    X,
} from 'lucide-react'
import './AdminEvents.css'

/** Builder fields in on-screen order; the first invalid one is scrolled into view on publish/save. */
const FORM_FIELD_ORDER = [
    'title',
    'tokenCost',
    'venueLatitude',
    'venueLongitude',
    'location',
    'venueName',
    'eventDate',
    'eventTime',
    'stateCode',
    'fipsCode',
    'members',
]

const SUBSCRIPTION_FILTERS = [
    { value: 'all', label: 'All users' },
    { value: 'subscribed', label: 'Subscribed' },
    { value: 'unsubscribed', label: 'Unsubscribed' },
]

const RSVP_LABELS = {
    pending: 'Pending',
    accepted: 'Accepted',
    declined: 'Rejected',
    checked_in: 'Checked In',
}

function rsvpLabel(status) {
    return RSVP_LABELS[status] || status
}

const EMPTY_FORM = {
    title: '',
    description: '',
    location: '',
    venueName: '',
    eventDate: '',
    eventTime: '',
    stateCode: '',
    fipsCode: '',
    eventPerks: [],
    enrollmentType: 'SELECTED',
    tokenCost: 500,
    maleSlotLimit: 20,
    femaleSlotLimit: 20,
    venueLatitude: '',
    venueLongitude: '',
    notifyRadiusMiles: 100,
}

const EMPTY_FILTERS = {
    gender: '',
    religion: '',
    minAge: '',
    maxAge: '',
    location: '',
    profession: '',
    educationLevel: '',
    maritalStatus: '',
    verifiedOnly: false,
}

function parseEventCode(eventCode) {
    if (!eventCode) return { stateCode: '', fipsCode: '' }
    const parts = eventCode.split('-')
    if (parts.length >= 3) {
        return { stateCode: parts[0], fipsCode: parts[1] }
    }
    return { stateCode: '', fipsCode: '' }
}

function formatEventDate(dateStr) {
    if (!dateStr) return ''
    const d = new Date(dateStr + 'T00:00:00')
    return d.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

function formatDateTime(dateStr, timeStr) {
    if (!dateStr) return ''
    const time = timeStr ? timeStr.slice(0, 5) : ''
    return `${dateStr} at ${time}`
}

function buildPayload(form, memberIds, notifyParticipants = false) {
    const allPerks = [...new Set(form.eventPerks || [])]
    const enrollmentType = form.enrollmentType === 'OPEN' ? 'OPEN' : 'SELECTED'
    const lat = form.venueLatitude === '' || form.venueLatitude == null ? null : Number(form.venueLatitude)
    const lng = form.venueLongitude === '' || form.venueLongitude == null ? null : Number(form.venueLongitude)

    return {
        title: form.title,
        description: form.description || null,
        venueName: form.venueName,
        location: form.location,
        eventDate: form.eventDate,
        eventTime: form.eventTime.length === 5 ? `${form.eventTime}:00` : form.eventTime,
        stateCode: form.stateCode.toUpperCase(),
        fipsCode: form.fipsCode,
        eventPerks: allPerks,
        memberUserIds: enrollmentType === 'OPEN' ? [] : memberIds,
        notifyParticipants,
        enrollmentType,
        tokenCost: Number(form.tokenCost) || 0,
        maleSlotLimit: form.maleSlotLimit === '' || form.maleSlotLimit == null ? null : Number(form.maleSlotLimit),
        femaleSlotLimit: form.femaleSlotLimit === '' || form.femaleSlotLimit == null ? null : Number(form.femaleSlotLimit),
        venueLatitude: lat,
        venueLongitude: lng,
        notifyRadiusMiles: Number(form.notifyRadiusMiles) || 100,
    }
}

function hasActiveFilters(filters) {
    return Boolean(
        filters.gender || filters.religion || filters.minAge || filters.maxAge
        || filters.location || filters.profession || filters.educationLevel
        || filters.maritalStatus || filters.verifiedOnly
    )
}

export default function AdminEvents() {
    const [activeTab, setActiveTab] = useState('manage')
    const [stats, setStats] = useState(null)
    const [events, setEvents] = useState([])
    const [totalEventCount, setTotalEventCount] = useState(0)
    const [listFilter, setListFilter] = useState('all')
    const [selectedEventId, setSelectedEventId] = useState(null)
    const [eventDetail, setEventDetail] = useState(null)
    const [perksOptions, setPerksOptions] = useState([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState({ type: '', text: '' })

    const [builderMode, setBuilderMode] = useState('create')
    const [editingEventId, setEditingEventId] = useState(null)
    const [editingEventStatus, setEditingEventStatus] = useState(null)
    const [liveNotificationActive, setLiveNotificationActive] = useState(false)
    const [form, setForm] = useState({ ...EMPTY_FORM, customPerksText: '' })
    const [selectedMembers, setSelectedMembers] = useState(new Set())
    const [perksDropdownOpen, setPerksDropdownOpen] = useState(false)

    const [candidateQuery, setCandidateQuery] = useState('')
    const [candidateFilters, setCandidateFilters] = useState(EMPTY_FILTERS)
    const [filterDraft, setFilterDraft] = useState(EMPTY_FILTERS)
    const [filterPopupOpen, setFilterPopupOpen] = useState(false)
    const [candidates, setCandidates] = useState([])
    const [candidatesLoading, setCandidatesLoading] = useState(false)

    const [verifyCodes, setVerifyCodes] = useState({})
    const [verifyLoading, setVerifyLoading] = useState({})

    const [subscriptionFilter, setSubscriptionFilter] = useState('all')
    const [fieldErrors, setFieldErrors] = useState({})
    const [profileView, setProfileView] = useState(null)
    const [participantBusy, setParticipantBusy] = useState({})
    const [publishedMemberIds, setPublishedMemberIds] = useState(new Set())

    const loadStats = useCallback(async () => {
        const res = await api.get('/admin/events/stats')
        setStats(res.data)
    }, [])

    const loadEvents = useCallback(async (filter = 'all') => {
        const res = await api.get('/admin/events', { params: { status: filter } })
        setEvents(res.data)
        return res.data
    }, [])

    const loadEventDetail = useCallback(async (id) => {
        const res = await api.get(`/admin/events/${id}`)
        setEventDetail(res.data)
    }, [])

    const loadCandidates = useCallback(async () => {
        setCandidatesLoading(true)
        try {
            const params = {
                query: candidateQuery || undefined,
                verifiedOnly: candidateFilters.verifiedOnly || undefined,
                gender: candidateFilters.gender || undefined,
                religion: candidateFilters.religion || undefined,
                minAge: candidateFilters.minAge || undefined,
                maxAge: candidateFilters.maxAge || undefined,
                location: candidateFilters.location || undefined,
                profession: candidateFilters.profession || undefined,
                educationLevel: candidateFilters.educationLevel || undefined,
                maritalStatus: candidateFilters.maritalStatus || undefined,
                subscription: subscriptionFilter !== 'all' ? subscriptionFilter : undefined,
            }
            const res = await api.get('/admin/events/candidates', { params })
            setCandidates(res.data)
        } catch {
            setCandidates([])
        } finally {
            setCandidatesLoading(false)
        }
    }, [candidateQuery, candidateFilters, subscriptionFilter])

    useEffect(() => {
        const init = async () => {
            try {
                const [, perksRes] = await Promise.all([
                    loadStats(),
                    api.get('/admin/events/perks'),
                ])
                setPerksOptions(perksRes.data)
                const eventList = await loadEvents('all')
                setTotalEventCount(eventList.length)
                if (eventList.length > 0) {
                    setSelectedEventId(eventList[0].id)
                }
            } catch {
                setMessage({ type: 'error', text: 'Failed to load events dashboard' })
            } finally {
                setLoading(false)
            }
        }
        init()
        // Load dashboard once on mount. Filter changes are handled separately so
        // "All / Published / Drafts" is not overwritten by a full reload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (selectedEventId) {
            loadEventDetail(selectedEventId).catch(() => setEventDetail(null))
        }
    }, [selectedEventId, loadEventDetail])

    useEffect(() => {
        if (activeTab === 'builder') {
            loadCandidates()
        }
    }, [activeTab, loadCandidates])

    const visibleEvents = useMemo(() => {
        if (listFilter === 'all') return events
        return events.filter((ev) => String(ev.status).toLowerCase() === listFilter)
    }, [events, listFilter])

    useEffect(() => {
        if (visibleEvents.length === 0) {
            if (selectedEventId != null) {
                setSelectedEventId(null)
                setEventDetail(null)
            }
            return
        }
        const stillVisible = visibleEvents.some((ev) => ev.id === selectedEventId)
        if (!stillVisible) {
            setSelectedEventId(visibleEvents[0].id)
        }
    }, [visibleEvents, selectedEventId])

    const openCreateBuilder = () => {
        setBuilderMode('create')
        setEditingEventId(null)
        setEditingEventStatus(null)
        setLiveNotificationActive(false)
        setForm({ ...EMPTY_FORM, customPerksText: '' })
        setSelectedMembers(new Set())
        setPublishedMemberIds(new Set())
        setCandidateQuery('')
        setCandidateFilters(EMPTY_FILTERS)
        setFilterDraft(EMPTY_FILTERS)
        setSubscriptionFilter('all')
        setFieldErrors({})
        setPerksDropdownOpen(false)
        setMessage({ type: '', text: '' })
        setActiveTab('builder')
    }

    const openEditBuilder = (detail) => {
        const { stateCode, fipsCode } = parseEventCode(detail.eventCode)
        setBuilderMode('edit')
        setEditingEventId(detail.id)
        setEditingEventStatus(detail.status)
        setForm({
            title: detail.title,
            description: detail.description || '',
            location: detail.location,
            venueName: detail.venueName,
            eventDate: detail.eventDate,
            eventTime: detail.eventTime?.slice(0, 5) || '',
            stateCode,
            fipsCode,
            eventPerks: [...(detail.eventPerks || [])],
            customPerksText: '',
            enrollmentType: detail.enrollmentType || 'SELECTED',
            tokenCost: detail.tokenCost ?? 0,
            maleSlotLimit: detail.maleSlotLimit ?? '',
            femaleSlotLimit: detail.femaleSlotLimit ?? '',
            venueLatitude: detail.venueLatitude ?? '',
            venueLongitude: detail.venueLongitude ?? '',
            notifyRadiusMiles: detail.notifyRadiusMiles ?? 100,
        })
        const memberIds = detail.participants.map((p) => p.userId)
        setSelectedMembers(new Set(memberIds))
        setPublishedMemberIds(detail.status === 'published' ? new Set(memberIds) : new Set())
        setSubscriptionFilter('all')
        setFieldErrors({})
        setMessage({ type: '', text: '' })
        setActiveTab('builder')
    }

    const setField = (name, value) => {
        setForm((prev) => ({ ...prev, [name]: value }))
        clearFieldError(name)
    }

    const clearFieldError = (name) => {
        setFieldErrors((prev) => {
            if (!prev[name]) return prev
            const next = { ...prev }
            delete next[name]
            return next
        })
    }

    const openProfile = (userId, participant = null) => {
        setProfileView({ userId, participant })
    }

    const clearCandidateFilters = () => {
        setCandidateFilters(EMPTY_FILTERS)
        setFilterDraft(EMPTY_FILTERS)
    }

    const applyFilterDraft = () => {
        setCandidateFilters({ ...filterDraft })
        setFilterPopupOpen(false)
    }

    const toggleMember = (userId) => {
        setSelectedMembers((prev) => {
            const next = new Set(prev)
            if (next.has(userId)) next.delete(userId)
            else next.add(userId)
            return next
        })
        clearFieldError('members')
    }

    const togglePerk = (perk) => {
        setForm((prev) => {
            const perks = prev.eventPerks.includes(perk)
                ? prev.eventPerks.filter((p) => p !== perk)
                : [...prev.eventPerks, perk]
            return { ...prev, eventPerks: perks }
        })
    }

    const customPerksInList = useMemo(
        () => form.eventPerks.filter((perk) => !perksOptions.includes(perk)),
        [form.eventPerks, perksOptions],
    )

    const addCustomPerks = () => {
        const newPerks = (form.customPerksText || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        if (newPerks.length === 0) return
        setForm((prev) => ({
            ...prev,
            eventPerks: [...new Set([...prev.eventPerks, ...newPerks])],
            customPerksText: '',
        }))
    }

    const cancelCustomPerks = () => {
        setForm((prev) => ({ ...prev, customPerksText: '' }))
    }

    const collectFormErrors = () => {
        const errors = {}
        if (!form.title.trim()) errors.title = 'Event title is required'
        if (!form.location.trim()) errors.location = 'Location is required'
        if (!form.venueName.trim()) errors.venueName = 'Venue name is required'
        if (!form.eventDate) errors.eventDate = 'Event date is required'
        if (!form.eventTime) errors.eventTime = 'Event time is required'
        if (!/^[A-Za-z]{2}$/.test(form.stateCode.trim())) errors.stateCode = 'State code must be 2 letters'
        if (!/^\d{5}$/.test(form.fipsCode.trim())) errors.fipsCode = 'FIPS code must be 5 digits'
        if (form.tokenCost === '' || Number(form.tokenCost) < 0) errors.tokenCost = 'Token cost must be 0 or more'
        if (form.enrollmentType === 'OPEN') {
            if (form.venueLatitude === '') errors.venueLatitude = 'Venue latitude is required for open events'
            else if (Number.isNaN(Number(form.venueLatitude))) errors.venueLatitude = 'Latitude must be a valid number'
            if (form.venueLongitude === '') errors.venueLongitude = 'Venue longitude is required for open events'
            else if (Number.isNaN(Number(form.venueLongitude))) errors.venueLongitude = 'Longitude must be a valid number'
        } else if (selectedMembers.size === 0) {
            errors.members = 'Select at least one member'
        }
        return errors
    }

    /** Highlights every invalid field, scrolls to the first one, and returns the banner text (or null). */
    const validateForm = () => {
        const errors = collectFormErrors()
        setFieldErrors(errors)
        const first = FORM_FIELD_ORDER.find((key) => errors[key])
        if (!first) return null
        requestAnimationFrame(() => {
            const el = document.querySelector(`[data-field="${first}"]`)
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                el.focus?.({ preventScroll: true })
            }
        })
        const extra = Object.keys(errors).length - 1
        return extra > 0
            ? `${errors[first]} — plus ${extra} more field${extra > 1 ? 's' : ''} highlighted below`
            : errors[first]
    }

    const fieldClass = (name) => `events-form-input${fieldErrors[name] ? ' has-error' : ''}`

    const renderFieldError = (name) => (fieldErrors[name]
        ? <div className="events-field-error" role="alert">{fieldErrors[name]}</div>
        : null)

    const removedSinceOpen = useMemo(
        () => [...publishedMemberIds].filter((id) => !selectedMembers.has(id)),
        [publishedMemberIds, selectedMembers],
    )

    const refreshAfterSave = async (eventId) => {
        await Promise.all([loadStats(), loadEvents('all')])
        const allRes = await api.get('/admin/events', { params: { status: 'all' } })
        setTotalEventCount(allRes.data.length)
        setSelectedEventId(eventId)
        await loadEventDetail(eventId)
        setActiveTab('manage')
    }

    const handleSaveDraft = async () => {
        if (editingEventStatus === 'published') return
        const error = validateForm()
        if (error) {
            setMessage({ type: 'error', text: error })
            return
        }
        setSaving(true)
        setMessage({ type: '', text: '' })
        try {
            const payload = buildPayload(form, [...selectedMembers], false)
            let eventId = editingEventId
            if (builderMode === 'edit' && editingEventId) {
                await api.put(`/admin/events/${editingEventId}`, payload)
            } else {
                const res = await api.post('/admin/events', payload)
                eventId = res.data.id
            }
            setMessage({ type: 'success', text: 'Event saved as draft' })
            await refreshAfterSave(eventId)
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to save draft' })
        } finally {
            setSaving(false)
        }
    }

    const handleSaveChanges = async () => {
        const error = validateForm()
        if (error) {
            setMessage({ type: 'error', text: error })
            return
        }
        const removedCount = form.enrollmentType === 'OPEN' ? 0 : removedSinceOpen.length
        if (removedCount > 0 && !window.confirm(
            `${removedCount} member${removedCount > 1 ? 's' : ''} will be removed from this published event. `
            + 'They will be emailed, and any tokens they spent on this event will be refunded right away. Continue?',
        )) {
            return
        }
        const addedCount = form.enrollmentType === 'OPEN'
            ? 0
            : [...selectedMembers].filter((id) => !publishedMemberIds.has(id)).length
        setSaving(true)
        setMessage({ type: '', text: '' })
        try {
            const payload = buildPayload(form, [...selectedMembers], liveNotificationActive)
            await api.put(`/admin/events/${editingEventId}`, payload)
            const parts = ['Event updated successfully']
            if (addedCount > 0) parts.push(`${addedCount} new member${addedCount > 1 ? 's' : ''} invited by email`)
            if (removedCount > 0) parts.push(`${removedCount} member${removedCount > 1 ? 's' : ''} removed and refunded`)
            if (liveNotificationActive) parts.push('update emails sent to participants')
            const msg = parts.join(' — ')
            setMessage({ type: 'success', text: msg })
            setLiveNotificationActive(false)
            await refreshAfterSave(editingEventId)
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to save changes' })
        } finally {
            setSaving(false)
        }
    }

    const handleDeleteDraft = async (eventId) => {
        if (!window.confirm('Delete this draft event? This cannot be undone.')) return
        setSaving(true)
        try {
            await api.delete(`/admin/events/${eventId}`)
            setMessage({ type: 'success', text: 'Draft event deleted' })
            setSelectedEventId(null)
            setEventDetail(null)
            await Promise.all([loadStats(), loadEvents('all')])
            const allRes = await api.get('/admin/events', { params: { status: 'all' } })
            setTotalEventCount(allRes.data.length)
            setActiveTab('manage')
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to delete draft' })
        } finally {
            setSaving(false)
        }
    }

    const handlePublish = async () => {
        const error = validateForm()
        if (error) {
            setMessage({ type: 'error', text: error })
            return
        }
        setSaving(true)
        setMessage({ type: '', text: '' })
        try {
            const payload = buildPayload(form, [...selectedMembers], false)
            let eventId = editingEventId
            if (builderMode === 'edit' && editingEventId) {
                await api.put(`/admin/events/${editingEventId}`, payload)
            } else {
                const res = await api.post('/admin/events', payload)
                eventId = res.data.id
            }
            const published = await api.post(`/admin/events/${eventId}/publish`)
            const notified = published?.data?.memberCount ?? 0
            setMessage({
                type: 'success',
                text: form.enrollmentType === 'OPEN'
                    ? `Event published. ${notified} user(s) currently in radius were notified; new users in range will be invited automatically.`
                    : 'Event published — invitation emails sent',
            })
            await refreshAfterSave(eventId)
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to publish event' })
        } finally {
            setSaving(false)
        }
    }

    const setBusy = (userId, value) => setParticipantBusy((prev) => ({ ...prev, [userId]: value }))

    const handleRemoveParticipant = async (participant) => {
        const spent = participant.bookingTokensSpent || 0
        const refundNote = spent > 0
            ? ` Their ${spent} token${spent > 1 ? 's' : ''} for this event will be refunded right away.`
            : ''
        if (!window.confirm(`Remove ${participant.displayName || 'this member'} from "${eventDetail.title}"?`
            + `${refundNote} They will be notified by email.`)) {
            return
        }
        setBusy(participant.userId, 'remove')
        try {
            const res = await api.delete(`/admin/events/${eventDetail.id}/participants/${participant.userId}`)
            setEventDetail(res.data)
            setMessage({
                type: 'success',
                text: spent > 0
                    ? `${participant.displayName} was removed and ${spent} token${spent > 1 ? 's were' : ' was'} refunded. A notification email was sent.`
                    : `${participant.displayName} was removed. A notification email was sent.`,
            })
            await Promise.all([loadStats(), loadEvents('all')])
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to remove member' })
        } finally {
            setBusy(participant.userId, null)
        }
    }

    const handleRemindParticipant = async (participant) => {
        setBusy(participant.userId, 'remind')
        try {
            await api.post(`/admin/events/${eventDetail.id}/participants/${participant.userId}/remind`)
            setMessage({ type: 'success', text: `Invitation reminder sent to ${participant.displayName}` })
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to send reminder' })
        } finally {
            setBusy(participant.userId, null)
        }
    }

    const rsvpSummary = useMemo(() => {
        const counts = { pending: 0, accepted: 0, declined: 0, checked_in: 0 }
        for (const p of eventDetail?.participants || []) {
            if (counts[p.rsvpStatus] != null) counts[p.rsvpStatus] += 1
        }
        return counts
    }, [eventDetail])

    const handleVerifyCode = async (userId) => {
        const code = verifyCodes[userId]
        if (!code?.trim()) return
        setVerifyLoading((prev) => ({ ...prev, [userId]: true }))
        try {
            await api.post(`/admin/events/${selectedEventId}/participants/${userId}/verify`, {
                entryCode: code.trim(),
            })
            await loadEventDetail(selectedEventId)
            setVerifyCodes((prev) => ({ ...prev, [userId]: '' }))
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Verification failed' })
        } finally {
            setVerifyLoading((prev) => ({ ...prev, [userId]: false }))
        }
    }

    if (loading) {
        return (
            <>
                <Navbar />
                <div className="admin-events-page">
                    <div className="admin-events-container">
                        <div className="events-empty-state">Loading events dashboard...</div>
                    </div>
                </div>
            </>
        )
    }

    return (
        <>
            <Navbar />
            <div className="admin-events-page">
                <div className="admin-events-container">
                    <div className="admin-events-header">
                        <div>
                            <div className="breadcrumb-tag">Event Management</div>
                            <h1>Admin Dashboard &amp; Event Builder</h1>
                            <p>Create groups, organize matched events, assign members, and manage invitations.</p>
                        </div>
                        {activeTab === 'manage' ? (
                            <button type="button" className="btn-dashboard-action" onClick={openCreateBuilder}>
                                <Plus size={16} style={{ marginRight: 6 }} />
                                Create New Event
                            </button>
                        ) : (
                            <button type="button" className="btn-events-cancel" onClick={() => setActiveTab('manage')}>
                                <X size={16} style={{ marginRight: 6 }} />
                                Back to Events
                            </button>
                        )}
                    </div>

                    {message.text && (
                        <div className={`events-alert ${message.type}`}>{message.text}</div>
                    )}

                    <div className="events-stats-grid">
                        <div className="events-stat-card">
                            <div className="events-stat-icon purple"><Users size={22} /></div>
                            <div>
                                <div className="events-stat-label">Total Users</div>
                                <div className="events-stat-value">{stats?.totalUsers ?? 0}</div>
                            </div>
                        </div>
                        <div className="events-stat-card">
                            <div className="events-stat-icon green"><Calendar size={22} /></div>
                            <div>
                                <div className="events-stat-label">Published Events</div>
                                <div className="events-stat-value">{stats?.publishedEvents ?? 0}</div>
                            </div>
                        </div>
                        <div className="events-stat-card">
                            <div className="events-stat-icon orange"><ClipboardList size={22} /></div>
                            <div>
                                <div className="events-stat-label">Draft Events</div>
                                <div className="events-stat-value">{stats?.draftEvents ?? 0}</div>
                            </div>
                        </div>
                        <div className="events-stat-card">
                            <div className="events-stat-icon pink"><Heart size={22} /></div>
                            <div>
                                <div className="events-stat-label">Accepted Members</div>
                                <div className="events-stat-value">{stats?.acceptedMembers ?? 0}</div>
                            </div>
                        </div>
                    </div>

                    {activeTab === 'manage' && (
                        <div className="events-manage-layout">
                            <div className="events-sidebar">
                                <div className="events-sidebar-header">
                                    <h3>All Created Events</h3>
                                    <span className="events-live-badge">Live Real-time</span>
                                </div>
                                <div className="events-filter-chips">
                                    {['all', 'published', 'draft'].map((f) => (
                                        <button
                                            key={f}
                                            type="button"
                                            className={`events-filter-chip ${listFilter === f ? 'active' : ''}`}
                                            onClick={() => setListFilter(f)}
                                        >
                                            {f === 'all' ? 'All' : f === 'published' ? 'Published' : 'Drafts'}
                                        </button>
                                    ))}
                                </div>
                                <div className="events-list">
                                    {visibleEvents.length === 0 && (
                                        <div className="events-empty-state">
                                            {listFilter === 'all'
                                                ? 'No events yet. Create your first event.'
                                                : `No ${listFilter === 'draft' ? 'draft' : 'published'} events.`}
                                        </div>
                                    )}
                                    {visibleEvents.map((ev) => (
                                        <div
                                            key={ev.id}
                                            className={`events-list-item ${selectedEventId === ev.id ? 'selected' : ''}`}
                                            onClick={() => setSelectedEventId(ev.id)}
                                        >
                                            <div className="events-list-item-top">
                                                <span className={`events-status-badge ${ev.status}`}>{ev.status}</span>
                                                <span className="events-list-date">{formatEventDate(ev.eventDate)}</span>
                                            </div>
                                            <p className="events-list-title">{ev.title}</p>
                                            <div className="events-list-meta">
                                                <span>{ev.memberCount} Members</span>
                                                <span className="confirmed">{ev.confirmedCount} Confirmed</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="events-detail-panel">
                                {!eventDetail ? (
                                    <div className="events-empty-state">Select an event to view details</div>
                                ) : (
                                    <>
                                        <div className="events-detail-header">
                                            <div>
                                                <div className="events-detail-badges">
                                                    <span className={`events-status-badge ${eventDetail.status}`}>
                                                        {eventDetail.status}
                                                    </span>
                                                    <span className="events-detail-id">ID: evt-{eventDetail.id}</span>
                                                </div>
                                                <h2 className="events-detail-title">{eventDetail.title}</h2>
                                            </div>
                                            <div className="events-detail-actions">
                                                {(eventDetail.status === 'draft' || eventDetail.status === 'published') && (
                                                    <button
                                                        type="button"
                                                        className="btn-event-edit"
                                                        onClick={() => openEditBuilder(eventDetail)}
                                                    >
                                                        <Pencil size={14} /> Edit
                                                    </button>
                                                )}
                                                {eventDetail.status === 'draft' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn-events-delete"
                                                            disabled={saving}
                                                            onClick={() => handleDeleteDraft(eventDetail.id)}
                                                        >
                                                            <Trash2 size={14} /> Delete Draft
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn-events-publish btn-events-publish-sm"
                                                            disabled={saving}
                                                            onClick={async () => {
                                                                setSaving(true)
                                                                try {
                                                                    const published = await api.post(`/admin/events/${eventDetail.id}/publish`)
                                                                    const notified = published?.data?.memberCount ?? 0
                                                                    setMessage({
                                                                        type: 'success',
                                                                        text: eventDetail.enrollmentType === 'OPEN'
                                                                            ? `Event published. ${notified} user(s) currently in radius were notified; new users in range will be invited automatically.`
                                                                            : 'Event published — invitation emails sent',
                                                                    })
                                                                    await refreshAfterSave(eventDetail.id)
                                                                } catch (err) {
                                                                    setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to publish' })
                                                                } finally {
                                                                    setSaving(false)
                                                                }
                                                            }}
                                                        >
                                                            <Send size={14} /> Publish
                                                        </button>
                                                    </>
                                                )}
                                                {eventDetail.status === 'published' && (
                                                    <button
                                                        type="button"
                                                        className={`btn-event-notify ${liveNotificationActive ? 'active' : ''}`}
                                                        onClick={() => setLiveNotificationActive((v) => !v)}
                                                    >
                                                        <Megaphone size={14} />
                                                        {liveNotificationActive ? 'Live Notification Active' : 'Enable Live Notification'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="events-info-grid">
                                            <div className="events-info-box">
                                                <label>Location &amp; Venue</label>
                                                <p>{eventDetail.venueName}, {eventDetail.location}</p>
                                            </div>
                                            <div className="events-info-box">
                                                <label>Date &amp; Time</label>
                                                <p>{formatDateTime(eventDetail.eventDate, eventDetail.eventTime)}</p>
                                            </div>
                                            <div className="events-info-box">
                                                <label>Assigned Members</label>
                                                <p>{eventDetail.memberCount} Total Users</p>
                                            </div>
                                        </div>

                                        {eventDetail.eventPerks?.length > 0 && (
                                            <div className="events-perks-section">
                                                <h4>Venue Requirements</h4>
                                                <div className="events-perk-tags">
                                                    {eventDetail.eventPerks.map((perk) => (
                                                        <span key={perk} className="events-perk-tag">
                                                            <Check size={14} /> {perk}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <div className="events-members-section">
                                            <h4>
                                                {eventDetail.enrollmentType === 'OPEN'
                                                    ? 'Enrolled Members & Booking Status'
                                                    : 'Group Members & Live Response Status'}
                                            </h4>
                                            <p className="events-members-note">
                                                User updates reflect live. Click a member to view their full profile.
                                                {eventDetail.tokenCost > 0 && (
                                                    <> {eventDetail.enrollmentType === 'OPEN' ? 'Booking' : 'Accepting'} this event costs {eventDetail.tokenCost} tokens.</>
                                                )}
                                            </p>
                                            {eventDetail.participants.length > 0 && (
                                                <div className="events-rsvp-summary">
                                                    {['accepted', 'pending', 'declined', 'checked_in'].map((status) => (
                                                        <span key={status} className={`events-rsvp-badge ${status}`}>
                                                            {rsvpLabel(status)}: {rsvpSummary[status]}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            {eventDetail.participants.length === 0 && (
                                                <div className="events-empty-state">No members in this event yet.</div>
                                            )}
                                            {eventDetail.participants.map((p) => (
                                                <div key={p.id}>
                                                    <div className="events-member-row">
                                                        <button
                                                            type="button"
                                                            className="events-member-profile-btn"
                                                            onClick={() => openProfile(p.userId, p)}
                                                            title="View full profile"
                                                        >
                                                            <div className="events-member-avatar">
                                                                {p.profilePhotoUrl ? (
                                                                    <img src={getMediaUrl(p.profilePhotoUrl)} alt="" />
                                                                ) : (
                                                                    p.displayName?.[0]?.toUpperCase() || '?'
                                                                )}
                                                            </div>
                                                            <div className="events-member-info">
                                                                <div className="events-member-name">{p.displayName}</div>
                                                                <div className="events-member-code">{p.participantCode}</div>
                                                                <div className="events-member-sub">
                                                                    {[
                                                                        p.occupation,
                                                                        p.subscribed ? 'Subscribed' : 'Unsubscribed',
                                                                        p.bookingTokensSpent > 0 ? `${p.bookingTokensSpent} tokens spent` : null,
                                                                    ].filter(Boolean).join(' • ')}
                                                                </div>
                                                            </div>
                                                        </button>
                                                        <span className={`events-rsvp-badge ${p.rsvpStatus}`}>
                                                            {rsvpLabel(p.rsvpStatus)}
                                                        </span>
                                                        <div className="events-member-actions">
                                                            <button
                                                                type="button"
                                                                className="btn-member-action"
                                                                onClick={() => openProfile(p.userId, p)}
                                                                title="View profile"
                                                                aria-label={`View ${p.displayName} profile`}
                                                            >
                                                                <Eye size={14} />
                                                            </button>
                                                            {eventDetail.status === 'published' && p.rsvpStatus === 'pending' && eventDetail.enrollmentType !== 'OPEN' && (
                                                                <button
                                                                    type="button"
                                                                    className="btn-member-action"
                                                                    disabled={!!participantBusy[p.userId]}
                                                                    onClick={() => handleRemindParticipant(p)}
                                                                    title="Send invitation reminder"
                                                                    aria-label={`Send reminder to ${p.displayName}`}
                                                                >
                                                                    <BellRing size={14} />
                                                                </button>
                                                            )}
                                                            {eventDetail.status === 'published' && (
                                                                <button
                                                                    type="button"
                                                                    className="btn-member-action danger"
                                                                    disabled={!!participantBusy[p.userId]}
                                                                    onClick={() => handleRemoveParticipant(p)}
                                                                    title="Remove from event and refund tokens"
                                                                    aria-label={`Remove ${p.displayName} from event`}
                                                                >
                                                                    <UserMinus size={14} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {eventDetail.status === 'published' && (
                                                        <div className="events-verify-row">
                                                            {p.verificationStatus === 'Done' ? (
                                                                <span className="events-verify-done">✔ Verified at entry</span>
                                                            ) : p.rsvpStatus === 'accepted' || p.rsvpStatus === 'checked_in' ? (
                                                                <>
                                                                    <input
                                                                        type="text"
                                                                        className="events-verify-input"
                                                                        placeholder="Enter check-in code..."
                                                                        value={verifyCodes[p.userId] || ''}
                                                                        onChange={(e) => setVerifyCodes((prev) => ({
                                                                            ...prev,
                                                                            [p.userId]: e.target.value,
                                                                        }))}
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        className="btn-verify-code"
                                                                        disabled={verifyLoading[p.userId]}
                                                                        onClick={() => handleVerifyCode(p.userId)}
                                                                    >
                                                                        Verify
                                                                    </button>
                                                                </>
                                                            ) : p.rsvpStatus === 'declined' ? (
                                                                <span className="events-members-note">Invitation rejected by member</span>
                                                            ) : (
                                                                <span className="events-members-note">Awaiting invitation acceptance</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'builder' && (
                        <div className="events-builder-card">
                            <h2>
                                {builderMode === 'edit' ? 'Edit Event & Match Group' : 'Create New Event & Match Group'}
                            </h2>
                            <p className="events-builder-subtitle">
                                Fill event metadata, set venue requirements, and select curated members.
                            </p>

                            <div className="events-form-group">
                                <label className="events-form-label">Event Title / Code</label>
                                <input
                                    type="text"
                                    data-field="title"
                                    className={fieldClass('title')}
                                    placeholder="e.g. Bay Area Connections - Event SP-2048"
                                    value={form.title}
                                    onChange={(e) => setField('title', e.target.value)}
                                />
                                {renderFieldError('title')}
                            </div>

                            <div className="events-form-row">
                                <div className="events-form-group">
                                    <label className="events-form-label">Enrollment type</label>
                                    <select
                                        className="events-form-input"
                                        value={form.enrollmentType}
                                        onChange={(e) => setForm({ ...form, enrollmentType: e.target.value })}
                                        disabled={builderMode === 'edit' && editingEventStatus === 'published'}
                                    >
                                        <option value="SELECTED">Selected users (invite list)</option>
                                        <option value="OPEN">Open (notify all within radius)</option>
                                    </select>
                                </div>
                                <div className="events-form-group">
                                    <label className="events-form-label">
                                        {form.enrollmentType === 'OPEN' ? 'Tokens to book a slot' : 'Tokens to accept the invite'}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        data-field="tokenCost"
                                        className={fieldClass('tokenCost')}
                                        value={form.tokenCost}
                                        onChange={(e) => setField('tokenCost', e.target.value)}
                                    />
                                    <div className="events-form-hint">
                                        {form.enrollmentType === 'OPEN'
                                            ? 'Deducted when a member books a slot. Refunded if you remove them.'
                                            : 'Deducted when an invited member accepts. Members with fewer tokens must buy more before accepting. Refunded if you remove them.'}
                                    </div>
                                    {renderFieldError('tokenCost')}
                                </div>
                            </div>

                            <div className="events-form-row">
                                <div className="events-form-group">
                                    <label className="events-form-label">Male slot limit</label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="events-form-input"
                                        placeholder="e.g. 20"
                                        value={form.maleSlotLimit}
                                        onChange={(e) => setForm({ ...form, maleSlotLimit: e.target.value })}
                                    />
                                </div>
                                <div className="events-form-group">
                                    <label className="events-form-label">Female slot limit</label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="events-form-input"
                                        placeholder="e.g. 20"
                                        value={form.femaleSlotLimit}
                                        onChange={(e) => setForm({ ...form, femaleSlotLimit: e.target.value })}
                                    />
                                </div>
                            </div>

                            {form.enrollmentType === 'OPEN' && (
                                <div className="events-form-row">
                                    <div className="events-form-group">
                                        <label className="events-form-label">Venue latitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            data-field="venueLatitude"
                                            className={fieldClass('venueLatitude')}
                                            placeholder="e.g. 13.0827"
                                            value={form.venueLatitude}
                                            onChange={(e) => setField('venueLatitude', e.target.value)}
                                        />
                                        {renderFieldError('venueLatitude')}
                                    </div>
                                    <div className="events-form-group">
                                        <label className="events-form-label">Venue longitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            data-field="venueLongitude"
                                            className={fieldClass('venueLongitude')}
                                            placeholder="e.g. 80.2707"
                                            value={form.venueLongitude}
                                            onChange={(e) => setField('venueLongitude', e.target.value)}
                                        />
                                        {renderFieldError('venueLongitude')}
                                    </div>
                                    <div className="events-form-group">
                                        <label className="events-form-label">Notify radius (miles, max 100)</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            className="events-form-input"
                                            value={form.notifyRadiusMiles}
                                            onChange={(e) => setForm({ ...form, notifyRadiusMiles: e.target.value })}
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="events-form-row">
                                <div className="events-form-group">
                                    <label className="events-form-label">Location / Area</label>
                                    <input
                                        type="text"
                                        data-field="location"
                                        className={fieldClass('location')}
                                        placeholder="e.g. Bay Area, CA"
                                        value={form.location}
                                        onChange={(e) => setField('location', e.target.value)}
                                    />
                                    {renderFieldError('location')}
                                </div>
                                <div className="events-form-group">
                                    <label className="events-form-label">Venue Name</label>
                                    <input
                                        type="text"
                                        data-field="venueName"
                                        className={fieldClass('venueName')}
                                        placeholder="e.g. Santa Clara, CA Venue Lounge"
                                        value={form.venueName}
                                        onChange={(e) => setField('venueName', e.target.value)}
                                    />
                                    {renderFieldError('venueName')}
                                </div>
                            </div>

                            <div className="events-form-row">
                                <div className="events-form-group">
                                    <label className="events-form-label">Event Date</label>
                                    <input
                                        type="date"
                                        data-field="eventDate"
                                        className={fieldClass('eventDate')}
                                        value={form.eventDate}
                                        onChange={(e) => setField('eventDate', e.target.value)}
                                    />
                                    {renderFieldError('eventDate')}
                                </div>
                                <div className="events-form-group">
                                    <label className="events-form-label">Event Time</label>
                                    <input
                                        type="time"
                                        data-field="eventTime"
                                        className={fieldClass('eventTime')}
                                        value={form.eventTime}
                                        onChange={(e) => setField('eventTime', e.target.value)}
                                    />
                                    {renderFieldError('eventTime')}
                                </div>
                            </div>

                            <div className="events-form-row">
                                <div className="events-form-group">
                                    <label className="events-form-label">State Code (2 letters)</label>
                                    <input
                                        type="text"
                                        data-field="stateCode"
                                        className={fieldClass('stateCode')}
                                        placeholder="e.g. CA"
                                        maxLength={2}
                                        value={form.stateCode}
                                        onChange={(e) => setField('stateCode', e.target.value.toUpperCase())}
                                        disabled={builderMode === 'edit'}
                                    />
                                    {renderFieldError('stateCode')}
                                </div>
                                <div className="events-form-group">
                                    <label className="events-form-label">FIPS Code (5 digits)</label>
                                    <input
                                        type="text"
                                        className={fieldClass('fipsCode')}
                                        placeholder="e.g. 06037"
                                        maxLength={5}
                                        data-field="fipsCode"
                                        value={form.fipsCode}
                                        onChange={(e) => setField('fipsCode', e.target.value.replace(/\D/g, ''))}
                                        disabled={builderMode === 'edit'}
                                    />
                                    {renderFieldError('fipsCode')}
                                </div>
                            </div>

                            <div className="events-form-group">
                                <label className="events-form-label">Venue &amp; Event Requirements</label>
                                <div className="events-perks-dropdown-wrap">
                                    <button
                                        type="button"
                                        className="events-perks-dropdown-trigger"
                                        onClick={() => setPerksDropdownOpen((o) => !o)}
                                    >
                                        <span>
                                            {form.eventPerks.length} requirements selected
                                        </span>
                                        <ChevronDown size={16} className={perksDropdownOpen ? 'rotated' : ''} />
                                    </button>
                                    {perksDropdownOpen && (
                                        <div className="events-perks-dropdown-panel">
                                            {perksOptions.map((perk) => (
                                                <label key={perk} className="events-perk-checkbox">
                                                    <input
                                                        type="checkbox"
                                                        checked={form.eventPerks.includes(perk)}
                                                        onChange={() => togglePerk(perk)}
                                                    />
                                                    {perk}
                                                </label>
                                            ))}
                                            {customPerksInList.map((perk) => (
                                                <label key={perk} className="events-perk-checkbox events-perk-checkbox-custom">
                                                    <input
                                                        type="checkbox"
                                                        checked={form.eventPerks.includes(perk)}
                                                        onChange={() => togglePerk(perk)}
                                                    />
                                                    {perk}
                                                </label>
                                            ))}
                                            <div className="events-perks-other">
                                                <label className="events-form-label">Other (comma-separated)</label>
                                                <textarea
                                                    className="events-form-input"
                                                    rows={2}
                                                    placeholder="e.g. Parking Included, Live Music"
                                                    value={form.customPerksText || ''}
                                                    onChange={(e) => setForm({ ...form, customPerksText: e.target.value })}
                                                />
                                                <div className="events-perks-other-actions">
                                                    <button
                                                        type="button"
                                                        className="btn-events-cancel btn-perks-other"
                                                        onClick={cancelCustomPerks}
                                                        disabled={!form.customPerksText?.trim()}
                                                    >
                                                        Cancel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-events-draft btn-perks-other"
                                                        onClick={addCustomPerks}
                                                        disabled={!form.customPerksText?.trim()}
                                                    >
                                                        Add
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {form.enrollmentType === 'OPEN' ? (
                                <div className="events-alert" style={{ marginTop: 16 }}>
                                    Open events can be published even with zero users in range. Everyone already in the radius (paid + unpaid) is emailed and notified on publish; later registrants who fall inside the radius are invited automatically when their location is available, so they can still unlock and book a slot.
                                </div>
                            ) : (
                            <div
                                className={`events-members-picker${fieldErrors.members ? ' has-error' : ''}`}
                                data-field="members"
                                tabIndex={-1}
                            >
                                <div className="events-members-picker-header">
                                    <h3>Select &amp; Assign Group Members</h3>
                                    <span className="events-selected-count">
                                        {selectedMembers.size} Members Selected
                                    </span>
                                </div>
                                {renderFieldError('members')}

                                <div className="events-subscription-filter" role="group" aria-label="Filter by subscription">
                                    {SUBSCRIPTION_FILTERS.map((f) => (
                                        <button
                                            key={f.value}
                                            type="button"
                                            className={`events-filter-chip ${subscriptionFilter === f.value ? 'active' : ''}`}
                                            onClick={() => setSubscriptionFilter(f.value)}
                                        >
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                                {Number(form.tokenCost) > 0 && (
                                    <p className="events-members-note">
                                        Accepting this invite costs {Number(form.tokenCost)} tokens. Members marked
                                        &quot;Needs tokens&quot; must buy more tokens before they can accept.
                                    </p>
                                )}
                                {editingEventStatus === 'published' && (
                                    <p className="events-members-note">
                                        Newly selected members get an invitation email when you save. Unselected members
                                        are removed, emailed, and refunded any tokens they spent on this event.
                                        {removedSinceOpen.length > 0 && (
                                            <strong> {removedSinceOpen.length} member{removedSinceOpen.length > 1 ? 's' : ''} will be removed.</strong>
                                        )}
                                    </p>
                                )}

                                <div className="events-search-row">
                                    <div className="events-search-bar">
                                        <Search size={16} className="events-search-icon" />
                                        <input
                                            type="text"
                                            placeholder="Search candidates by name, location, profession..."
                                            value={candidateQuery}
                                            onChange={(e) => setCandidateQuery(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && loadCandidates()}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        className="btn-filter-toggle"
                                        onClick={() => {
                                            setFilterDraft({ ...candidateFilters })
                                            setFilterPopupOpen(true)
                                        }}
                                    >
                                        <SlidersHorizontal size={16} /> Filters
                                    </button>
                                </div>

                                {hasActiveFilters(candidateFilters) && (
                                    <button
                                        type="button"
                                        className="btn-remove-filters"
                                        onClick={() => {
                                            clearCandidateFilters()
                                            loadCandidates()
                                        }}
                                    >
                                        <X size={14} /> Remove filters
                                    </button>
                                )}

                                {filterPopupOpen && (
                                    <div className="events-filter-popup-overlay" onClick={() => setFilterPopupOpen(false)}>
                                        <div className="events-filter-popup" onClick={(e) => e.stopPropagation()}>
                                            <h4>Filter Candidates</h4>
                                            <div className="events-filter-panel">
                                                <input type="text" placeholder="Gender" value={filterDraft.gender} onChange={(e) => setFilterDraft({ ...filterDraft, gender: e.target.value })} />
                                                <input type="text" placeholder="Religion" value={filterDraft.religion} onChange={(e) => setFilterDraft({ ...filterDraft, religion: e.target.value })} />
                                                <input type="number" placeholder="Min age" value={filterDraft.minAge} onChange={(e) => setFilterDraft({ ...filterDraft, minAge: e.target.value })} />
                                                <input type="number" placeholder="Max age" value={filterDraft.maxAge} onChange={(e) => setFilterDraft({ ...filterDraft, maxAge: e.target.value })} />
                                                <input type="text" placeholder="Location" value={filterDraft.location} onChange={(e) => setFilterDraft({ ...filterDraft, location: e.target.value })} />
                                                <input type="text" placeholder="Profession" value={filterDraft.profession} onChange={(e) => setFilterDraft({ ...filterDraft, profession: e.target.value })} />
                                                <input type="text" placeholder="Education" value={filterDraft.educationLevel} onChange={(e) => setFilterDraft({ ...filterDraft, educationLevel: e.target.value })} />
                                                <input type="text" placeholder="Marital status" value={filterDraft.maritalStatus} onChange={(e) => setFilterDraft({ ...filterDraft, maritalStatus: e.target.value })} />
                                                <label className="events-verified-toggle">
                                                    <input type="checkbox" checked={filterDraft.verifiedOnly} onChange={(e) => setFilterDraft({ ...filterDraft, verifiedOnly: e.target.checked })} />
                                                    Verified users only
                                                </label>
                                            </div>
                                            <div className="events-filter-popup-actions">
                                                <button type="button" className="btn-events-cancel" onClick={() => setFilterPopupOpen(false)}>
                                                    Close
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-events-draft"
                                                    onClick={() => {
                                                        applyFilterDraft()
                                                        loadCandidates()
                                                    }}
                                                >
                                                    Apply Filters
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="events-candidates-grid">
                                    {candidatesLoading && (
                                        <div className="events-empty-state">Loading candidates...</div>
                                    )}
                                    {!candidatesLoading && candidates.length === 0 && (
                                        <div className="events-empty-state">No users match your search</div>
                                    )}
                                    {!candidatesLoading && candidates.map((c) => (
                                        <div
                                            key={c.userId}
                                            className={`events-candidate-card ${selectedMembers.has(c.userId) ? 'selected' : ''}`}
                                            onClick={() => toggleMember(c.userId)}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedMembers.has(c.userId)}
                                                onChange={() => toggleMember(c.userId)}
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                            <div className="events-member-avatar" style={{ width: 36, height: 36, fontSize: 14 }}>
                                                {c.profilePhotoUrl ? (
                                                    <img src={getMediaUrl(c.profilePhotoUrl)} alt="" />
                                                ) : (
                                                    c.displayName?.[0]?.toUpperCase() || '?'
                                                )}
                                            </div>
                                            <div className="events-candidate-info">
                                                <div className="events-candidate-name">
                                                    {c.displayName}
                                                    {c.verified && ' ✓'}
                                                </div>
                                                <div className="events-candidate-sub">
                                                    {[c.gender, c.occupation].filter(Boolean).join(' • ') || 'Profile incomplete'}
                                                </div>
                                                <div className="events-candidate-tags">
                                                    <span className={`events-sub-tag ${c.subscribed ? 'subscribed' : 'unsubscribed'}`}>
                                                        {c.subscribed ? 'Subscribed' : 'Unsubscribed'}
                                                    </span>
                                                    <span className="events-sub-tag tokens">{c.userTokens ?? 0} tokens</span>
                                                    {Number(form.tokenCost) > (c.userTokens ?? 0) && (
                                                        <span className="events-sub-tag low">Needs tokens</span>
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="btn-member-action events-candidate-view"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    openProfile(c.userId)
                                                }}
                                                title="View full profile"
                                                aria-label={`View ${c.displayName} profile`}
                                            >
                                                <Eye size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            )}

                            {editingEventStatus === 'published' && (
                                <div className="events-live-notify-banner">
                                    <button
                                        type="button"
                                        className={`btn-event-notify ${liveNotificationActive ? 'active' : ''}`}
                                        onClick={() => setLiveNotificationActive((v) => !v)}
                                    >
                                        <Megaphone size={14} />
                                        {liveNotificationActive
                                            ? 'Live Notification Active — participants will be emailed on save'
                                            : 'Enable Live Notification before saving to email participants'}
                                    </button>
                                </div>
                            )}

                            <div className="events-builder-footer">
                                <button
                                    type="button"
                                    className="btn-events-cancel"
                                    disabled={saving}
                                    onClick={() => setActiveTab('manage')}
                                >
                                    <X size={14} /> Cancel
                                </button>

                                {editingEventStatus === 'published' ? (
                                    <button
                                        type="button"
                                        className="btn-events-publish"
                                        disabled={saving}
                                        onClick={handleSaveChanges}
                                    >
                                        <Send size={14} /> {saving ? 'Saving...' : 'Save Changes'}
                                    </button>
                                ) : (
                                    <>
                                        {builderMode === 'edit' && editingEventStatus === 'draft' && (
                                            <button
                                                type="button"
                                                className="btn-events-delete"
                                                disabled={saving}
                                                onClick={() => handleDeleteDraft(editingEventId)}
                                            >
                                                <Trash2 size={14} /> Delete Draft
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="btn-events-draft"
                                            disabled={saving}
                                            onClick={handleSaveDraft}
                                        >
                                            <Bookmark size={14} /> Save Draft
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-events-publish"
                                            disabled={saving}
                                            onClick={handlePublish}
                                        >
                                            <Send size={14} /> {saving ? 'Publishing...' : 'Publish Event'}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <AdminUserProfileModal
                open={!!profileView}
                userId={profileView?.userId}
                onClose={() => setProfileView(null)}
                extra={profileView?.participant ? (
                    <div className="aup-card">
                        <label>This event</label>
                        <p>
                            <span className={`events-rsvp-badge ${profileView.participant.rsvpStatus}`}>
                                {rsvpLabel(profileView.participant.rsvpStatus)}
                            </span>
                        </p>
                        <small>
                            {profileView.participant.bookingTokensSpent > 0
                                ? `${profileView.participant.bookingTokensSpent} tokens spent on this event`
                                : 'No tokens spent on this event'}
                            {profileView.participant.participantCode ? ` • ${profileView.participant.participantCode}` : ''}
                        </small>
                    </div>
                ) : null}
            />
        <SiteFooter />
        </>
    )
}
