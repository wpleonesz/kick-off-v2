import * as Yup from 'yup';
import { setLocale } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import Locale from '@validations/common';

setLocale(Locale);

const schema = Yup.object().shape({
  courtId: Yup.number().required('Cancha requerida'),
  scheduleId: Yup.number().required('Horario requerido'),
  date: Yup.date().required('Fecha de reserva requerida'),
  requiresReferee: Yup.boolean().default(false),
  refereeId: Yup.number().when('requiresReferee', {
    is: true,
    then: (rule) => rule.required('Arbitro requerido'),
    otherwise: (rule) => rule.nullable(),
  }),
  status: Yup.string()
    .oneOf(['pending', 'confirmed', 'cancelled'])
    .default('pending'),
  notes: Yup.string().nullable(),
});

export const resolver = yupResolver(schema);
