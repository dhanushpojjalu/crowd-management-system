import { axiosClient } from './axiosClient.js'

export async function login(credentials, signal) {
  const { data } = await axiosClient.post('/api/auth/login', credentials, { signal })
  return data?.token
}
