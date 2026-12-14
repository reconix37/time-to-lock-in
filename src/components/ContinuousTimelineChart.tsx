import { useState, type MouseEvent as ReactMouseEvent } from "react";
import { formatLocalDate, type DailySeriesDay } from "../trends";
import type { KindLabels } from "../share";
import { ChartTooltip } from "./ChartTooltip";
import { useI18n } from "../i18nContext";

export type TrendsRangeOption = 7 | 30 | 365 | 0;

interface ContinuousTimelineChartProps {
  days: DailySeriesDay[];
  range: TrendsRangeOption;
  onRangeChange: (range: TrendsRangeOption) => void;
  formatDuration: (milliseconds: number) => string;
  kindLabels: KindLabels;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
}

const WIDTH = 1000;
const HEIGHT = 300;
const LEFT = 62;
const RIGHT = 18;
const TOP = 18;
const BOTTOM = 42;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;
const HOUR_MS = 3_600_000;

function smoothPath(points: Array<[number, number]>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  return points.slice(1).reduce((path, point, index) => {
    const prev = points[index];
    const midX = (prev[0] + point[0]) / 2;
    return `${path} C ${midX.toFixed(1)} ${prev[1].toFixed(1)}, ${midX.toFixed(1)} ${point[1].toFixed(1)}, ${point[0].toFixed(1)} ${point[1].toFixed(1)}`;
  }, `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`);
}

function areaPath(points: Array<[number, number]>, baselineY: number): string {
  if (points.length < 2) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${smoothPath(points)} L ${last[0].toFixed(1)} ${baselineY.toFixed(1)} L ${first[0].toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

function buildHourTicks(maxHours: number): number[] {
  const step = maxHours <= 4 ? 1 : maxHours <= 10 ? 2 : maxHours <= 15 ? 3 : 4;
  const ticks: number[] = [];
  for (let h = 0; h <= maxHours; h += step) {
    ticks.push(h * HOUR_MS);
  }
  if (ticks[ticks.length - 1] < maxHours * HOUR_MS) {
    ticks.push(maxHours * HOUR_MS);
  }
  return ticks;
}

export function rangeOptionLabel(option: TrendsRangeOption, lang: string, daysFn: (count: number) => string): string {
  if (option === 7 || option === 30) return daysFn(option);
  if (option === 365) return lang === "en" ? "1y" : "Год";
  return lang === "en" ? "All" : "Макс";
}

export function ContinuousTimelineChart({
  days,
  range,
  onRangeChange,
  formatDuration,
  kindLabels,
  selectedDate,
  onSelectDate,
}: ContinuousTimelineChartProps) {
  const { lang, t } = useI18n();
  const visibleDays = range === 0 ? days : days.slice(-range);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState({ x: 0, y: 0, visible: false });

  const peakMs = Math.max(
    2 * HOUR_MS,
    ...visibleDays.flatMap((d) => [d.useful_ms, d.waste_ms]),
  );
  const maxHours = Math.max(2, Math.ceil(peakMs / HOUR_MS));
  const yMax = maxHours * HOUR_MS;
  const yTicks = buildHourTicks(maxHours);

  const x = (index: number) =>
    visibleDays.length <= 1
      ? LEFT + PLOT_WIDTH / 2
      : LEFT + (index / (visibleDays.length - 1)) * PLOT_WIDTH;
  const y = (value: number) => TOP + (1 - Math.min(value, yMax) / yMax) * PLOT_HEIGHT;
  const baselineY = y(0);

  const usefulPts: Array<[number, number]> = visibleDays.map((d, i) => [x(i), y(d.useful_ms)]);
  const wastePts: Array<[number, number]> = visibleDays.map((d, i) => [x(i), y(d.waste_ms)]);

  const activeIndex = hoverIndex ?? visibleDays.findIndex((d) => d.local_date === selectedDate);
  const activeDay = activeIndex >= 0 ? visibleDays[activeIndex] : visibleDays[visibleDays.length - 1];

  const totalUseful = visibleDays.reduce((acc, d) => acc + d.useful_ms, 0);
  const totalWaste = visibleDays.reduce((acc, d) => acc + d.waste_ms, 0);
  const count = Math.max(visibleDays.length, 1);
  const avgUseful = totalUseful / count;
  const avgWaste = totalWaste / count;

  const labelStep = Math.max(1, Math.ceil(visibleDays.length / 8));

  const handleMouseMove = (event: ReactMouseEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg || visibleDays.length === 0) return;
    const bounds = svg.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
    const ratio = Math.min(1, Math.max(0, (svgX - LEFT) / PLOT_WIDTH));
    const idx = Math.round(ratio * Math.max(0, visibleDays.length - 1));
    setHoverIndex(idx);
    setTooltip({ x: event.clientX, y: event.clientY, visible: true });
  };

  const title = lang === "en" ? "Continuous timeline" : "Непрерывный график";
  const eyebrow = lang === "en" ? "WORK VS WASTE · FLOW" : "РАБОТА И ПОТЕРИ · ПОТОК";

  return (
    <section className="card trends-card continuous-timeline-card" aria-labelledby="continuous-timeline-title">
      <div className="card-heading trends-heading">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2 id="continuous-timeline-title">{title}</h2>
        </div>
        <div className="segmented-control" aria-label={t("trends.period")}>
          {([7, 30, 365, 0] as const).map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={range === option}
              onClick={() => onRangeChange(option)}
            >
              {rangeOptionLabel(option, lang, (c) => t("common.days", { count: c }))}
            </button>
          ))}
        </div>
      </div>

      <div className="trends-legend" aria-label={t("chart.legend")}>
        <span className="kind-useful"><i />{kindLabels.useful}</span>
        <span className="kind-waste"><i />{kindLabels.waste}</span>
      </div>

      <div
        className="trends-plot"
        onMouseLeave={() => {
          setHoverIndex(null);
          setTooltip((curr) => ({ ...curr, visible: false }));
        }}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={title}>
          {yTicks.map((tick) => (
            <g className="trends-grid-tick" key={tick}>
              <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(tick)} y2={y(tick)} />
              <text x={LEFT - 10} y={y(tick) + 4}>
                {tick === 0 ? "0m" : `${Math.round(tick / HOUR_MS)}h`}
              </text>
            </g>
          ))}

          {visibleDays.map((day, index) => {
            const showLabel = index === 0 || index === visibleDays.length - 1 || index % labelStep === 0;
            if (!showLabel) return null;
            return (
              <g key={day.local_date}>
                <line className="timeline-x-grid" x1={x(index)} x2={x(index)} y1={TOP} y2={baselineY} />
                <text className="trends-x-label" x={x(index)} y={HEIGHT - 14}>
                  {formatLocalDate(
                    day.local_date,
                    visibleDays.length > 90 ? { day: "2-digit", month: "short" } : { day: "2-digit", month: "2-digit" },
                    lang,
                  )}
                </text>
              </g>
            );
          })}

          {usefulPts.length > 1 && <path className="timeline-area kind-useful" d={areaPath(usefulPts, baselineY)} />}
          {wastePts.length > 1 && <path className="timeline-area kind-waste" d={areaPath(wastePts, baselineY)} />}
          <path className="timeline-line kind-useful" d={smoothPath(usefulPts)} />
          <path className="timeline-line kind-waste" d={smoothPath(wastePts)} />

          {hoverIndex !== null && visibleDays[hoverIndex] && (
            <g className="timeline-crosshair">
              <line x1={x(hoverIndex)} x2={x(hoverIndex)} y1={TOP} y2={baselineY} />
              <circle className="timeline-dot kind-useful" cx={x(hoverIndex)} cy={y(visibleDays[hoverIndex].useful_ms)} r="4.5" />
              <circle className="timeline-dot kind-waste" cx={x(hoverIndex)} cy={y(visibleDays[hoverIndex].waste_ms)} r="4.5" />
            </g>
          )}

          <rect
            className="chart-hit-area"
            x={LEFT}
            y={TOP}
            width={PLOT_WIDTH}
            height={PLOT_HEIGHT}
            onMouseMove={handleMouseMove}
            onClick={() => {
              if (hoverIndex !== null && visibleDays[hoverIndex]) {
                onSelectDate(visibleDays[hoverIndex].local_date);
              }
            }}
          />
        </svg>
      </div>

      <div className="cumulative-summary">
        <span className="kind-useful">
          {kindLabels.useful} <strong>{formatDuration(totalUseful)}</strong> · {lang === "en" ? "avg" : "в ср."} {formatDuration(avgUseful)}/d
        </span>
        <span className="kind-waste">
          {kindLabels.waste} <strong>{formatDuration(totalWaste)}</strong> · {lang === "en" ? "avg" : "в ср."} {formatDuration(avgWaste)}/d
        </span>
      </div>

      {activeDay && (
        <ChartTooltip {...tooltip}>
          <strong>{formatLocalDate(activeDay.local_date, { weekday: "short", day: "numeric", month: "short", year: visibleDays.length > 90 ? "numeric" : undefined }, lang)}</strong>
          <span className="kind-useful">{kindLabels.useful}: {formatDuration(activeDay.useful_ms)}</span>
          <span className="kind-waste">{kindLabels.waste}: {formatDuration(activeDay.waste_ms)}</span>
          <span>{t("trends.accountedTooltip", { duration: formatDuration(activeDay.observed_ms) })}</span>
        </ChartTooltip>
      )}
    </section>
  );
}
