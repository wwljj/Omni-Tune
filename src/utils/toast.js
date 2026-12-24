export function toast(message, type = 'info', duration = 3000) {
  const event = new CustomEvent('toast', {
    detail: {
      message,
      type,
      duration,
    },
  })
  window.dispatchEvent(event)
}

export function toastSuccess(message, duration = 3000) {
  toast(message, 'success', duration)
}

export function toastError(message, duration = 3000) {
  toast(message, 'error', duration)
}

export function toastWarning(message, duration = 3000) {
  toast(message, 'warning', duration)
}

export function toastInfo(message, duration = 3000) {
  toast(message, 'info', duration)
}
