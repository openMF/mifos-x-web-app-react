/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import MultiStepForm, { type MultiStepFormStep } from '../MultiStepForm'

/** A step with state of its own, to see whether it gets remounted. */
const Counter = () => {
  const [clicks, setClicks] = useState(0)
  return (
    <button type="button" onClick={() => setClicks(clicks + 1)}>
      Clicked {clicks}
    </button>
  )
}

const Form = ({ insert, ids }: { insert: boolean; ids: boolean }) => {
  const step = (id: string, component = <p>{id}</p>): MultiStepFormStep => ({
    ...(ids ? { id } : {}),
    title: id.toUpperCase(),
    component,
  })
  return (
    <MultiStepForm
      prefix="Form"
      steps={[
        step('first'),
        ...(insert ? [step('inserted')] : []),
        step('second', <Counter />),
        step('third'),
      ]}
      onSubmit={async () => undefined}
    />
  )
}

/** Whether a step's header shows the "done" tick. */
const isDone = (title: string) =>
  !!screen
    .getByRole('button', { name: new RegExp(`^FORM :\\s*${title}$`) })
    .querySelector('.lucide-check')

const next = () =>
  fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0])

describe('MultiStepForm with a step inserted mid-form', () => {
  afterEach(() => {
    cleanup()
  })

  it('does not pass a finished step’s tick to the inserted step', () => {
    const { rerender } = render(<Form insert={false} ids />)
    next()
    next()
    expect(isDone('FIRST')).toBe(true)
    expect(isDone('SECOND')).toBe(true)

    rerender(<Form insert ids />)

    expect(isDone('INSERTED')).toBe(false)
    expect(isDone('SECOND')).toBe(true)
  })

  it('keeps the steps after it mounted', () => {
    const { rerender } = render(<Form insert={false} ids />)
    fireEvent.click(screen.getByRole('button', { name: 'Clicked 0' }))

    rerender(<Form insert ids />)

    expect(screen.getByRole('button', { name: 'Clicked 1' })).toBeTruthy()
  })

  it('still tracks steps without an id by position, as before', () => {
    render(<Form insert={false} ids={false} />)
    next()

    expect(isDone('FIRST')).toBe(true)
    expect(isDone('SECOND')).toBe(false)
  })
})

describe('MultiStepForm with ids on only some steps', () => {
  afterEach(() => {
    cleanup()
  })

  it('does not share a tick between an id and a position', () => {
    render(
      <MultiStepForm
        prefix="Form"
        steps={[
          { id: '2', title: 'FIRST', component: <p>first</p> },
          { title: 'SECOND', component: <p>second</p> },
          // No id, at position 2: the first step's id
          { title: 'THIRD', component: <p>third</p> },
        ]}
        onSubmit={async () => undefined}
      />
    )
    next()

    expect(isDone('FIRST')).toBe(true)
    expect(isDone('THIRD')).toBe(false)
  })
})

describe('MultiStepForm submit', () => {
  afterEach(() => {
    cleanup()
  })

  const renderForm = (onSubmit: () => Promise<void>) => {
    let broken = false
    const steps: MultiStepFormStep[] = [
      {
        title: 'FIRST',
        component: <p>first</p>,
        validate: () => (broken ? 'First is broken' : null),
      },
      { title: 'LAST', component: <p>last</p> },
    ]
    render(<MultiStepForm prefix="Form" steps={steps} onSubmit={onSubmit} />)
    return () => {
      broken = true
    }
  }

  const submit = () =>
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

  it('opens an earlier step that no longer passes instead of submitting', () => {
    const onSubmit = vi.fn(async () => undefined)
    const breakFirst = renderForm(onSubmit)
    next()
    breakFirst()

    submit()

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getAllByText('First is broken').length).toBeGreaterThan(0)
    expect(isDone('FIRST')).toBe(false)
    // Back on the first step, whose footer offers Next rather than Submit
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  it('submits when every step passes', () => {
    const onSubmit = vi.fn(async () => undefined)
    renderForm(onSubmit)
    next()

    submit()

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('blocks clicking forward to a completed step when the current step is invalid', () => {
    let broken = false
    const steps: MultiStepFormStep[] = [
      {
        title: 'FIRST',
        component: <p>first</p>,
        validate: () => (broken ? 'First is broken' : null),
      },
      { title: 'SECOND', component: <p>second</p> },
      { title: 'LAST', component: <p>last</p> },
    ]
    render(
      <MultiStepForm
        prefix="Form"
        steps={steps}
        onSubmit={async () => undefined}
      />
    )
    // Complete FIRST and SECOND so SECOND is marked completed
    next()
    next()
    // Return to FIRST, break it, and try to jump forward to completed SECOND
    fireEvent.click(screen.getByRole('button', { name: /^FORM :\s*FIRST$/ }))
    broken = true
    fireEvent.click(screen.getByRole('button', { name: /^FORM :\s*SECOND$/ }))

    expect(screen.getAllByText('First is broken').length).toBeGreaterThan(0)
    expect(isDone('SECOND')).toBe(true)
  })
})

describe('collapsed steps', () => {
  it('keeps their controls out of reach until they open', () => {
    render(<Form insert={false} ids />)

    // Every step stays mounted, so each has its own Previous button; only
    // the open step's controls may take focus or clicks
    const collapsed = screen
      .getAllByRole('button', { name: /previous/i, hidden: true })
      .map(button => button.closest('[inert]'))
    expect(collapsed.every(Boolean)).toBe(true)

    // Next on the open first step, the only one that is not inert
    const next = screen
      .getAllByRole('button', { name: /next/i, hidden: true })
      .find(button => !button.closest('[inert]'))
    fireEvent.click(next as HTMLElement)
    const open = screen.getByText('Clicked 0').closest('[inert]')
    expect(open).toBeNull()
  })
})
