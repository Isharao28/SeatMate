import { CheckCircle2, Clock, Lock, Trash2 } from 'lucide-react';
import { formatCountdown, formatCurrency } from '../utils/formatters';

export const BookingSummary = ({
  selectedSeats = [],
  activeHold = null,
  remainingSeconds = 0,
  isAuthenticated = false,
  submittingHold = false,
  confirmingBooking = false,
  releasingHold = false,
  onHoldSeats,
  onConfirmBooking,
  onReleaseHold,
  onClearSelection,
}) => {
  const displaySeats = activeHold ? activeHold.seats : selectedSeats;
  const totalAmount = displaySeats.reduce((sum, seat) => sum + Number(seat.price || 0), 0);

  return (
    <aside className="card summary-card" aria-label="Seat selection summary">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 16,
        }}
      >
        <h3>Booking Summary</h3>
        {activeHold && (
          <span className="badge badge-orange">
            <Clock size={13} />
            Hold: {formatCountdown(remainingSeconds)}
          </span>
        )}
      </div>

      {activeHold && (
        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          <Lock size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Your seats are temporarily locked for{' '}
            <strong>{formatCountdown(remainingSeconds)}</strong>. Confirm before the timer expires.
          </div>
        </div>
      )}

      {displaySeats.length === 0 ? (
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', marginBottom: 18 }}>
          Select one or more green seats from the seating chart to begin your reservation (up to 10
          seats per booking).
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          {displaySeats.map((seat) => (
            <div
              key={seat._id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-muted)',
              }}
            >
              <div>
                <strong>{seat.seatNumber}</strong>{' '}
                <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  (Row {seat.row} &bull; {seat.category.toUpperCase()})
                </span>
              </div>
              <strong>{formatCurrency(seat.price)}</strong>
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: 14,
          marginBottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          Total ({displaySeats.length} {displaySeats.length === 1 ? 'seat' : 'seats'})
        </span>
        <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--purple-700)' }}>
          {formatCurrency(totalAmount)}
        </span>
      </div>

      {!activeHold ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={displaySeats.length === 0 || submittingHold}
            onClick={onHoldSeats}
          >
            {submittingHold
              ? 'Locking Seats...'
              : isAuthenticated
              ? 'Reserve Selected Seats (5-Min Hold)'
              : 'Sign In to Reserve Seats'}
          </button>

          {displaySeats.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onClearSelection}>
              Clear Selection
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="btn btn-teal btn-lg"
            disabled={confirmingBooking || releasingHold || remainingSeconds <= 0}
            onClick={onConfirmBooking}
          >
            <CheckCircle2 size={18} />
            {confirmingBooking ? 'Confirming Booking...' : 'Confirm Booking'}
          </button>

          <button
            type="button"
            className="btn btn-danger-outline btn-sm"
            disabled={confirmingBooking || releasingHold}
            onClick={onReleaseHold}
          >
            <Trash2 size={15} />
            {releasingHold ? 'Releasing Hold...' : 'Release Hold & Pick Different Seats'}
          </button>
        </div>
      )}
    </aside>
  );
};

