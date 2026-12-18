import { useState, useEffect } from 'react';
import {
  FIRESTORE_PHOTO_URI_PREFIX,
  legacyPhotoUrl,
  resolveComplaintPhotoUrl,
} from '../services/storageService';

export function useResolvedPhotoUrl(
  photoUrl?: string | null,
  initialPhotoError = false
) {
  const trimmed = photoUrl?.trim() || '';
  const isFirestoreRef = trimmed.startsWith(FIRESTORE_PHOTO_URI_PREFIX);
  const initialCached = legacyPhotoUrl(trimmed);

  const [src, setSrc] = useState<string | null>(() => {
    if (initialPhotoError || !trimmed || trimmed.startsWith('blob:')) return null;
    return initialCached;
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (initialPhotoError || !trimmed) return false;
    return isFirestoreRef && !initialCached;
  });
  const [hasError, setHasError] = useState<boolean>(initialPhotoError);

  useEffect(() => {
    if (initialPhotoError) {
      setHasError(true);
      setIsLoading(false);
      setSrc(null);
      return;
    }

    if (!trimmed || trimmed.startsWith('blob:')) {
      setSrc(null);
      setIsLoading(false);
      setHasError(false);
      return;
    }

    if (!isFirestoreRef) {
      setSrc(initialCached);
      setIsLoading(false);
      setHasError(!initialCached);
      return;
    }

    const cached = initialCached;
    if (cached) {
      setSrc(cached);
      setIsLoading(false);
      setHasError(false);
      return;
    }

    let cancelled = false;
    setSrc(null);
    setIsLoading(true);
    setHasError(false);

    resolveComplaintPhotoUrl(trimmed)
      .then((resolved) => {
        if (cancelled) return;
        if (resolved) {
          setSrc(resolved);
          setHasError(false);
        } else {
          setSrc(null);
          setHasError(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSrc(null);
        setHasError(true);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialCached, trimmed, isFirestoreRef, initialPhotoError]);

  return {
    src,
    isLoading,
    hasError,
    markError: () => setHasError(true),
  };
}
