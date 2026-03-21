import ObjectData from '@lib/database';
import schemas from '@database/courts/bookings/schemas';

class CourtBookingsData extends ObjectData {
  constructor() {
    const name = 'bookings';
    const table = 'bookings';
    super(name, table, schemas);
  }
}

export default CourtBookingsData;
