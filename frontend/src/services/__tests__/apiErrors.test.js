import { describe, expect, it } from 'vitest'
import { apiErrorMessage } from '../apiErrors'

describe('FastAPI error messages', () => {
  it('shows HTTPException details', () => {
    expect(apiErrorMessage({
      response: { data: { detail: 'Incorrect username or password' } },
    }, 'Failed')).toBe('Incorrect username or password')
  })

  it('renders validation errors with field names instead of object strings', () => {
    expect(apiErrorMessage({
      response: { data: { detail: [
        { loc: ['body', 'height_cm'], msg: 'Input should be a valid integer' },
        { loc: ['body', 'goals', 0], msg: 'Invalid goal' },
      ] } },
    }, 'Failed')).toBe('height cm: Input should be a valid integer\ngoals.0: Invalid goal')
  })

  it.each([new Error('Network Error'), {}, { response: { data: '<html>Error</html>' } }])(
    'uses a readable fallback for other failures', (error) => {
      expect(apiErrorMessage(error, 'Please try again.')).toBe('Please try again.')
    },
  )
})
