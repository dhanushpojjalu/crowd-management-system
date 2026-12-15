import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryContent } from '../components/common/QueryContent.jsx'

const pending = { isPending: true }
const successful = { isSuccess: true }
const slowMessage = 'Loading is taking longer than expected...'

afterEach(() => vi.useRealTimers())

function Panels({ showDwell = false, footfall = pending }) {
  return (
    <>
      <section aria-label="Footfall"><QueryContent query={footfall} label="footfall">0 entries</QueryContent></section>
      {showDwell && <section aria-label="Dwell"><QueryContent query={pending} label="dwell" /></section>}
    </>
  )
}

describe('analytics loading feedback', () => {
  it('starts the five-second wait separately and shows a late zero result while another panel is loading', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Panels />)
    const footfall = within(screen.getByRole('region', { name: 'Footfall' }))
    act(() => vi.advanceTimersByTime(4_000))
    rerender(<Panels showDwell />)
    const dwell = within(screen.getByRole('region', { name: 'Dwell' }))
    act(() => vi.advanceTimersByTime(999))
    expect(footfall.getByRole('status')).toHaveTextContent('Loading footfall…')
    act(() => vi.advanceTimersByTime(1))
    expect(footfall.getByRole('status')).toHaveTextContent(slowMessage)
    expect(dwell.getByRole('status')).toHaveTextContent('Loading dwell…')

    act(() => vi.advanceTimersByTime(11_000))
    rerender(<Panels showDwell footfall={successful} />)
    expect(footfall.getByText('0 entries')).toBeInTheDocument()
    expect(dwell.getByRole('status')).toHaveTextContent(slowMessage)
  })

  it('clears loading timers when a request settles or the panel unmounts', () => {
    vi.useFakeTimers()
    const { rerender, unmount } = render(<Panels showDwell />)
    expect(vi.getTimerCount()).toBe(2)
    rerender(<Panels showDwell footfall={successful} />)
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ends loading on timeout and restarts the five-second window for manual retry', () => {
    vi.useFakeTimers()
    const refetch = vi.fn()
    const { rerender } = render(<QueryContent query={pending} label="visitor records" />)
    act(() => vi.advanceTimersByTime(30_000))
    const error = { isError: true, error: { kind: 'timeout', message: 'Unable to load data. Please try again.' }, refetch }
    rerender(<QueryContent query={error} label="visitor records" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load data. Please try again.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry visitor records' }))
    expect(refetch).toHaveBeenCalledOnce()
    rerender(<QueryContent query={{ ...error, isFetching: true }} label="visitor records" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading visitor records…')
    act(() => vi.advanceTimersByTime(5_000))
    expect(screen.getByRole('status')).toHaveTextContent(slowMessage)
  })
})
