import nextConnect from 'next-connect';
import cors from '@middleware/cors';
import auth from '@middleware/auth';
import api from '@middleware/api';
import database from '@middleware/database';
import UserData from '@database/base/user';
import PersonData from '@database/base/person';

const MAX_PHOTO_BYTES = 1_000_000;

const normalizePhotoDataUrl = (value) => {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') {
    throw new Error('Formato de foto inválido');
  }

  const trimmed = value.trim();
  const hasDataUrlPrefix = /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(trimmed);
  if (!hasDataUrlPrefix) {
    throw new Error('La foto debe enviarse en formato base64');
  }

  const [, base64 = ''] = trimmed.split(',');
  const padding =
    (base64.endsWith('==') ? 2 : 0) || (base64.endsWith('=') ? 1 : 0);
  const bytes = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  if (bytes > MAX_PHOTO_BYTES) {
    throw new Error('La foto excede 1MB');
  }

  return trimmed;
};

const handler = nextConnect();

handler
  .use(cors)
  .use(auth)
  .use(api)
  .use(database(UserData))
  .use(database(PersonData))
  .get((request) => {
    request.do(null, async (api, prisma) => {
      api.successOne(await prisma.user.record(request.user.id).getUnique());
    });
  })
  .put((request) => {
    request.do('write', async (api, prisma) => {
      try {
        const currentUser = await prisma.user
          .record(request.user.id)
          .getUnique();

        if (!currentUser?.personId) {
          throw new Error('El usuario no tiene un perfil personal asociado');
        }

        const photoInput =
          request.body?.photo ?? request.body?.Person?.photo ?? null;
        const normalizedPhoto = normalizePhotoDataUrl(photoInput);

        await prisma.person
          .record(currentUser.personId)
          .update({ photo: normalizedPhoto });

        const updatedUser = await prisma.user
          .record(request.user.id)
          .getUnique();

        return api.successOne(updatedUser);
      } catch (error) {
        return api.failure(error?.message || 'No se pudo actualizar la foto');
      }
    });
  });

export default handler;
