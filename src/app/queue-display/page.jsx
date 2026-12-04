'use client';

import { useEffect } from 'react';
import QueueDisplay from '../../Queuing/QueueDisplay';

export default function QueueDisplayPage() {
  useEffect(() => {
    document.title = 'Queue Display | UNLTD199';
  }, []);

  return <QueueDisplay />;
}
