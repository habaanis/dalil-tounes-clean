import { useEffect } from 'react';

export function useViewTracking(entityId: string | null | undefined, entityType: 'entreprise' = 'entreprise') {
  useEffect(() => {
    console.log('⚠️ useViewTracking DÉSACTIVÉ temporairement - ID:', entityId);
    return;
  }, [entityId, entityType]);
}
