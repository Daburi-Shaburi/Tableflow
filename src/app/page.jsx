'use client';

import { useEffect } from 'react';
import Queue from '../Queuing/Queue';

export default function HomePage() {
  useEffect(() => {
    document.title = 'Queue | UNLTD199';
  }, []);

  return <Queue />;
}
