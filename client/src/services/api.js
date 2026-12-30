import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 12000,
  withCredentials: true,
  headers: {
    post: { 'X-Resumr-Request': '1' },
    put: { 'X-Resumr-Request': '1' },
    delete: { 'X-Resumr-Request': '1' },
  },
})

export async function getHealth(signal) {
  const { data } = await api.get('/api/health', { signal })
  if (!data?.success || typeof data.message !== 'string') {
    throw new Error('Unexpected health response')
  }
  return data.message
}

export function errorMessage(error) {
  return error.response?.data?.message || 'Could not reach Resumr. Check your connection and try again.'
}

export function careerApi(accountId) {
  const headers = { 'X-Resumr-Account': accountId }
  return {
    getProfile: signal => api.get('/api/profile', { headers, signal }),
    saveProfile: profile => api.put('/api/profile', profile, { headers }),
    deleteProfile: () => api.delete('/api/profile', { headers }),
    getResumes: signal => api.get('/api/resumes', { headers, signal }),
    createResume: draft => api.post('/api/resumes', draft, { headers }),
  }
}
