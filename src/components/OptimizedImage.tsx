import React, { useState, useEffect } from 'react';
import {
  getCachedOptimizedImageUrl,
  getOptimizedImageUrl,
  OptimizeOptions,
} from '../utils/imageOptimizer';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  optimizeOptions?: OptimizeOptions;
  fallbackSrc?: string;
  useOriginal?: boolean; // 明示的にオリジナル高画質を表示したい場合
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  optimizeOptions,
  fallbackSrc,
  useOriginal = false,
  className = '',
  alt = '',
  ...props
}) => {
  const cachedSyncUrl =
    useOriginal || !src ? src : getCachedOptimizedImageUrl(src, optimizeOptions);

  const [displaySrc, setDisplaySrc] = useState<string>(cachedSyncUrl || src);
  const [isLoading, setIsLoading] = useState<boolean>(!useOriginal && Boolean(src) && !cachedSyncUrl);
  const [hasError, setHasError] = useState<boolean>(false);

  const optionsKey = JSON.stringify(optimizeOptions);

  useEffect(() => {
    let isMounted = true;

    if (useOriginal || !src) {
      setDisplaySrc(src);
      setIsLoading(false);
      return;
    }

    const syncHit = getCachedOptimizedImageUrl(src, optimizeOptions);
    if (syncHit) {
      setDisplaySrc(syncHit);
      setIsLoading(false);
      setHasError(false);
      return;
    }

    setIsLoading(true);
    setHasError(false);

    getOptimizedImageUrl(src, optimizeOptions)
      .then((optimizedUrl) => {
        if (isMounted) {
          setDisplaySrc(optimizedUrl);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Optimized image load error:', err);
        if (isMounted) {
          setDisplaySrc(src);
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [src, useOriginal, optionsKey]);

  const handleError = () => {
    if (!hasError) {
      setHasError(true);
      // 軽量化URLでエラーが起きた場合は、元のsrc または fallbackSrc に切り替え
      if (displaySrc !== src) {
        setDisplaySrc(src);
      } else if (fallbackSrc) {
        setDisplaySrc(fallbackSrc);
      }
    }
  };

  return (
    <img
      {...props}
      src={displaySrc}
      alt={alt}
      decoding={props.decoding ?? (cachedSyncUrl ? 'sync' : 'async')}
      loading={props.loading ?? 'eager'}
      onError={handleError}
      className={`${className} ${isLoading ? 'animate-pulse opacity-80' : 'transition-opacity duration-300 opacity-100'}`}
    />
  );
};

export default OptimizedImage;
