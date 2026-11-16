export function apiErrorMessage(error, fallback) {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail)) {
    const messages = detail
      .filter((item) => typeof item?.msg === 'string')
      .map((item) => {
        const field = (item.loc ?? []).filter((part) => part !== 'body').join('.')
        return field ? `${field.replaceAll('_', ' ')}: ${item.msg}` : item.msg
      })
    if (messages.length) return messages.join('\n')
  }
  return fallback
}
