import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import VipPassModal from '../components/VipPassModal'
import EventInvitationModal from '../components/EventInvitationModal'
import api from '../api/axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    Calendar,
    Check,
    Gem,
    Lock,
    MapPin,
    Phone,
    Sparkles,
    UserSearch,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import PhoneVerificationModal from '../components/PhoneVerificationModal'
import SiteFooter from '../components/SiteFooter'
import './UserHomeEvents.css'

const PHONE_UNLOCK_SKIP_KEY = 'sp_unlock_phone_skipped'

function phoneUnlockSkipKey(userId) {
    return `${PHONE_UNLOCK_SKIP_KEY}:${userId || 'anon'}`
}

function readPhoneUnlockSkipped(userId) {
    try {
        return localStorage.getItem(phoneUnlockSkipKey(userId)) === '1'
    } catch {
        return false
    }
}

function writePhoneUnlockSkipped(userId) {
    try {
        localStorage.setItem(phoneUnlockSkipKey(userId), '1')
    } catch {
        // ignore
    }
}

function getGreeting() {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
}

function formatDateTime(dateStr, timeStr) {
    if (!dateStr) return ''
    const time = timeStr ? String(timeStr).slice(0, 5) : ''
    try {
        const d = new Date(`${dateStr}T${time || '00:00'}:00`)
        return d.toLocaleString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        })
    } catch {
        return `${dateStr}${time ? ` • ${time}` : ''}`
    }
}

function statusLabel(rsvpStatus) {
    switch (rsvpStatus) {
        case 'pending': return 'ACTION REQUIRED • INVITATION RECEIVED'
        case 'accepted': return '✔ Invitation Accepted'
        case 'checked_in': return '✔ Checked In'
        case 'declined': return 'Declined'
        default: return rsvpStatus
    }
}

function isSelectedEnrollment(event) {
    const type = String(event?.enrollmentType || 'SELECTED').toUpperCase()
    return type !== 'OPEN'
}

function useCountdown(targetIso) {
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        if (!targetIso) return undefined
        const id = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(id)
    }, [targetIso])

    return useMemo(() => {
        if (!targetIso) return null
        const target = new Date(targetIso).getTime()
        const diff = Math.max(0, target - now)
        const totalSec = Math.floor(diff / 1000)
        const days = Math.floor(totalSec / 86400)
        const hours = Math.floor((totalSec % 86400) / 3600)
        const mins = Math.floor((totalSec % 3600) / 60)
        const secs = totalSec % 60
        return { days, hours, mins, secs, finished: diff <= 0 }
    }, [targetIso, now])
}

function StepRow({ index, title, description, status, badge, action }) {
    const done = status === 'done'
    const locked = status === 'locked'
    const active = status === 'active'
    const pending = status === 'pending'
    return (
        <div className={`sp-step ${done ? 'is-done' : ''} ${active ? 'is-active' : ''} ${locked ? 'is-locked' : ''} ${pending ? 'is-pending' : ''}`}>
            <div className={`sp-step-icon ${done ? 'is-done' : ''} ${active ? 'is-active' : ''} ${locked ? 'is-locked' : ''} ${pending ? 'is-pending' : ''}`}>
                {done ? <Check size={18} strokeWidth={3} /> : String(index).padStart(2, '0')}
            </div>
            <div className="sp-step-body">
                <div className="sp-step-top">
                    <h4 className="sp-step-title">{title}</h4>
                    {badge && (
                        <span className={`sp-step-badge ${done ? 'ok' : locked ? 'lock' : pending ? 'pending' : 'active'}`}>
                            {locked && <Lock size={11} />}
                            {badge}
                        </span>
                    )}
                </div>
                <p className="sp-step-desc">{description}</p>
                {action}
            </div>
        </div>
    )
}

export default function Home() {
    const { user, refreshUser } = useAuth()
    const navigate = useNavigate()
    const [homeState, setHomeState] = useState(null)
    const [loading, setLoading] = useState(true)
    const [phoneOpen, setPhoneOpen] = useState(false)
    const [passOpen, setPassOpen] = useState(false)
    const [booking, setBooking] = useState(false)
    const [bookError, setBookError] = useState('')
    const [popupNotif, setPopupNotif] = useState(null)
    const [phoneSkipped, setPhoneSkipped] = useState(() => readPhoneUnlockSkipped(user?.id))
    const [assignedEvents, setAssignedEvents] = useState([])
    const [assignedLoaded, setAssignedLoaded] = useState(false)
    const [inviteOpen, setInviteOpen] = useState(false)
    const [inviteEventId, setInviteEventId] = useState(null)
    const [invitation, setInvitation] = useState(null)
    const [inviteLoading, setInviteLoading] = useState(false)
    const [rsvpLoading, setRsvpLoading] = useState(false)
    const [rsvpError, setRsvpError] = useState('')
    const [searchParams, setSearchParams] = useSearchParams()

    useEffect(() => {
        setPhoneSkipped(readPhoneUnlockSkipped(user?.id))
    }, [user?.id])

    const loadAssignedEvents = useCallback(async () => {
        try {
            const res = await api.get('/events/my')
            setAssignedEvents(Array.isArray(res.data) ? res.data : [])
        } catch {
            setAssignedEvents([])
        } finally {
            setAssignedLoaded(true)
        }
    }, [])

    const loadHomeState = useCallback(async () => {
        try {
            const res = await api.get('/events/home-state')
            setHomeState(res.data)
            const unseen = (res.data.notifications || []).find((n) => !n.seen)
            if (unseen) setPopupNotif(unseen)
        } catch {
            setHomeState(null)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        loadHomeState()
        loadAssignedEvents()
        refreshUser().catch(() => {})
    }, [loadHomeState, loadAssignedEvents, refreshUser])

    const phase = homeState?.phase || 'NONE'
    const steps = homeState?.unlockSteps
    const featured = homeState?.featuredEvent
    const vipPass = homeState?.vipPass
    const tokenBalance = homeState?.tokenBalance ?? user?.userTokens ?? 0
    const countdown = useCountdown(featured?.matchingOpensAt)
    const tokenCost = featured?.tokenCost ?? steps?.tokenCostRequired ?? 500

    const stepFlags = useMemo(() => {
        const phoneVerified = !!steps?.phoneVerified
        // Skip unlocks later steps but does NOT mark phone verification completed.
        const phoneUnlocked = phoneVerified || phoneSkipped
        const profileDone = !!steps?.profileSectionsComplete
        const tokensReady = !!steps?.tokensReady
        const booked = featured?.rsvpStatus === 'accepted' || featured?.rsvpStatus === 'checked_in'
        return { phoneVerified, phoneUnlocked, profileDone, tokensReady, booked }
    }, [steps, featured, phoneSkipped])

    const skipPhoneVerification = () => {
        writePhoneUnlockSkipped(user?.id)
        setPhoneSkipped(true)
    }

    const activeStepIndex = useMemo(() => {
        if (!stepFlags.phoneUnlocked) return 2
        if (!stepFlags.profileDone) return 3
        if (!stepFlags.tokensReady) return 4
        if (!stepFlags.booked) return 5
        return 5
    }, [stepFlags])

    const progressPct = useMemo(() => {
        let n = 1
        // Only count phone when actually verified — skip keeps it incomplete.
        if (stepFlags.phoneVerified) n += 1
        if (stepFlags.profileDone) n += 1
        if (stepFlags.tokensReady) n += 1
        if (stepFlags.booked) n += 1
        return Math.round((n / 5) * 100)
    }, [stepFlags])

    const showPhoneVerifyBanner = !loading && !stepFlags.phoneVerified

    const bookSlot = async () => {
        if (!featured?.eventId || booking) return
        setBooking(true)
        setBookError('')
        try {
            await api.post(`/events/${featured.eventId}/book-slot`)
            await refreshUser()
            await loadHomeState()
            setPassOpen(true)
        } catch (err) {
            setBookError(err.response?.data?.message || 'Could not book slot')
        } finally {
            setBooking(false)
        }
    }

    const openInvitation = async (eventId) => {
        setInviteEventId(eventId)
        setInviteOpen(true)
        setInviteLoading(true)
        setInvitation(null)
        setRsvpError('')
        try {
            const res = await api.get(`/events/${eventId}/invitation`)
            setInvitation(res.data)
        } catch {
            setInvitation(null)
        } finally {
            setInviteLoading(false)
        }
    }

    // Email links land on /?invite=<eventId>: open the pending invitation, or the workspace once accepted.
    const inviteParam = searchParams.get('invite')
    useEffect(() => {
        if (!inviteParam || !assignedLoaded) return
        const next = new URLSearchParams(searchParams)
        next.delete('invite')
        setSearchParams(next, { replace: true })

        const eventId = Number(inviteParam)
        const match = assignedEvents.find((e) => e.eventId === eventId)
        if (!match || !isSelectedEnrollment(match)) return
        if (match.rsvpStatus === 'pending') {
            openInvitation(eventId)
        } else if (match.rsvpStatus === 'accepted' || match.rsvpStatus === 'checked_in') {
            navigate(`/events/${eventId}`)
        }
        // openInvitation / navigate are stable for this one-shot deep link.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inviteParam, assignedLoaded, assignedEvents])

    const handleRsvp = async (accept) => {
        if (!inviteEventId) return
        setRsvpLoading(true)
        setRsvpError('')
        try {
            const match = assignedEvents.find((e) => e.eventId === inviteEventId)
            const isOpen = match && !isSelectedEnrollment(match)
            if (accept && isOpen) {
                // OPEN events use token book-slot, not classic RSVP accept.
                await api.post(`/events/${inviteEventId}/book-slot`)
                setInviteOpen(false)
                await Promise.all([loadAssignedEvents(), loadHomeState(), refreshUser()])
                setPassOpen(true)
            } else {
                await api.post(`/events/${inviteEventId}/rsvp`, { accept })
                setInviteOpen(false)
                await Promise.all([loadAssignedEvents(), loadHomeState(), refreshUser()])
                if (accept) {
                    navigate(`/events/${inviteEventId}`)
                }
            }
        } catch (err) {
            // Keep the modal open so the member can see why (e.g. not enough tokens) and act on it.
            setRsvpError(err.response?.data?.message || 'Could not update this invitation. Please try again.')
        } finally {
            setRsvpLoading(false)
        }
    }

    const openInviteFromNotif = async (notif) => {
        if (notif?.id) {
            try {
                await api.post(`/events/notifications/${notif.id}/seen`)
            } catch {
                // ignore
            }
        }
        setPopupNotif(null)
        await Promise.all([loadAssignedEvents(), loadHomeState()])
        if (notif?.eventId) {
            // Prefer latest assigned list after reload for enrollment-type routing.
            try {
                const res = await api.get('/events/my')
                const latest = Array.isArray(res.data) ? res.data : []
                setAssignedEvents(latest)
                const match = latest.find((e) => e.eventId === notif.eventId)
                if (match && isSelectedEnrollment(match)) {
                    await openInvitation(notif.eventId)
                }
            } catch {
                // ignore — OPEN unlock / home-state already refreshed
            }
        }
    }

    const dismissNotif = async (notif) => {
        if (!notif?.id) {
            setPopupNotif(null)
            return
        }
        try {
            await api.post(`/events/notifications/${notif.id}/dismiss`)
        } catch {
            // ignore
        }
        setPopupNotif(null)
        loadHomeState()
    }

    // Classic admin-assigned (SELECTED) invites — keep separate from OPEN unlock flow.
    const selectedEvents = useMemo(
        () => assignedEvents.filter((e) => isSelectedEnrollment(e) && e.rsvpStatus !== 'declined'),
        [assignedEvents],
    )

    const showUnlock = phase === 'UNLOCK' && steps && featured
    const showCountdown = phase === 'COUNTDOWN' && featured
    const showLive = phase === 'LIVE' && featured

    const slotsLeft = featured?.slotsLeftForGender
    const slotsTotal = featured?.slotsTotalForGender || featured?.memberCount || 20
    const slotsFilledPct = slotsTotal > 0
        ? Math.min(100, ((slotsTotal - (slotsLeft ?? Math.max(0, slotsTotal - (featured?.confirmedCount || 0)))) / slotsTotal) * 100)
        : 70

    const lockedCtaLabel = !stepFlags.profileDone
        ? 'Complete Steps 3-4 to Unlock Slot Booking'
        : !stepFlags.tokensReady
            ? `Needs ${tokenCost} tokens to Unlock Slot Booking`
            : 'Book My Slot Now'

    return (
        <>
            <Navbar />
            <div className="user-home-page sp-home">
                <div className="user-home-container sp-home-wrap">
                    <div className="sp-hero">
                        <div className="sp-hero-copy">
                            <p className="sp-hero-kicker">Your Socialpairly Journey</p>
                            <h1 className="sp-hero-title">
                                {getGreeting()}, {user?.displayName || user?.firstName || 'there'} 👋
                            </h1>
                            <p className="sp-hero-meta">
                                {user?.email}
                                {(featured?.participantCode || vipPass?.participantCode) && (
                                    <>
                                        {' • '}
                                        <span>ID: {featured?.participantCode || vipPass?.participantCode}</span>
                                    </>
                                )}
                            </p>
                        </div>
                        <div className="sp-token-wallet">
                            <span className="sp-token-label">Token Wallet</span>
                            <div className="sp-token-row">
                                <Gem size={20} className="sp-token-gem" />
                                <strong>{tokenBalance.toLocaleString()} Tokens</strong>
                            </div>
                            <Link to="/subscriptions" className="sp-token-cta">+ Get Tokens</Link>
                        </div>
                    </div>

                    {loading && (
                        <div className="sp-loading-card">Loading your journey…</div>
                    )}

                    {showPhoneVerifyBanner && (
                        <div className="home-phone-banner" role="region" aria-label="Verify phone number">
                            <div className="home-phone-banner-copy">
                                <div className="home-phone-icon" aria-hidden="true">
                                    <Phone size={20} />
                                </div>
                                <div>
                                    <strong>Verify your mobile number</strong>
                                    <p>
                                        Phone verification is still pending. Confirm your number with a one-time code
                                        to secure your account — you can keep exploring meanwhile.
                                    </p>
                                </div>
                            </div>
                            <div className="home-phone-banner-actions">
                                <button type="button" className="home-btn home-btn-primary" onClick={() => setPhoneOpen(true)}>
                                    Verify Phone
                                </button>
                            </div>
                        </div>
                    )}

                    {!loading && showUnlock && (
                        <div className="sp-unlock-grid">
                            <section className="sp-roadmap">
                                <div className="sp-roadmap-head">
                                    <div>
                                        <h2>Unlock &amp; Book Your Event Slot</h2>
                                        <p>
                                            Follow the guided steps below to load tokens, claim a limited seat,
                                            and unlock your VIP Event Invitation Pass.
                                        </p>
                                    </div>
                                    <span className="sp-step-count">
                                        Step {Math.min(activeStepIndex, 5)} of 5 Active
                                    </span>
                                </div>
                                <div className="sp-progress-track" aria-hidden="true">
                                    <div className="sp-progress-fill" style={{ width: `${progressPct}%` }} />
                                </div>

                                <StepRow
                                    index={1}
                                    title="Account Registered"
                                    description={`Signed up with ${user?.email || 'your email'}`}
                                    status="done"
                                    badge="✓ Completed"
                                />

                                <StepRow
                                    index={2}
                                    title="Verify Phone Number & Email"
                                    description={
                                        stepFlags.phoneVerified
                                            ? `Confirmed ${user?.phoneNumber || 'your number'} via OTP.`
                                            : phoneSkipped
                                                ? 'Still pending — use the Verify Phone banner above anytime. Other steps stay unlocked.'
                                                : 'Confirm your phone via instant OTP to secure your account. This step is optional.'
                                    }
                                    status={
                                        stepFlags.phoneVerified
                                            ? 'done'
                                            : activeStepIndex === 2
                                                ? 'active'
                                                : phoneSkipped
                                                    ? 'pending'
                                                    : 'locked'
                                    }
                                    badge={
                                        stepFlags.phoneVerified
                                            ? '✓ Verified'
                                            : activeStepIndex === 2
                                                ? 'Optional'
                                                : phoneSkipped
                                                    ? 'Pending'
                                                    : 'Step 1 First'
                                    }
                                    action={!stepFlags.phoneVerified && (activeStepIndex === 2 || phoneSkipped) && (
                                        <div className="sp-step-actions">
                                            <button type="button" className="sp-step-cta" onClick={() => setPhoneOpen(true)}>
                                                Verify Now
                                            </button>
                                            {!phoneSkipped && (
                                                <button type="button" className="sp-step-skip" onClick={skipPhoneVerification}>
                                                    Skip for now
                                                </button>
                                            )}
                                        </div>
                                    )}
                                />

                                <StepRow
                                    index={3}
                                    title={`Complete Entire Profile (${stepFlags.profileDone ? '100' : '0'}%)`}
                                    description="Fill in Identity, Lifestyle & Values. Auto-redirects back here when done."
                                    status={stepFlags.profileDone ? 'done' : activeStepIndex === 3 ? 'active' : 'locked'}
                                    badge={stepFlags.profileDone ? '✓ 100% Saved' : activeStepIndex === 3 ? 'Active' : 'Step 2 First'}
                                    action={!stepFlags.profileDone && activeStepIndex === 3 && (
                                        <Link to="/onboarding/identity" className="sp-step-cta">
                                            Complete Profile →
                                        </Link>
                                    )}
                                />

                                <StepRow
                                    index={4}
                                    title="Get Tokens via Subscription Plan"
                                    description={`Choose a plan to load Tokens into your wallet (${tokenCost} Tokens needed per event).`}
                                    status={stepFlags.tokensReady ? 'done' : activeStepIndex === 4 ? 'active' : 'locked'}
                                    badge={stepFlags.tokensReady ? '✓ Ready' : activeStepIndex === 4 ? 'Active' : 'Step 3 First'}
                                    action={(stepFlags.tokensReady || activeStepIndex === 4) && (
                                        <Link
                                            to="/subscriptions"
                                            className={activeStepIndex === 4 && !stepFlags.tokensReady ? 'sp-step-cta' : 'sp-step-link'}
                                        >
                                            {stepFlags.tokensReady ? '+ Top Up' : 'Get Tokens →'}
                                        </Link>
                                    )}
                                />

                                <StepRow
                                    index={5}
                                    title={`Book Event Slot (${tokenCost} Tokens)`}
                                    description="Spend tokens to reserve your slot & unlock your Invitation ID Pass."
                                    status={stepFlags.booked ? 'done' : steps?.canBookSlot ? 'active' : 'locked'}
                                    badge={
                                        stepFlags.booked
                                            ? '✓ Booked'
                                            : steps?.canBookSlot
                                                ? 'Ready'
                                                : `Needs ${tokenCost}`
                                    }
                                    action={steps?.canBookSlot && featured && (
                                        <button type="button" className="sp-step-cta" disabled={booking} onClick={bookSlot}>
                                            {booking ? 'Booking…' : `Book Slot (${tokenCost} 💎)`}
                                        </button>
                                    )}
                                />
                                {bookError && <p className="sp-book-error">{bookError}</p>}
                            </section>

                            <aside className="sp-featured">
                                <div className="sp-featured-hero">
                                    <div className="sp-featured-tags">
                                        <span className="sp-featured-kicker"><Sparkles size={12} /> Featured Curated Event</span>
                                        <span className="sp-featured-price"><Gem size={12} /> {tokenCost} Tokens / Slot</span>
                                    </div>
                                    <h3>{featured?.title || 'Next Level Meet-up Events for Loyal Customers'}</h3>
                                    <p className="sp-featured-meta">
                                        <MapPin size={14} />{' '}
                                        {featured
                                            ? `${featured.venueName}${featured.location ? `, ${featured.location}` : ''} • ${formatDateTime(featured.eventDate, featured.eventTime)}`
                                            : 'Event details appear when published near you'}
                                    </p>
                                </div>

                                <div className="sp-featured-body">
                                    <div className="sp-slots-box">
                                        <div className="sp-slots-head">
                                            <strong>🔥 Limited VIP Slots Available</strong>
                                            <span>
                                                {slotsLeft != null
                                                    ? `${slotsLeft} of ${slotsTotal} Slots Left`
                                                    : `${Math.max(0, slotsTotal - (featured?.confirmedCount || 0))} of ${slotsTotal} Slots Left`}
                                            </span>
                                        </div>
                                        <div className="sp-slots-bar">
                                            <div className="sp-slots-fill" style={{ width: `${slotsFilledPct}%` }} />
                                        </div>
                                    </div>

                                    <div className="sp-fee-rows">
                                        <div className="sp-fee-row">
                                            <span>Slot Entry Fee</span>
                                            <strong>{tokenCost} Tokens</strong>
                                        </div>
                                        <div className="sp-fee-row">
                                            <span>Your Token Balance</span>
                                            <strong className={tokenBalance >= tokenCost ? 'ok' : 'low'}>
                                                {tokenBalance} Tokens
                                            </strong>
                                        </div>
                                        <div className="sp-fee-row">
                                            <span>Reward on Booking</span>
                                            <strong>Official VIP ID Pass 🎟️</strong>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className={`sp-featured-cta ${steps?.canBookSlot ? 'ready' : 'locked'}`}
                                        disabled={!steps?.canBookSlot || booking || !featured}
                                        onClick={bookSlot}
                                    >
                                        {!steps?.canBookSlot && <Lock size={15} />}
                                        {steps?.canBookSlot
                                            ? (booking ? 'Booking…' : 'Book My Slot Now')
                                            : lockedCtaLabel}
                                    </button>
                                </div>
                            </aside>
                        </div>
                    )}

                    {!loading && (showCountdown || showLive) && (
                        <div className="sp-confirmed-only">
                            <aside className="sp-featured sp-featured--confirmed">
                                <div className="sp-featured-hero">
                                    <div className="sp-featured-tags">
                                        <span className="sp-featured-kicker">● Seat Confirmed • VIP Guest</span>
                                        <button type="button" className="sp-open-pass" onClick={() => setPassOpen(true)}>
                                            Open ID Pass
                                        </button>
                                    </div>
                                    <h3>{featured.title}</h3>
                                    <p className="sp-featured-meta">
                                        <MapPin size={14} /> {featured.venueName}
                                        {featured.location ? `, ${featured.location}` : ''}
                                        {' • '}
                                        {formatDateTime(featured.eventDate, featured.eventTime)}
                                    </p>
                                </div>
                                <div className="sp-featured-body">
                                    <div className={`sp-confirmed-row ${showLive ? 'is-live' : ''}`}>
                                        <div className="sp-confirmed-main">
                                            {showCountdown && countdown && !countdown.finished && (
                                                <div className="sp-countdown">
                                                    <span className="sp-countdown-label">Event Starts In</span>
                                                    <div className="sp-countdown-grid">
                                                        <div><strong>{String(countdown.days).padStart(2, '0')}</strong><span>Days</span></div>
                                                        <div><strong>{String(countdown.hours).padStart(2, '0')}</strong><span>Hours</span></div>
                                                        <div><strong>{String(countdown.mins).padStart(2, '0')}</strong><span>Mins</span></div>
                                                        <div><strong>{String(countdown.secs).padStart(2, '0')}</strong><span>Secs</span></div>
                                                    </div>
                                                </div>
                                            )}
                                            {showLive && (
                                                <p className="sp-live-copy">Matching is open. Browse enrolled profiles and send reactions.</p>
                                            )}
                                        </div>
                                        <div className="sp-confirmed-actions">
                                            {showLive ? (
                                                <button type="button" className="sp-featured-cta ready" onClick={() => navigate(`/events/${featured.eventId}`)}>
                                                    <UserSearch size={16} /> Enter Event &amp; Browse Profiles
                                                </button>
                                            ) : (
                                                <button type="button" className="sp-featured-cta ready" onClick={() => setPassOpen(true)}>
                                                    View Event Pass
                                                </button>
                                            )}
                                            <button type="button" className="sp-secondary-btn" onClick={() => setPassOpen(true)}>
                                                Download Pass
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </aside>
                        </div>
                    )}

                    {!loading && selectedEvents.length > 0 && (
                        <div className="home-events-section">
                            <div className="home-events-head">
                                <h3>Your Assigned Events &amp; Matched Groups</h3>
                                <span className="home-events-active">
                                    {selectedEvents.length} Event{selectedEvents.length !== 1 ? 's' : ''} Active
                                </span>
                            </div>

                            {selectedEvents.map((ev) => (
                                <div key={ev.eventId} className="home-event-tile">
                                    <div className="home-event-tile-main">
                                        <div className="home-event-badges">
                                            <span className={`home-event-status ${ev.rsvpStatus}`}>
                                                {statusLabel(ev.rsvpStatus)}
                                            </span>
                                        </div>
                                        <h4 className="home-event-title">{ev.title}</h4>
                                        <div className="home-event-meta">
                                            <span><Calendar size={14} /> {formatDateTime(ev.eventDate, ev.eventTime)}</span>
                                            <span><MapPin size={14} /> {ev.venueName}</span>
                                        </div>
                                    </div>
                                    {ev.rsvpStatus === 'pending' ? (
                                        <button
                                            type="button"
                                            className="home-event-action"
                                            onClick={() => openInvitation(ev.eventId)}
                                        >
                                            View Invitation Details
                                        </button>
                                    ) : (ev.rsvpStatus === 'accepted' || ev.rsvpStatus === 'checked_in') ? (
                                        <button
                                            type="button"
                                            className="home-event-action"
                                            onClick={() => navigate(`/events/${ev.eventId}`)}
                                        >
                                            <UserSearch size={16} /> Enter Event &amp; Browse Profiles
                                        </button>
                                    ) : null}
                                </div>
                            ))}
                        </div>
                    )}

                    {!loading && !showUnlock && !showCountdown && !showLive && selectedEvents.length === 0 && (
                        <div className="coming-soon-card">
                            <p className="coming-soon-text">
                                No event invitations yet — check back after an admin assigns you to a group,
                                or when an open event is published near you.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <VipPassModal
                open={passOpen && !!vipPass}
                pass={vipPass}
                onClose={() => setPassOpen(false)}
                onDone={() => setPassOpen(false)}
            />

            <EventInvitationModal
                open={inviteOpen}
                invitation={invitation}
                loading={inviteLoading || rsvpLoading}
                error={rsvpError}
                onAccept={() => handleRsvp(true)}
                onDecline={() => handleRsvp(false)}
                onClose={() => !rsvpLoading && setInviteOpen(false)}
            />

            {popupNotif && (
                <div className="vip-pass-overlay" role="dialog" aria-modal="true">
                    <div className="vip-pass-modal home-event-popup">
                        <h2>{popupNotif.title}</h2>
                        <p>{popupNotif.body}</p>
                        <div className="vip-pass-actions">
                            {popupNotif.kind === 'EVENT_REMOVED' ? (
                                <button type="button" className="vip-pass-primary" onClick={() => dismissNotif(popupNotif)}>
                                    OK, got it
                                </button>
                            ) : (
                                <>
                                    <button type="button" className="vip-pass-primary" onClick={() => openInviteFromNotif(popupNotif)}>
                                        View Event
                                    </button>
                                    <button type="button" className="vip-pass-secondary" onClick={() => dismissNotif(popupNotif)}>
                                        Dismiss
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <PhoneVerificationModal
                open={phoneOpen}
                onClose={() => setPhoneOpen(false)}
                onVerified={async () => {
                    setPhoneOpen(false)
                    try {
                        localStorage.removeItem(phoneUnlockSkipKey(user?.id))
                    } catch {
                        // ignore
                    }
                    setPhoneSkipped(false)
                    await refreshUser()
                    await loadHomeState()
                }}
            />
            <SiteFooter />
        </>
    )
}
