import { useEffect, useState } from 'react'
import { BadgeCheck, Coins, Crown, Mail, MapPin, Phone, X } from 'lucide-react'
import api from '../api/axios'
import { getMediaUrl } from '../utils/mediaUrl'
import './AdminUserProfileModal.css'

function formatDate(value) {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return String(value)
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

/**
 * Read-only member profile for admins: personal details, preferences, photos and subscription.
 * `extra` renders event-specific context (RSVP status, tokens spent) above the profile sections.
 */
export default function AdminUserProfileModal({ userId, open, onClose, extra }) {
    const [profile, setProfile] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        if (!open || !userId) return undefined
        let cancelled = false
        setLoading(true)
        setError('')
        setProfile(null)
        api.get(`/admin/users/${userId}/profile`)
            .then((res) => { if (!cancelled) setProfile(res.data) })
            .catch((err) => {
                if (!cancelled) setError(err.response?.data?.message || 'Could not load this profile')
            })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [open, userId])

    useEffect(() => {
        if (!open) return undefined
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [open, onClose])

    if (!open) return null

    const sub = profile?.subscription
    const photos = profile?.photos || []

    return (
        <div className="aup-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Member profile">
            <div className="aup-modal" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="aup-close" onClick={onClose} aria-label="Close profile">
                    <X size={18} />
                </button>

                {loading && <div className="aup-state">Loading profile...</div>}
                {!loading && error && <div className="aup-state aup-state-error">{error}</div>}

                {!loading && profile && (
                    <>
                        <div className="aup-header">
                            <div className="aup-avatar">
                                {profile.profilePhotoUrl ? (
                                    <img src={getMediaUrl(profile.profilePhotoUrl)} alt="" />
                                ) : (
                                    profile.displayName?.[0]?.toUpperCase() || '?'
                                )}
                            </div>
                            <div className="aup-header-info">
                                <div className="aup-name-row">
                                    <h2>{profile.displayName || 'Unnamed member'}</h2>
                                    {profile.verified && (
                                        <span className="aup-chip aup-chip-verified"><BadgeCheck size={13} /> Verified</span>
                                    )}
                                    <span className={`aup-chip ${sub?.subscribed ? 'aup-chip-subscribed' : 'aup-chip-unsubscribed'}`}>
                                        <Crown size={13} /> {sub?.subscribed ? (sub.planName || 'Subscribed') : 'Unsubscribed'}
                                    </span>
                                    {profile.accountDisabled && <span className="aup-chip aup-chip-danger">Account disabled</span>}
                                </div>
                                <div className="aup-meta">
                                    <span>User ID: {profile.userId}</span>
                                    {[profile.age != null ? `${profile.age} yrs` : null, profile.gender].filter(Boolean).length > 0 && (
                                        <span>{[profile.age != null ? `${profile.age} yrs` : null, profile.gender].filter(Boolean).join(' • ')}</span>
                                    )}
                                    {profile.location && <span><MapPin size={13} /> {profile.location}</span>}
                                </div>
                                <div className="aup-meta">
                                    {profile.email && (
                                        <span>
                                            <Mail size={13} /> {profile.email}
                                            <em className={profile.emailVerified ? 'ok' : 'warn'}>
                                                {profile.emailVerified ? 'verified' : 'not verified'}
                                            </em>
                                        </span>
                                    )}
                                    {profile.phoneNumber && (
                                        <span>
                                            <Phone size={13} /> {profile.phoneNumber}
                                            <em className={profile.phoneVerified ? 'ok' : 'warn'}>
                                                {profile.phoneVerified ? 'verified' : 'not verified'}
                                            </em>
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="aup-body">
                            <div className="aup-cards">
                                <div className="aup-card">
                                    <label>Subscribed plan</label>
                                    <p>{sub?.subscribed ? (sub.planName || 'Active plan') : 'No active plan'}</p>
                                    {sub?.subscribed && (
                                        <small>
                                            {sub.status} • valid till {formatDate(sub.currentPeriodEnd)}
                                            {sub.tokensIncluded ? ` • ${sub.tokensIncluded} tokens included` : ''}
                                        </small>
                                    )}
                                </div>
                                <div className="aup-card">
                                    <label>Token wallet</label>
                                    <p><Coins size={15} /> {profile.userTokens ?? 0} tokens</p>
                                    <small>Member since {formatDate(profile.memberSince)}</small>
                                </div>
                                {extra}
                            </div>

                            <div className="aup-section">
                                <h3>Photos &amp; media</h3>
                                {photos.length === 0 ? (
                                    <p className="aup-empty">No photos uploaded yet.</p>
                                ) : (
                                    <div className="aup-photos">
                                        {photos.map((m) => (
                                            <a
                                                key={m.id ?? m.url}
                                                className="aup-photo"
                                                href={getMediaUrl(m.url)}
                                                target="_blank"
                                                rel="noreferrer"
                                                title={m.caption || ''}
                                            >
                                                {m.mediaType === 'VIDEO' ? (
                                                    <video src={getMediaUrl(m.url)} muted preload="metadata" />
                                                ) : (
                                                    <img src={getMediaUrl(m.url)} alt={m.caption || ''} loading="lazy" />
                                                )}
                                                {m.status && m.status !== 'APPROVED' && (
                                                    <span className={`aup-photo-status ${m.status.toLowerCase()}`}>{m.status}</span>
                                                )}
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {(profile.sections || []).map((section) => (
                                <div key={section.title} className="aup-section">
                                    <h3>{section.title}</h3>
                                    <dl className="aup-fields">
                                        {section.fields.map((f) => (
                                            <div key={`${section.title}-${f.label}`} className="aup-field">
                                                <dt>{f.label}</dt>
                                                <dd>{f.value}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
