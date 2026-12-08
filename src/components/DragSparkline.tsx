interface DragSparklineProps {
  values: readonly number[];
}

export function DragSparkline({ values }: DragSparklineProps) {
  const width = 224;
  const height = 56;
  const paddingX = 6;
  const paddingY = 6;

  if (values.length === 0) {
    return (
      <div className="flex h-[56px] items-center justify-center rounded-xl titanium-recess font-sans text-[11px] text-[#7A8599]">
        Awaiting flow telemetry
      </div>
    );
  }

  const samples = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const span = Math.max(0.02, max - min);

  const points = samples.map((val, index) => {
    const x =
      paddingX +
      (index / Math.max(1, samples.length - 1)) * (width - paddingX * 2);
    const norm = (val - min) / span;
    const y = height - paddingY - norm * (height - paddingY * 2);
    return { x, y };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(
    1,
  )},${height} L${points[0].x.toFixed(1)},${height} Z`;

  const last = points[points.length - 1];
  const firstVal = samples[0];
  const latestVal = samples[samples.length - 1];
  const delta = latestVal - firstVal;

  return (
    <div className="space-y-1.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[56px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#07090D]"
        role="img"
        aria-label="Drag Coefficient History Sparkline"
      >
        <defs>
          <linearGradient id="cdTitaniumFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DCE6F2" stopOpacity="0.2" />
            <stop offset="55%" stopColor="#E59A3C" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#07090D" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cdTitaniumStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8FA7C7" />
            <stop offset="68%" stopColor="#DCE6F2" />
            <stop offset="100%" stopColor="#E59A3C" />
          </linearGradient>
        </defs>

        {/* Precision oscilloscope reference lines */}
        <line
          x1={paddingX}
          y1={height * 0.25}
          x2={width - paddingX}
          y2={height * 0.25}
          stroke="rgba(220, 230, 242, 0.06)"
          strokeWidth="1"
        />
        <line
          x1={paddingX}
          y1={height * 0.5}
          x2={width - paddingX}
          y2={height * 0.5}
          stroke="rgba(220, 230, 242, 0.1)"
          strokeDasharray="2 4"
          strokeWidth="1"
        />
        <line
          x1={paddingX}
          y1={height * 0.75}
          x2={width - paddingX}
          y2={height * 0.75}
          stroke="rgba(220, 230, 242, 0.06)"
          strokeWidth="1"
        />

        {/* Vertical crosshair on latest sample */}
        <line
          x1={last.x}
          y1={paddingY}
          x2={last.x}
          y2={height - paddingY}
          stroke="rgba(229, 154, 60, 0.24)"
          strokeWidth="1"
        />

        <path d={areaPath} fill="url(#cdTitaniumFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="url(#cdTitaniumStroke)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Steady calibrated instrument sample marker */}
        <circle
          cx={last.x}
          cy={last.y}
          r="5"
          fill="rgba(229, 154, 60, 0.16)"
          stroke="rgba(229, 154, 60, 0.45)"
          strokeWidth="0.9"
        />
        <circle
          cx={last.x}
          cy={last.y}
          r="2.4"
          fill="#F1F5F9"
          stroke="#E59A3C"
          strokeWidth="1.2"
        />
      </svg>

      <div className="flex items-center justify-between font-mono text-[10px] text-[#7A8599] tabular-nums">
        <span>
          Low <span className="text-[#AEB8C7]">{min.toFixed(3)}</span>
        </span>
        <span
          className={
            delta <= -0.002
              ? "font-medium text-[#3EC98A]"
              : delta >= 0.002
                ? "font-medium text-[#E05252]"
                : "text-[#8A94A6]"
          }
        >
          {delta > 0 ? `+${delta.toFixed(3)}` : delta.toFixed(3)} ΔCd
        </span>
      </div>
    </div>
  );
}
