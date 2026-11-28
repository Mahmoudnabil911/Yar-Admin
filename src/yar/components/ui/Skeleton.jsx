import React from 'react';

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 6,
  circle = false,
  className = '',
  style = {},
}) {
  return (
    <span
      className={`yar-skeleton ${className}`.trim()}
      aria-hidden="true"
      style={{
        width: circle ? height : width,
        height,
        borderRadius: circle ? '50%' : radius,
        ...style,
      }}
    />
  );
}

/**
 * Renders skeleton <tr> rows inside an existing <tbody> so the real <table>
 * and <thead> column widths are preserved with zero layout shift.
 */
export function TableRowsSkeleton({ rows = 6, cols = 6, widths = [] }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={`sk-row-${rIdx}`} className="yar-skeleton-row" aria-hidden="true">
          {Array.from({ length: cols }).map((__, cIdx) => {
            const w = widths[cIdx] || (cIdx === 0 ? '78%' : cIdx === cols - 1 ? '60%' : '68%');
            return (
              <td key={`sk-cell-${rIdx}-${cIdx}`}>
                <Skeleton width={w} height={14} radius={5} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

/**
 * Renders a complete table skeleton with matching headers and skeleton rows.
 */
export function TableSkeleton({
  headers = [],
  rows = 6,
  tableClassName = 'ops-table',
  widths = [],
  label = 'جاري تحميل البيانات...',
}) {
  const colCount = headers.length || 5;
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <table className={tableClassName}>
        {headers.length > 0 && (
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={`sk-h-${i}`} scope="col">{h}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          <TableRowsSkeleton rows={rows} cols={colCount} widths={widths} />
        </tbody>
      </table>
    </div>
  );
}

/**
 * Renders a grid of card skeletons (e.g. PackagesPage).
 */
export function CardsGridSkeleton({ count = 6, minCardWidth = 320, cardHeight = 210 }) {
  return (
    <div
      className="yar-skeleton-grid"
      role="status"
      aria-busy="true"
      aria-label="جاري التحميل..."
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(auto-fill, minmax(${minCardWidth}px, 1fr))`,
        gap: 20,
        marginTop: 20,
      }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={`sk-card-${i}`} className="yar-skeleton-card" style={{ minHeight: cardHeight }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <Skeleton width="55%" height={18} />
            <Skeleton width={64} height={22} radius={12} />
          </div>
          <Skeleton width="40%" height={12} />
          <Skeleton width="85%" height={12} />
          <div style={{ display: 'flex', gap: 10, marginTop: 'auto', paddingTop: 12 }}>
            <Skeleton width="48%" height={34} radius={7} />
            <Skeleton width="48%" height={34} radius={7} />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Renders a list of row skeletons (e.g. PricingPage, ContentPage, InboxPage).
 */
export function ListRowsSkeleton({ count = 5, rowHeight = 76 }) {
  return (
    <div className="yar-skeleton-list" role="status" aria-busy="true" aria-label="جاري التحميل...">
      {Array.from({ length: count }).map((_, i) => (
        <div key={`sk-list-${i}`} className="yar-skeleton-list-item" style={{ minHeight: rowHeight }}>
          <Skeleton width={38} height={38} radius={8} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'grid', gap: 8 }}>
            <Skeleton width="42%" height={15} />
            <Skeleton width="72%" height={12} />
          </div>
          <Skeleton width={82} height={26} radius={6} style={{ flexShrink: 0 }} />
        </div>
      ))}
    </div>
  );
}

/**
 * Renders a structured detail skeleton for Drawers and Modals.
 */
export function DetailSkeleton({ sections = 3, label = 'جاري التحميل...' }) {
  return (
    <div className="yar-skeleton-detail" role="status" aria-busy="true" aria-label={label}>
      <div className="yar-skeleton-detail-head">
        <div style={{ display: 'grid', gap: 8, flex: 1 }}>
          <Skeleton width="48%" height={18} />
          <Skeleton width="32%" height={12} />
        </div>
        <Skeleton width={76} height={24} radius={12} />
      </div>
      {Array.from({ length: sections }).map((_, idx) => (
        <div key={`sk-sec-${idx}`} className="yar-skeleton-detail-section">
          <Skeleton width="34%" height={14} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Skeleton width="90%" height={12} />
            <Skeleton width="80%" height={12} />
            <Skeleton width="75%" height={12} />
            <Skeleton width="85%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default Skeleton;

