import { getImageProxyUrl } from '../config/api'

export const getProxyUrl = (url) => getImageProxyUrl(url) || ''
