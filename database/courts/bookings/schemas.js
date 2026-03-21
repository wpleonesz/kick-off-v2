const DEFAULT = {
  id: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  date: true,
  status: true,
  notes: true,
  requiresReferee: true,
  courtId: true,
  court: {
    select: {
      id: true,
      name: true,
      location: true,
    },
  },
  scheduleId: true,
  schedule: {
    select: {
      id: true,
      dayOfWeek: true,
      duration: true,
      startTime: true,
      endTime: true,
    },
  },
  userId: true,
  user: {
    select: {
      id: true,
      username: true,
      email: true,
      Person: {
        select: {
          name: true,
        },
      },
    },
  },
  refereeId: true,
  referee: {
    select: {
      id: true,
      username: true,
      email: true,
      Person: {
        select: {
          name: true,
        },
      },
    },
  },
};

const schemas = { DEFAULT };

export default schemas;
