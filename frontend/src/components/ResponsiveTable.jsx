import React from 'react';

export function ResponsiveTable({
  ariaLabel,
  columns,
  rows,
  keyExtractor = (row) => row._id || row.id,
  emptyState = null,
  stackOnMobile = true,
  maxHeight = 'none',
}) {
  if (!rows || rows.length === 0) {
    return (
      emptyState || (
        <div className="py-12 text-center text-sm text-slate-500">No records found.</div>
      )
    );
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
      className="responsive-table-wrapper"
      style={maxHeight !== 'none' ? { maxBlockSize: maxHeight } : undefined}
    >
      <table className="responsive-table" data-stack={stackOnMobile ? 'true' : 'false'}>
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200 whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                }`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((row, rowIndex) => (
            <tr key={keyExtractor(row, rowIndex)} className="hover:bg-slate-50/70 transition-colors">
              {columns.map((col, colIndex) => {
                const content = col.render ? col.render(row, rowIndex) : row[col.key];
                const alignClass =
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                if (colIndex === 0) {
                  return (
                    <th
                      key={col.key}
                      scope="row"
                      className={`px-4 py-3.5 text-sm text-[#09090b] border-b border-slate-100 ${alignClass}`}
                    >
                      {content}
                    </th>
                  );
                }
                return (
                  <td
                    key={col.key}
                    data-label={col.label}
                    className={`px-4 py-3.5 text-sm text-slate-700 border-b border-slate-100 ${alignClass}`}
                  >
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
