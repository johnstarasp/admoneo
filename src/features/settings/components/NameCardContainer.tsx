import { useState } from 'react';

import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';

import { NAME_LINES } from './constants';
import { NameCard } from './NameCard';

/** Cycles the playful line on each tap. */
export const NameCardContainer = () => {
  const t = useT();
  const [line, setLine] = useState(1);
  const next = () => {
    haptics.light();
    setLine((n) => (n % NAME_LINES) + 1);
  };
  return <NameCard quote={t(`settings.name.line${line}`)} onNext={next} />;
};
