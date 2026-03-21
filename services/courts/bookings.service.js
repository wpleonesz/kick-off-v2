import { httpRequest } from '@lib/httpRequest';

const parseParams = (params) => {
  const requiresReferee = !!params?.requiresReferee;

  return {
    ...params,
    courtId: params?.courtId ? Number(params.courtId) : params?.courtId,
    scheduleId: params?.scheduleId
      ? Number(params.scheduleId)
      : params?.scheduleId,
    requiresReferee,
    refereeId:
      requiresReferee && params?.refereeId ? Number(params.refereeId) : null,
  };
};

const getAll = (filters) => {
  return httpRequest.get('/api/courts/bookings/', filters);
};

const getById = (id) => {
  if (!id) return Promise.resolve({});
  return httpRequest.get(`/api/courts/bookings/${id}`);
};

const create = (params) => {
  return httpRequest.post('/api/courts/bookings', parseParams(params));
};

const update = (id, params) => {
  return httpRequest.put(`/api/courts/bookings/${id}`, parseParams(params));
};

const deactivate = (id) => {
  return httpRequest.delete(`/api/courts/bookings/${id}`);
};

const activate = (id) => {
  return httpRequest.put(`/api/courts/bookings/${id}`, { active: true });
};

export const bookingsService = {
  getAll,
  getById,
  create,
  update,
  activate,
  deactivate,
};
