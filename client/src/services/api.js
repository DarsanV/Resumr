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
    listAnalyses: signal => api.get('/api/job-analyses', { headers, signal }),
    getAnalysis: id => api.get('/api/job-analyses/' + id, { headers }),
    importJob: url => api.post('/api/job-analyses/extract', { url }, { headers }),
    analyze: (job, id) => id
      ? api.put('/api/job-analyses/' + id, job, { headers, timeout: 35000 })
      : api.post('/api/job-analyses', job, { headers, timeout: 35000 }),
    deleteAnalysis: id => api.delete('/api/job-analyses/' + id, { headers }),
    getProfile: signal => api.get('/api/profile', { headers, signal }),
    saveProfile: profile => api.put('/api/profile', profile, { headers }),
    deleteProfile: () => api.delete('/api/profile', { headers }),
    getResumes: signal => api.get('/api/resumes', { headers, signal }),
    getVersions: (series, signal) => api.get('/api/resumes', { headers, signal, params: { series } }),
    saveEdits: (id, edits, revision) => api.put('/api/resumes/' + id + '/editor', { ...edits, revision }, { headers }),
    copyResume: (id, revision, mode, edits) => api.post('/api/resumes/' + id + '/duplicate',
      { revision, mode, edits }, { headers }),
    saveVersion: (id, revision, requestId) => api.post('/api/resumes/' + id + '/versions',
      { revision, requestId, confirmed: true }, { headers }),
    rewrite: (id, passage) => api.post('/api/resumes/' + id + '/rewrite', passage, { headers, timeout: 35000 }),
    getResume: (id, signal) => api.get('/api/resumes/' + id, { headers, signal }),
    generate: (fields, id) => api.post(id ? '/api/resumes/' + id + '/regenerate' : '/api/resumes/generate',
      fields, { headers, timeout: 35000 }),
    renameResume: (id, title) => api.put('/api/resumes/' + id, { title }, { headers }),
    confirmResume: id => api.put('/api/resumes/' + id + '/confirm', { confirmed: true }, { headers }),
    deleteResume: id => api.delete('/api/resumes/' + id, { headers }),
    createResume: draft => api.post('/api/resumes', draft, { headers }),
  }
}
