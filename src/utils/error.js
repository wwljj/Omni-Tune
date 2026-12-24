import { toastError } from './toast'

export const getErrorMessage = (error, fallback = '操作失败') => {
  if (!error) {
    return fallback
  }

  if (typeof error === 'string') {
    return error
  }

  if (error.name === 'RequestError' && error.message) {
    return error.message
  }

  const responseMessage = error.response?.data?.message || error.response?.data?.error

  return responseMessage || error.message || fallback
}

export const showErrorToast = (error, fallback = '操作失败') => {
  const message = getErrorMessage(error, fallback)
  toastError(message)
  return message
}
