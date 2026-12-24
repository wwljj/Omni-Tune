import http from './http'
import { API_BASE_URL } from '../config/api'

const BASE_URL = `${API_BASE_URL}/auth`

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback

const authApi = {
  BASE_URL,

  async getSession() {
    try {
      const response = await http.get(`${BASE_URL}/me`, { withCredentials: true })
      return response.data
    } catch (error) {
      return {
        success: false,
        isLoggedIn: false,
        message: getErrorMessage(error, '获取账号信息失败'),
      }
    }
  },

  async logout() {
    try {
      const response = await http.post(`${BASE_URL}/logout`, null, { withCredentials: true })
      return response.data
    } catch (error) {
      return { success: false, message: getErrorMessage(error, '退出登录失败') }
    }
  },

  async register(payload = {}) {
    const response = await http.post(`${BASE_URL}/register`, payload, { withCredentials: true })
    return response.data
  },

  async login(payload = {}) {
    const response = await http.post(`${BASE_URL}/login`, payload, { withCredentials: true })
    return response.data
  },
}

export default authApi
