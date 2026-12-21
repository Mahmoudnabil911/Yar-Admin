import React from 'react';
import { Trash2 } from 'lucide-react';
import { useT } from '../../i18n/prefs';

/**
 * Gallery thumbnails with a per-photo delete button. Deletion itself is
 * the parent's job (PATCH the record's `gallery` list without the photo —
 * the collection has no DELETE media endpoint); this only renders and
 * reports which photo was picked.
 */
export function GalleryThumbs({ photos, altBase, onDelete, deletingSrc }) {
  const t = useT();
  if (!photos?.length) return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
      {photos.map((src, i) => {
        const busy = deletingSrc === src;
        return (
          <figure
            key={`${src}-${i}`}
            style={{
              position: 'relative',
              margin: 0,
              width: 84,
              height: 84,
              borderRadius: 10,
              overflow: 'hidden',
              border: '1px solid var(--border)',
              background: 'var(--panel-alt, rgba(0,0,0,0.04))',
              opacity: busy ? 0.55 : 1,
            }}
          >
            <img
              src={src}
              alt={`${altBase} ${i + 1}`}
              loading="lazy"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            <button
              type="button"
              aria-label={t('حذف الصورة', 'Delete photo')}
              title={t('حذف الصورة', 'Delete photo')}
              disabled={Boolean(deletingSrc)}
              onClick={() => onDelete?.(src)}
              style={{
                position: 'absolute',
                top: 5,
                insetInlineEnd: 5,
                width: 26,
                height: 26,
                display: 'grid',
                placeItems: 'center',
                borderRadius: '50%',
                border: '1px solid var(--border)',
                background: 'var(--panel, #fff)',
                color: 'var(--c-ef4444, #dc2626)',
                cursor: deletingSrc ? 'default' : 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                padding: 0,
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </figure>
        );
      })}
    </div>
  );
}

export default GalleryThumbs;
