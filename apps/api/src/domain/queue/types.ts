import type { Static } from 'typebox';

import type { Data } from './schema';

export type QueueNameParam = Static<typeof Data.queueNameParam>;
export type QueueJobParams = Static<typeof Data.queueJobParams>;
