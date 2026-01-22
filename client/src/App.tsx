import { useState, type ChangeEvent, type FormEvent } from 'react'
import './App.css'

type ResultRow = {
  id: string
  reportDate: string
  countryCode: string
  metricOne: number | null
  metricTwo: number | null
  notes: string
}

type ApiResponse = {
  data: ResultRow[]
  totalCount: number
  page: number
  pageSize: number
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000'

const countryOptions = [
  { code: 'US', label: 'United States' },
  { code: 'IN', label: 'India' },
  { code: 'AE', label: 'United Arab Emirates' },
  { code: 'SG', label: 'Singapore' },
  { code: 'GB', label: 'United Kingdom' },
]

function formatDate(value: string) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
}

function App() {
  const [formState, setFormState] = useState({
    fromDate: '',
    toDate: '',
    countryCode: '',
  })
  const [results, setResults] = useState<ResultRow[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasQueried, setHasQueried] = useState(false)

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const formIsIncomplete = !formState.fromDate || !formState.toDate || !formState.countryCode

  const handleInputChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = event.target
    setFormState((prev) => ({ ...prev, [name]: value }))
  }

  const fetchResults = async (pageToFetch: number) => {
    if (formIsIncomplete) {
      setError('Please select a date range and country before searching.')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        fromDate: formState.fromDate,
        toDate: formState.toDate,
        countryCode: formState.countryCode,
        page: String(pageToFetch),
        pageSize: String(pageSize),
      })

      const response = await fetch(`${API_BASE_URL}/api/results?${params.toString()}`)

      if (!response.ok) {
        const message = await response.json().catch(() => ({ message: 'Unable to fetch results.' }))
        throw new Error(message?.message ?? 'Unable to fetch results.')
      }

      const payload: ApiResponse = await response.json()
      setResults(payload.data)
      setTotalCount(payload.totalCount)
      setPage(payload.page)
      setHasQueried(true)
    } catch (err) {
      setResults([])
      setHasQueried(true)
      if (err instanceof Error) {
        setError(err.message)
      } else {
        setError('Unexpected error while fetching data.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    fetchResults(1)
  }

  const handlePageChange = (direction: 'next' | 'prev') => {
    const nextPage = direction === 'next' ? page + 1 : page - 1
    if (nextPage < 1 || nextPage > totalPages) return
    fetchResults(nextPage)
  }

  return (
    <div className="app-shell">
      <header>
        <p className="eyebrow">Reporting Console</p>
        <h1>MongoDB query explorer</h1>
        <p className="subtitle">
          Provide a date range and market to instantly inspect reports saved in your MongoDB collection.
        </p>
      </header>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Filters</h2>
            <p>Select the period and country code to scope your results.</p>
          </div>
          <span className="record-count">
            {hasQueried ? `${totalCount.toLocaleString()} records` : 'Awaiting search'}
          </span>
        </div>

        <form className="filters" onSubmit={handleSubmit}>
          <label>
            <span>From date</span>
            <input
              type="date"
              name="fromDate"
              value={formState.fromDate}
              onChange={handleInputChange}
              max={formState.toDate || undefined}
              required
            />
          </label>
          <label>
            <span>To date</span>
            <input
              type="date"
              name="toDate"
              value={formState.toDate}
              onChange={handleInputChange}
              min={formState.fromDate || undefined}
              required
            />
          </label>
          <label>
            <span>Country</span>
            <select
              name="countryCode"
              value={formState.countryCode}
              onChange={handleInputChange}
              required
            >
              <option value="" disabled>
                Select a country
              </option>
              {countryOptions.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.label}
                </option>
              ))}
            </select>
          </label>

          <div className="actions">
            <button type="submit" disabled={loading || formIsIncomplete}>
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel results">
        <div className="panel-header">
          <div>
            <h2>Results</h2>
            <p>Table displays five sample columns. Extend the schema as needed.</p>
          </div>
          <span className="page-pill">
            Page {totalCount === 0 ? 0 : page} / {totalCount === 0 ? 0 : totalPages}
          </span>
        </div>

        {error && <div className="status status-error">{error}</div>}
        {!error && !loading && hasQueried && results.length === 0 && (
          <div className="status">No records found for the selected filters.</div>
        )}
        {!hasQueried && <div className="status">Run a search to view data.</div>}

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Report date</th>
                <th>Country</th>
                <th>Metric one</th>
                <th>Metric two</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {results.map((row) => (
                <tr key={row.id}>
                  <td>{formatDate(row.reportDate)}</td>
                  <td>{row.countryCode || '—'}</td>
                  <td>{row.metricOne ?? '—'}</td>
                  <td>{row.metricTwo ?? '—'}</td>
                  <td className="notes">{row.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <button
            type="button"
            onClick={() => handlePageChange('prev')}
            disabled={loading || page <= 1}
          >
            Previous
          </button>
          <p>
            Showing {(totalCount === 0 ? 0 : (page - 1) * pageSize + 1).toLocaleString()}-
            {Math.min(page * pageSize, totalCount).toLocaleString()} of {totalCount.toLocaleString()}
          </p>
          <button
            type="button"
            onClick={() => handlePageChange('next')}
            disabled={loading || page >= totalPages || results.length === 0}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  )
}

export default App
