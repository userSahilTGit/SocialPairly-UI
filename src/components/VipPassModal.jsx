import { CalendarDays, Check, Copy, Download, Gem, MapPin, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { getMediaUrl } from '../utils/mediaUrl'
import { downloadVipPass } from '../utils/downloadVipPass'
import './VipPassModal.css'

function formatEventWhen(dateStr, timeStr) {
  if (!dateStr) return ''
  const time = timeStr ? String(timeStr).slice(0, 5) : ''
  try {
    const d = new Date(`${dateStr}T${time || '00:00'}:00`)
    const day = d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    const clock = time
      ? d.toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' })
      : ''
    return clock ? `${day} • ${clock}` : day
  } catch {
    return `${dateStr}${time ? ` • ${time}` : ''}`
  }
}

function BrandMark() {
  return (
    <svg className="vip-pass-brand-mark" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="vipBrandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#db2777" />
        </linearGradient>
      </defs>
      <path
        fill="url(#vipBrandGrad)"
        d="M12 21s-6.5-4.2-9.2-8.1C1 10.5 1.4 7.2 4 5.6c2.1-1.3 4.6-.6 6 1.2C11.4 5 13.9 4.3 16 5.6c2.6 1.6 3 4.9 1.2 7.3C18.5 16.8 12 21 12 21z"
      />
    </svg>
  )
}

export default function VipPassModal({ open, pass, onClose, onDone }) {
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const previewRef = useRef(null)

  if (!open || !pass) return null

  const photoSrc = getMediaUrl(pass.photoUrl)
  const venueLine = [pass.venueName, pass.location].filter(Boolean).join(', ')
  const safeName = (pass.displayName || 'guest').replace(/[^\w.-]+/g, '-').toLowerCase()

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(pass.passCode || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  const downloadPass = async () => {
    if (downloading) return
    setDownloading(true)
    setDownloadError('')
    try {
      await downloadVipPass(previewRef.current, `socialpairly-vip-pass-${safeName}`)
    } catch (err) {
      setDownloadError(err?.message || 'Could not download pass')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="vip-pass-overlay" role="dialog" aria-modal="true" aria-labelledby="vip-pass-heading">
      <div className="vip-pass-modal">
        <div className="vip-pass-top">
          <div className="vip-pass-heading-row">
            <BrandMark />
            <h2 id="vip-pass-heading" className="vip-pass-title">Socialpairly VIP Pass</h2>
          </div>
          <button type="button" className="vip-pass-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="vip-pass-preview" ref={previewRef}>
          <div className="vip-pass-hero">
            <span className="vip-pass-badge">
              <span className="vip-pass-badge-dot" aria-hidden="true" />
              Official Event Entry Pass
            </span>

            <div className="vip-pass-photo-wrap">
              {photoSrc ? (
                <img
                  className="vip-pass-photo"
                  src={photoSrc}
                  alt=""
                  crossOrigin="anonymous"
                />
              ) : (
                <div className="vip-pass-photo vip-pass-photo--fallback" aria-hidden="true">
                  {(pass.displayName || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <span className="vip-pass-verified">
                <Check size={12} strokeWidth={3} /> Verified
              </span>
            </div>

            <h3 className="vip-pass-name">{pass.displayName}</h3>
            <p className="vip-pass-member">
              Member ID: {pass.participantCode} • {pass.membershipLabel || 'VIP Guest'}
            </p>
          </div>

          <div className="vip-pass-body">
            <div className="vip-pass-meta-row">
              <span className="vip-pass-admit">Admit One • Confirmed Seat</span>
              <span className="vip-pass-tokens">
                {pass.tokensRedeemed || 0} <Gem size={12} /> Redeemed
              </span>
            </div>

            <p className="vip-pass-event">{pass.eventTitle}</p>

            <div className="vip-pass-logistics">
              <p>
                <CalendarDays size={14} />
                <span>{formatEventWhen(pass.eventDate, pass.eventTime)}</span>
              </p>
              {venueLine && (
                <p>
                  <MapPin size={14} />
                  <span>{venueLine}</span>
                </p>
              )}
            </div>

            <div className="vip-pass-code-box">
              <div>
                <span className="vip-pass-code-label">Invitation Pass Code</span>
                <strong className="vip-pass-code-value">{pass.passCode}</strong>
              </div>
              <button type="button" className="vip-pass-copy" onClick={copyCode}>
                <Copy size={14} /> {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        {downloadError && <p className="vip-pass-download-error">{downloadError}</p>}

        <div className="vip-pass-actions">
          <button type="button" className="vip-pass-primary" onClick={downloadPass} disabled={downloading}>
            <Download size={16} />
            {downloading ? 'Preparing…' : 'Download Pass'}
          </button>
          <button type="button" className="vip-pass-secondary" onClick={onDone || onClose}>
            Done &amp; View Countdown
          </button>
        </div>
      </div>
    </div>
  )
}
