import { useMemo } from 'react';
import { Seat } from './Seat';
import { formatCurrency } from '../utils/formatters';

export const SeatGrid = ({
  seats = [],
  selectedSeatIds = [],
  onToggleSeat,
  screenLabel = 'MAIN STAGE / SCREEN',
  disabled = false,
}) => {
  const groupedRows = useMemo(() => {
    const map = new Map();
    for (const seat of seats) {
      if (!map.has(seat.row)) {
        map.set(seat.row, []);
      }
      map.get(seat.row).push(seat);
    }
    return [...map.entries()];
  }, [seats]);

  const tierPrices = useMemo(() => {
    const tiers = new Map();
    for (const seat of seats) {
      if (!tiers.has(seat.category)) {
        tiers.set(seat.category, seat.price);
      }
    }
    return tiers;
  }, [seats]);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  return (
    <div className="card seat-stage-card">
      <div className="stage-indicator">{screenLabel}</div>

      <div className="seat-legend" aria-label="Seat status legend">
        <span className="legend-item">
          <span className="legend-swatch legend-available" />
          Available
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-selected" />
          Selected / Your Hold
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-held" />
          Held by Others
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-booked" />
          Booked
        </span>
      </div>

      {tierPrices.size > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 12,
            marginBottom: 20,
            fontSize: '0.82rem',
          }}
        >
          {tierPrices.has('vip') && (
            <span className="badge badge-purple">
              VIP: {formatCurrency(tierPrices.get('vip'))}
            </span>
          )}
          {tierPrices.has('premium') && (
            <span className="badge badge-teal">
              Premium: {formatCurrency(tierPrices.get('premium'))}
            </span>
          )}
          {tierPrices.has('standard') && (
            <span className="badge badge-slate">
              Standard: {formatCurrency(tierPrices.get('standard'))}
            </span>
          )}
        </div>
      )}

      <div className="seat-grid-scroll">
        <div className="seat-rows" role="group" aria-label="Venue seat map">
          {groupedRows.map(([rowLetter, rowSeats]) => (
            <div key={rowLetter} className="seat-row">
              <span className="seat-row-label">{rowLetter}</span>
              {rowSeats.map((seat) => (
                <Seat
                  key={seat._id}
                  seat={seat}
                  isSelected={selectedSet.has(seat._id)}
                  onToggle={onToggleSeat}
                  disabled={disabled}
                />
              ))}
              <span className="seat-row-label">{rowLetter}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

