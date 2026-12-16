import { formatCurrency } from '../utils/formatters';

export const Seat = ({ seat, isSelected, onToggle, disabled }) => {
  const isBooked = seat.status === 'booked';
  const isHeldByOther = seat.status === 'held' && !seat.isHeldByCurrentUser;
  const isSelectedState = isSelected || (seat.status === 'held' && seat.isHeldByCurrentUser);

  let stateClass = 'seat-available';
  let stateLabel = 'Available';

  if (isBooked) {
    stateClass = 'seat-booked';
    stateLabel = 'Booked';
  } else if (isHeldByOther) {
    stateClass = 'seat-held';
    stateLabel = 'Temporarily held';
  } else if (isSelectedState) {
    stateClass = 'seat-selected';
    stateLabel = seat.isHeldByCurrentUser ? 'Held by you' : 'Selected';
  }

  const isClickable = !disabled && !isBooked && !isHeldByOther;

  return (
    <button
      type="button"
      className={`seat-btn ${stateClass}`}
      onClick={() => isClickable && onToggle(seat)}
      disabled={!isClickable}
      aria-pressed={isSelectedState}
      aria-label={`Seat ${seat.seatNumber}, Row ${seat.row}, ${seat.category}, ${formatCurrency(
        seat.price
      )}, ${stateLabel}`}
      title={`${seat.seatNumber} • ${seat.category.toUpperCase()} • ${formatCurrency(
        seat.price
      )} (${stateLabel})`}
    >
      {seat.seatNumber}
      {seat.category === 'vip' && <span className="seat-tier-dot seat-tier-vip" aria-hidden="true" />}
      {seat.category === 'premium' && (
        <span className="seat-tier-dot seat-tier-premium" aria-hidden="true" />
      )}
    </button>
  );
};

