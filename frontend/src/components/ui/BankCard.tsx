import { StatusBadge } from '@/components/ui/StatusBadge'
import { formatDate } from '@/lib/format'
import type { Card } from '@/types/bank'

export function BankCard({
  card,
  selected,
  onClick,
}: {
  card: Card
  selected?: boolean
  onClick?: () => void
}) {
  const variant =
    card.status === 'blocked'
      ? 'blocked'
      : card.status === 'frozen'
        ? 'frozen'
        : card.type === 'credit'
          ? 'credit'
          : 'debit'

  return (
    <div
      className={`bank-card ${variant}${selected ? ' is-selected' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
    >
      <div className="bank-card-row">
        <span className="bank-card-brand-wrap">
          <img src="/omonbank-mark.png" alt="" className="bank-card-mark" />
          <span className="bank-card-brand">OmonBank</span>
        </span>
        <StatusBadge status={card.status} />
      </div>

      <div className="bank-card-mid">
        <svg width="38" height="28" viewBox="0 0 38 28" aria-hidden="true">
          <rect x="1" y="1" width="36" height="26" rx="5" fill="#D4AF6A" stroke="#9B7736" strokeWidth="1.2" />
          <path d="M1 10h12M25 10h12M1 18h12M25 18h12M13 1v26M25 1v26" stroke="#9B7736" strokeWidth="1" opacity="0.7" />
        </svg>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" opacity="0.65" aria-hidden="true">
          <path d="M8.5 16.5a6.5 6.5 0 0 1 0-9" />
          <path d="M12.5 19a10 10 0 0 1 0-14" />
          <path d="M16.5 21a13.5 13.5 0 0 1 0-18" />
        </svg>
      </div>

      <div className="bank-card-number">{card.masked_number}</div>

      <div className="bank-card-row">
        <div>
          <div className="bank-card-meta">Account</div>
          <div className="mono" style={{ fontSize: '0.82rem' }}>{card.account_no}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="bank-card-meta" style={{ textTransform: 'capitalize' }}>
            {card.type} {card.form}
          </div>
          <div style={{ fontSize: '0.82rem' }}>Expires {formatDate(card.expiry_date)}</div>
        </div>
      </div>
    </div>
  )
}
