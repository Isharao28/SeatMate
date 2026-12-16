import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import { getEvents } from '../services/eventService';
import { EVENT_CATEGORIES, getErrorMessage } from '../utils/formatters';
import { EventCard } from '../components/EventCard';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export const EventsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [category, setCategory] = useState(() => searchParams.get('category') || 'All');
  const [date, setDate] = useState(() => searchParams.get('date') || '');
  const [sort, setSort] = useState(() => searchParams.get('sort') || 'date_asc');
  const [page, setPage] = useState(() => Number(searchParams.get('page')) || 1);

  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSearch(searchParams.get('search') || '');
    setCategory(searchParams.get('category') || 'All');
    setDate(searchParams.get('date') || '');
    setSort(searchParams.get('sort') || 'date_asc');
    setPage(Number(searchParams.get('page')) || 1);
  }, [searchParams]);

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getEvents({
        search: searchParams.get('search') || '',
        category: searchParams.get('category') || 'All',
        date: searchParams.get('date') || '',
        sort: searchParams.get('sort') || 'date_asc',
        page: Number(searchParams.get('page')) || 1,
        limit: 9,
      });
      setEvents(data.events || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch events.'));
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const applyFilters = (overrides = {}) => {
    const next = {
      search: overrides.search !== undefined ? overrides.search : search.trim(),
      category: overrides.category !== undefined ? overrides.category : category,
      date: overrides.date !== undefined ? overrides.date : date,
      sort: overrides.sort !== undefined ? overrides.sort : sort,
      page: overrides.page !== undefined ? overrides.page : 1,
    };

    const params = new URLSearchParams();
    if (next.search) params.set('search', next.search);
    if (next.category && next.category !== 'All') params.set('category', next.category);
    if (next.date) params.set('date', next.date);
    if (next.sort && next.sort !== 'date_asc') params.set('sort', next.sort);
    if (next.page > 1) params.set('page', String(next.page));
    setSearchParams(params);
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setDate('');
    setSort('date_asc');
    setPage(1);
    setSearchParams(new URLSearchParams());
  };

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Browse Events</h1>
          <p className="section-subtitle">
            Filter by category, date, or keyword to find your next live experience.
          </p>
        </div>
        <span className="badge badge-purple">{pagination.total || 0} events found</span>
      </div>

      <form
        className="card filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters({ page: 1 });
        }}
      >
        <div className="form-group">
          <label htmlFor="events-search" className="form-label">
            Search Title or Venue
          </label>
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              id="events-search"
              type="search"
              className="form-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search events or venues..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="events-category" className="form-label">
            Category
          </label>
          <select
            id="events-category"
            className="form-select"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              applyFilters({ category: e.target.value, page: 1 });
            }}
          >
            <option value="All">All Categories</option>
            {EVENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="events-date" className="form-label">
            Date
          </label>
          <input
            id="events-date"
            type="date"
            className="form-input"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              applyFilters({ date: e.target.value, page: 1 });
            }}
          />
        </div>

        <div className="form-group">
          <label htmlFor="events-sort" className="form-label">
            Sort By
          </label>
          <select
            id="events-sort"
            className="form-select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              applyFilters({ sort: e.target.value, page: 1 });
            }}
          >
            <option value="date_asc">Date: Soonest First</option>
            <option value="date_desc">Date: Latest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="title_asc">Title: A–Z</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary">
            Apply
          </button>
          <button type="button" className="btn btn-outline" onClick={resetFilters} title="Reset filters">
            <RotateCcw size={16} />
          </button>
        </div>
      </form>

      {loading && <LoadingSpinner message="Loading events..." />}
      {!loading && error && <ErrorBanner message={error} onRetry={loadEvents} />}
      {!loading && !error && events.length === 0 && (
        <EmptyState
          title="No matching events found"
          description="Try clearing a filter or searching with another event title or venue."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      )}

      {!loading && !error && events.length > 0 && (
        <>
          <div className="events-grid">
            {events.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                marginTop: 32,
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!pagination.hasPrevPage}
                onClick={() => applyFilters({ page: page - 1 })}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!pagination.hasNextPage}
                onClick={() => applyFilters({ page: page + 1 })}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

