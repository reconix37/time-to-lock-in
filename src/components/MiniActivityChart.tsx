import { useI18n } from "../i18nContext";
import { localizedDuration } from "../duration";
import type { TodayCumulative } from "./CumulativeChart";

interface MiniActivityChartProps {
  data: TodayCumulative | null;
  usefulLabel?: string;
  wasteLabel?: string;
}

const W = 260;
const H = 68;
const L = 4;
const R = 6;
const T = 6;
const B = 15;
const X_MARKS = [0, 6, 12, 18, 24];

function pointHour(hour: number, timestampMs: number, isCurrent: boolean): number {
  if (!isCurrent) return hour;
  const date = new Date(timestampMs);
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

// Компактная внутридневная кривая сравнения «Полезное vs Впустую» для мини-виджета.
export function MiniActivityChart({ data, usefulLabel, wasteLabel }: MiniActivityChartProps) {
  const { t } = useI18n();
  if (data === null || data.points.length === 0) {
    return <div className="mini-chart-empty" aria-label={t("mini.noData")}>{t("mini.noData")}</div>;
  }
  const currentPoint = data.points.find((point) => point.is_current);
  const visible = data.points.filter((point) =>
    point.is_current || currentPoint === undefined || point.timestamp_ms <= currentPoint.timestamp_ms,
  );
  const headline = currentPoint ?? visible[visible.length - 1];
  const usefulMs = headline?.useful_ms ?? 0;
  const wasteMs = headline?.waste_ms ?? 0;
  const yMax = Math.max(
    60_000,
    data.useful_goal_min * 60_000,
    data.waste_limit_min * 60_000,
    ...visible.flatMap((point) => [point.useful_ms, point.waste_ms]),
  ) * 1.06;

  const plotW = W - L - R;
  const plotH = H - T - B;
  const x = (point: { hour: number; timestamp_ms: number; is_current: boolean }) =>
    L + (pointHour(point.hour, point.timestamp_ms, point.is_current) / 24) * plotW;
  const y = (value: number) => T + (1 - value / yMax) * plotH;

  const trimTail = (key: "useful_ms" | "waste_ms") => {
    const list = [...visible];
    while (list.length > 1 && list[list.length - 1][key] === list[list.length - 2][key]) list.pop();
    return list;
  };

  const usefulPts = trimTail("useful_ms");
  const wastePts = trimTail("waste_ms");

  const linePath = (pts: typeof visible, key: "useful_ms" | "waste_ms") =>
    pts
      .map((point, index) => `${index === 0 ? "M" : "L"} ${x(point).toFixed(1)} ${y(point[key]).toFixed(1)}`)
      .join(" ");

  const areaPath = (pts: typeof visible, key: "useful_ms" | "waste_ms") => {
    if (pts.length < 2) return "";
    const baseY = (H - B).toFixed(1);
    const firstX = x(pts[0]).toFixed(1);
    const lastX = x(pts[pts.length - 1]).toFixed(1);
    return `${linePath(pts, key)} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const lastUseful = usefulPts[usefulPts.length - 1];
  const lastWaste = wastePts[wastePts.length - 1];

  return (
    <section className="mini-chart-card" aria-label={t("mini.chartAria")}>
      <div className="mini-chart-head">
        <span className="mini-chart-stat kind-useful">
          <i />
          {usefulLabel ?? t("mini.defaultUseful")} <strong>{localizedDuration(usefulMs, t)}</strong>
        </span>
        <span className="mini-chart-stat kind-waste">
          <i />
          {wasteLabel ?? t("mini.defaultWaste")} <strong>{localizedDuration(wasteMs, t)}</strong>
        </span>
      </div>
      <svg className="mini-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("mini.chartAria")}>
        {X_MARKS.map((hour) => {
          const gx = L + (hour / 24) * plotW;
          return (
            <g key={hour}>
              <line className="mini-chart-grid" x1={gx} x2={gx} y1={T} y2={H - B} />
              <text className="mini-chart-axis" x={gx} y={H - 3} textAnchor={hour === 0 ? "start" : hour === 24 ? "end" : "middle"}>
                {String(hour).padStart(2, "0")}
              </text>
            </g>
          );
        })}
        <line className="mini-chart-baseline" x1={L} x2={W - R} y1={H - B} y2={H - B} />
        {usefulPts.length > 1 && <path className="mini-chart-area kind-useful" d={areaPath(usefulPts, "useful_ms")} />}
        {wastePts.length > 1 && <path className="mini-chart-area kind-waste" d={areaPath(wastePts, "waste_ms")} />}
        <path className="cumulative-line kind-useful" d={linePath(usefulPts, "useful_ms")} />
        <path className="cumulative-line kind-waste" d={linePath(wastePts, "waste_ms")} />
        {lastUseful && <circle className="mini-chart-dot kind-useful" cx={x(lastUseful)} cy={y(lastUseful.useful_ms)} r="2.4" />}
        {lastWaste && <circle className="mini-chart-dot kind-waste" cx={x(lastWaste)} cy={y(lastWaste.waste_ms)} r="2.4" />}
      </svg>
    </section>
  );
}
