import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.PROD ? '' : import.meta.env.VITE_API_URL,
  timeout: 12000,
  withCredentials: true,
  headers: {
    post: { 'X-Resumr-Request': '1' },
    put: { 'X-Resumr-Request': '1' },
    delete: { 'X-Resumr-Request': '1' },
  },
})

// A cold service can return an HTML loading page with HTTP 200.
api.interceptors.response.use(response => {
  const type = response.headers['content-type'] || ''
  if (type.includes('application/json') || (response.config.responseType === 'blob' && type.includes('application/pdf'))) {
    return response
  }
  throw Object.assign(new Error('Unexpected API response'), { code: 'BACKEND_STARTING' })
})

export async function getHealth(signal) {
  const { data } = await api.get('/api/health', { signal, timeout: 75000 })
  if (!data?.success || typeof data.message !== 'string') {
    throw new Error('Unexpected health response')
  }
  return data.message
}

export function errorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message
  if (['ECONNABORTED', 'BACKEND_STARTING'].includes(error.code) || [502, 503, 504].includes(error.response?.status)) {
    return 'Resumr may be starting up. Wait a minute and check your saved records before retrying.'
  }
  return 'Could not reach Resumr. Check your connection and try again.'
}

export function careerApi(accountId) {
  const headers = { 'X-Resumr-Account': accountId }
  return {
    dashboard: signal => api.get('/api/applications/dashboard', { headers, signal }),
    applications: (params, signal) => api.get('/api/applications', { headers, params, signal }),
    application: (id, signal) => api.get('/api/applications/' + id, { headers, signal }),
    activity: (id, page, signal) => api.get('/api/applications/' + id + '/activity', { headers, params: { page }, signal }),
    track: fields => api.post('/api/applications', fields, { headers }),
    change: ({ _id, revision }, path, data, method = 'put') => api.request({
      url: '/api/applications/' + _id + path, headers, method, data: { ...data, revision },
    }),
    snapshot: (path, signal) => api.get('/api/applications/' + path, { headers, signal }),
    copySnapshot: path => api.post('/api/applications/' + path + '/copy', {}, { headers }),
    verifications: signal => api.get('/api/verifications', { headers, signal }),
    verification: (id, signal) => api.get('/api/verifications/' + id, { headers, signal }),
    verificationStatus: (id, signal) => api.get('/api/verifications/' + id + '/status', { headers, signal }),
    verify: (fields, parentId) => api.post('/api/verifications' + (parentId ? '/' + parentId + '/reverify' : ''), fields, { headers }),
    deleteVerification: id => api.delete('/api/verifications/' + id, { headers }),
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
    async exportPdf(id, options, onDownloadProgress, snapshot) {
      try {
        return await api.post((snapshot ? '/api/applications/' + snapshot : '/api/resumes/' + id) + '/pdf', options,
          { headers, timeout: 35000, responseType: 'blob', onDownloadProgress })
      } catch (error) {
        if (error.response?.data instanceof Blob && error.response.data.type.includes('application/json')) {
          error.response.data = JSON.parse(await error.response.data.text())
        }
        throw error
      }
    },
    getResume: (id, signal) => api.get('/api/resumes/' + id, { headers, signal }),
    generate: (fields, id) => api.post(id ? '/api/resumes/' + id + '/regenerate' : '/api/resumes/generate',
      fields, { headers, timeout: 35000 }),
    renameResume: (id, title) => api.put('/api/resumes/' + id, { title }, { headers }),
    confirmResume: id => api.put('/api/resumes/' + id + '/confirm', { confirmed: true }, { headers }),
    deleteResume: id => api.delete('/api/resumes/' + id, { headers }),
    createResume: draft => api.post('/api/resumes', draft, { headers }),
  }
}
