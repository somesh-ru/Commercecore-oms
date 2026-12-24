import React, { useState } from 'react';
import { Package } from 'lucide-react';

export function ProductImage({ src, alt, className = 'w-full h-48 object-cover', iconClass = 'w-10 h-10' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 ${className}`}
        role="img"
        aria-label={alt || 'Product image placeholder'}
      >
        <Package className={iconClass} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
