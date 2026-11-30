import axios from 'axios';
export const origin = import.meta.env.VITE_API_ORIGIN?.replace(/\/$/, '') ?? '';
export const apiUrl = path => origin + '/api' + path;
const client = axios.create({ baseURL: apiUrl(''), withCredentials: true, timeout: 30000 });
export async function request(path, { method = 'GET', data, signal } = {}) {
  try {
    const response = await client.request({ url: path, method, data, signal });
    return response.data.data;
  } catch (error) {
    const translated = new Error(error.response?.data?.error?.message ??
      (error.code === 'ERR_CANCELED' ? 'Request canceled.' : 'SkillDevz could not be reached. Try again in a moment.'));
    translated.status = error.response?.status;
    throw translated;
  }
}
export const post = (path, data) => request(path, { method: 'POST', data });
export const patch = (path, data) => request(path, { method: 'PATCH', data });
