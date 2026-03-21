import nextConnect from 'next-connect';
import { toInteger } from 'lodash';
import auth from '@middleware/auth';
import api from '@middleware/api';
import database from '@middleware/database';
//import access from '@middleware/access';
import CourtBookingsData from '@database/courts/bookings';
import CourtScheduleData from '@database/courts/schedules';
import UserData from '@database/base/user';

const getBookingDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Fecha de reserva invalida');
  }
  date.setUTCHours(0, 0, 0, 0);
  return date;
};

const parseBookingData = (payload, fallbackUserId) => {
  const requiresReferee = !!payload.requiresReferee;
  const refereeId = payload.refereeId ? toInteger(payload.refereeId) : null;

  return {
    active: payload.active,
    status: payload.status,
    notes: payload.notes,
    courtId: toInteger(payload.courtId),
    scheduleId: toInteger(payload.scheduleId),
    userId: payload.userId ? toInteger(payload.userId) : fallbackUserId,
    requiresReferee,
    refereeId: requiresReferee ? refereeId : null,
    date: getBookingDate(payload.date),
  };
};

const validateRequiredFields = (payload) => {
  if (!payload.courtId) throw new Error('Cancha requerida');
  if (!payload.scheduleId) throw new Error('Horario requerido');
  if (!payload.userId) throw new Error('Usuario requerido');
  if (!payload.date) throw new Error('Fecha de reserva requerida');
};

const assertCanAssignBookingToUser = async (db, authUserId, targetUserId) => {
  if (!authUserId || !targetUserId) {
    throw new Error('Sesion invalida para asignar usuario de reserva');
  }

  if (authUserId === targetUserId) return;

  const isAdmin = await db.record(authUserId).hasRole({
    code: 'administrator',
  });
  const isOwner = await db.record(authUserId).hasRole({ code: 'owner' });

  if (!isAdmin && !isOwner) {
    throw new Error(
      'Solo un administrador o owner puede asignar la reserva a otro usuario',
    );
  }
};

const resolveRefereeAssignment = async (db, payload, authUserId) => {
  if (!payload.requiresReferee) return { ...payload, refereeId: null };
  if (payload.refereeId) return payload;
  if (!authUserId || authUserId === payload.userId) return payload;

  const isReferee = await db.record(authUserId).hasRole({ code: 'referee' });
  if (!isReferee) return payload;

  return {
    ...payload,
    refereeId: authUserId,
  };
};

const checkBookedSlot = async (db, payload, currentId) => {
  const existingBooking = await db
    .where({
      courtId: payload.courtId,
      scheduleId: payload.scheduleId,
      date: payload.date,
      active: true,
      status: { not: 'cancelled' },
      NOT: { id: currentId },
    })
    .getFirst();

  if (existingBooking) {
    throw new Error('Ese horario ya esta reservado para la fecha seleccionada');
  }
};

const parseTimeToMinutes = (value) => {
  if (!value || typeof value !== 'string') return null;
  const [hour, minute] = value.split(':').map((part) => Number(part));
  if (Number.isNaN(hour) || Number.isNaN(minute)) return null;
  return hour * 60 + minute;
};

const hasTimeOverlap = (left, right) => {
  if (
    !left?.startTime ||
    !left?.endTime ||
    !right?.startTime ||
    !right?.endTime
  ) {
    return false;
  }
  const leftStart = parseTimeToMinutes(left.startTime);
  const leftEnd = parseTimeToMinutes(left.endTime);
  const rightStart = parseTimeToMinutes(right.startTime);
  const rightEnd = parseTimeToMinutes(right.endTime);
  if (
    [leftStart, leftEnd, rightStart, rightEnd].some((value) => value === null)
  ) {
    return false;
  }
  return leftStart < rightEnd && rightStart < leftEnd;
};

const checkUserScheduleConflict = async (
  db,
  payload,
  selectedSchedule,
  currentId,
) => {
  const sameDateBookings = await db
    .where({
      userId: payload.userId,
      date: payload.date,
      active: true,
      status: { not: 'cancelled' },
      NOT: { id: currentId },
    })
    .getAll();

  const conflict = sameDateBookings.find((booking) => {
    if (booking.scheduleId === payload.scheduleId) return true;
    return hasTimeOverlap(booking.schedule, selectedSchedule);
  });

  if (conflict) {
    throw new Error(
      'Ya tienes una reserva en ese horario para la fecha seleccionada',
    );
  }
};

const checkScheduleInCourt = async (db, payload) => {
  const schedule = await db
    .where({
      id: payload.scheduleId,
      courtId: payload.courtId,
      active: true,
    })
    .getFirst();

  if (!schedule) {
    throw new Error('El horario seleccionado no pertenece a la cancha');
  }

  return schedule;
};

const checkReferee = async (db, payload) => {
  if (!payload.requiresReferee || !payload.refereeId) return;
  const isReferee = await db
    .record(payload.refereeId)
    .hasRole({ code: 'referee' });
  if (!isReferee) {
    throw new Error('El usuario seleccionado no tiene rol de arbitro');
  }
};

const assertRefereeAssignmentAllowed = async (db, payload, authUserId) => {
  if (!payload.refereeId) return;

  if (!payload.requiresReferee) {
    throw new Error('No se puede asignar arbitro si la reserva no lo requiere');
  }

  if (!authUserId) {
    throw new Error('Sesion invalida para asignar arbitro');
  }

  const isAuthUserReferee = await db
    .record(authUserId)
    .hasRole({ code: 'referee' });

  const isAuthAdmin = await db
    .record(authUserId)
    .hasRole({ code: 'administrator' });
  const isAuthOwner = await db.record(authUserId).hasRole({ code: 'owner' });

  if (payload.refereeId !== authUserId && (isAuthAdmin || isAuthOwner)) {
    return;
  }

  if (!isAuthUserReferee || payload.refereeId !== authUserId) {
    throw new Error(
      'Solo un usuario con rol de arbitro puede asignarse como arbitro',
    );
  }
};

const handler = nextConnect();

handler
  .use(auth)
  .use(api)
  //.use(access('entity'))
  .use(database(CourtBookingsData))
  .use(database(CourtScheduleData))
  .use(database(UserData))
  .get((request) => {
    request.do('read', async (api, prisma) => {
      try {
        const result = await prisma.bookings
          .record(request.query.id)
          .getUnique();
        return api.successOne(result);
      } catch (error) {
        return api.failure('Error fetching booking data');
      }
    });
  })
  .put((request) => {
    request.do('write', async (api, prisma) => {
      try {
        const current = await prisma.bookings
          .record(request.query.id)
          .getUnique();
        if (!current) throw new Error('Reserva no encontrada');

        const payload = parseBookingData(
          { ...current, ...(request.body || {}) },
          current.userId || request.user?.id,
        );
        await assertCanAssignBookingToUser(
          prisma.user,
          request.user?.id,
          payload.userId,
        );
        const resolvedPayload = await resolveRefereeAssignment(
          prisma.user,
          payload,
          request.user?.id,
        );
        validateRequiredFields(resolvedPayload);
        const selectedSchedule = await checkScheduleInCourt(
          prisma.courtSchedules,
          resolvedPayload,
        );
        await checkReferee(prisma.user, resolvedPayload);
        await assertRefereeAssignmentAllowed(
          prisma.user,
          resolvedPayload,
          request.user?.id,
        );

        if (
          resolvedPayload.active !== false &&
          resolvedPayload.status !== 'cancelled'
        ) {
          await checkBookedSlot(
            prisma.bookings,
            resolvedPayload,
            request.query.id,
          );
          await checkUserScheduleConflict(
            prisma.bookings,
            resolvedPayload,
            selectedSchedule,
            request.query.id,
          );
        }

        const response = await prisma.bookings
          .record(request.query.id)
          .invalidates(['public:bookings:*', 'bookings:*'])
          .update(resolvedPayload);

        return api.success(response);
      } catch (error) {
        return api.failure(error?.message || 'Error updating booking record');
      }
    });
  })
  .delete((request) => {
    request.do('remove', async (api, prisma) => {
      try {
        const response = await prisma.bookings
          .record(request.query.id)
          .invalidates(['public:bookings:*', 'bookings:*'])
          .update({ active: false, status: 'cancelled' });
        return api.success(response);
      } catch (error) {
        return api.failure(error?.message || 'Error deleting booking record');
      }
    });
  });

export default handler;
