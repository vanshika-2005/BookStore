import api from './client';
import { API_ENDPOINTS } from './endpoints';
import type {
  AdminBookListParams,
  AdminBookListResponse,
  BookResponse,
  ICommercialBook,
} from './types';

export const adminBooksService = {
  async list(params: AdminBookListParams, signal?: AbortSignal): Promise<AdminBookListResponse> {
    const { data } = await api.get<AdminBookListResponse>(API_ENDPOINTS.adminBooks.list, {
      params,
      signal,
    });
    return data;
  },

  async create(payload: Partial<ICommercialBook>): Promise<BookResponse> {
    const { data } = await api.post<BookResponse>(API_ENDPOINTS.adminBooks.list, payload);
    return data;
  },

  async update(id: string | number, payload: Partial<ICommercialBook>): Promise<BookResponse> {
    const { data } = await api.patch<BookResponse>(
      API_ENDPOINTS.adminBooks.byId(id),
      payload
    );
    return data;
  },

  async remove(id: string | number): Promise<BookResponse> {
    const { data } = await api.delete<BookResponse>(API_ENDPOINTS.adminBooks.byId(id));
    return data;
  },

  async uploadCover(file: File): Promise<{ success: boolean; data?: { url: string }; message?: string }> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post(API_ENDPOINTS.adminBooks.uploadCover, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
};
