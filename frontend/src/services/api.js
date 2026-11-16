import axios from 'axios'
import { TOKEN_STORAGE_KEY, useAuthStore } from '@/stores/auth'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '',
})

api.interceptors.request.use(async (config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function installAuthInterceptor(router) {
  return api.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (error.response?.status === 401 && error.config?.url !== '/token/') {
        useAuthStore().logout()
        const route = router.currentRoute.value
        if (route.name !== 'login') {
          await router.replace({ name: 'login', query: { redirect: route.fullPath } })
        }
      }
      return Promise.reject(error)
    },
  )
}

export default api
