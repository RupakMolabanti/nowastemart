type BarChartItem = {
  label: string;
  value: number;
  sublabel?: string;
};

type BarChartProps = {
  title: string;
  items: BarChartItem[];
  valuePrefix?: string;
  emptyMessage?: string;
};

export function BarChart({ title, items, valuePrefix = "", emptyMessage = "No data in this range." }: BarChartProps) {
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="chart-block">
      <h3 className="chart-title">{title}</h3>
      {items.length === 0 ? (
        <p className="muted">{emptyMessage}</p>
      ) : (
        <div className="chart-list">
          {items.map((item) => (
            <div className="chart-row" key={item.label}>
              <div className="chart-meta">
                <span>{item.label}</span>
                {item.sublabel ? <span className="muted chart-sublabel">{item.sublabel}</span> : null}
              </div>
              <div className="chart-bar-track">
                <div className="chart-bar-fill" style={{ width: `${(item.value / max) * 100}%` }} />
              </div>
              <div className="chart-value">
                {valuePrefix}
                {item.value.toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
